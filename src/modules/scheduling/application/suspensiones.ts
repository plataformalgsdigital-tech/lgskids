import type { PoolClient } from "pg";
import { registrarAuditoria } from "@/modules/audit";
import { execute, queryOne, queryRows } from "@/platform/db/query";
import { withTransaction } from "@/platform/db/transaction";
import { ConflictError, ForbiddenError, NotFoundError, ValidationError } from "@/platform/errors";
import { newId } from "@/platform/ids";
import {
  JOIN_NOMBRE_GUIA,
  NOMBRE_GUIA,
  SQL_EN_LISTA,
  borrarSesionesPorId,
  findClassroomById,
  getSlots,
  insertSessionsBatch,
  renumerarSesiones,
  type ClassroomRecord,
} from "../infrastructure/scheduling-repository";
import { conflictosDeContrato, type ConflictoContrato } from "./feriados-propios";
import { filasDeSesiones, planDeFuturas, type PlanFuturas } from "./gestion-salones";

/**
 * SUSPENSIONES (Académica › Sesiones › Suspensiones, 2026-12-07; como "Suspende
 * Sesión" de MOSAICO).
 *
 * Suspender un día de un salón: ese día NO se dicta y la sesión se corre AL FINAL del
 * curso, para todos los niños del salón (el total se conserva, `final_curso` no se
 * toca). La fecha queda en `scheduling_suspension` y la generación la descuenta como
 * un feriado del salón; la lección que no se dio pasa sola a la clase siguiente, porque
 * se deriva del puesto entre las clases.
 *
 * Lo que cambió respecto del "Suspender este día" anterior: aquel REGENERABA el salón
 * entero —borraba y recreaba también lo ya dictado— y la asistencia cuelga de la
 * sesión con ON DELETE CASCADE, así que suspender con el curso andando se llevaba en
 * silencio la asistencia de todo lo dictado. Ahora se ajusta SOLO lo futuro (el mismo
 * plan de Feriados propios): se borra la sesión suspendida, se agrega una al final y
 * las demás conservan su id, su asistencia y su cierre.
 *
 * Una clase YA PASADA solo se suspende con `op.sesiones.suspender_pasadas` y si NO se
 * dictó (sin asistencia, sin cierre, sin repetición pedida): se borra esa sesión
 * (queda copia en la auditoría) y se agrega una al final.
 */

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export const MOTIVO_SUSPENSION_MIN = 5;
export const MOTIVO_SUSPENSION_MAX = 300;
/** Ventana máxima de la búsqueda de sesiones. */
export const DIAS_MAX_BUSQUEDA = 93;
const MAX_SESIONES_LISTA = 500;
const MAX_ITEMS = 200;

function fechaValida(fecha: string): boolean {
  if (!FECHA.test(fecha)) return false;
  const d = new Date(`${fecha}T12:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === fecha;
}

function exigirAlcance(classroom: ClassroomRecord, countryScope: string[] | null): void {
  if (countryScope !== null && !countryScope.includes(classroom.holidayCountry)) {
    throw new ForbiddenError(`Tu rol no gestiona el país del salón ${classroom.nombre}.`);
  }
}

// ── Búsqueda ──────────────────────────────────────────────────────────────

export interface OpcionesSuspension {
  campanias: { id: string; nombre: string }[];
  salones: {
    id: string;
    nombre: string;
    campaignId: string;
    campania: string;
    curso: string;
    pais: string;
    activo: boolean;
    guiaUserId: string | null;
    guia: string | null;
    horario: { tipo: string; diaSemana: number; horaLocal: string; duracionMin: number }[];
  }[];
}

/** Catálogos de los filtros: salones con clases recientes o por delante (con alcance). */
export async function opcionesSuspension(
  countryScope: string[] | null,
): Promise<OpcionesSuspension> {
  const salones = await queryRows<OpcionesSuspension["salones"][number]>(
    `SELECT cl.id, cl.nombre, ca.id AS "campaignId", ca.nombre AS campania,
            cu.tipo::text AS curso, cl.holiday_country::text AS pais, cl.activo,
            gu.id AS "guiaUserId", CASE WHEN gu.id IS NULL THEN NULL ELSE ${NOMBRE_GUIA} END AS guia,
            COALESCE((SELECT json_agg(json_build_object('tipo', sl.tipo::text,
                       'diaSemana', sl.dia_semana, 'horaLocal', sl.hora_local,
                       'duracionMin', sl.duracion_min) ORDER BY sl.dia_semana, sl.hora_local)
                        FROM scheduling_slot sl WHERE sl.classroom_id = cl.id), '[]') AS horario
       FROM scheduling_classroom cl
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
       LEFT JOIN identity_user gu ON gu.id = cl.guia_user_id
       ${JOIN_NOMBRE_GUIA}
      WHERE ($1::text[] IS NULL OR cl.holiday_country::text = ANY($1::text[]))
        AND EXISTS (SELECT 1 FROM scheduling_session s
                     WHERE s.classroom_id = cl.id AND s.slot_id IS NOT NULL
                       AND s.starts_at > now() - interval '120 days')
      ORDER BY ca.inicio DESC, cu.tipo, cl.nombre`,
    [countryScope],
  );
  const campanias = new Map<string, string>();
  for (const s of salones) campanias.set(s.campaignId, s.campania);
  return {
    campanias: [...campanias].map(([id, nombre]) => ({ id, nombre })),
    salones,
  };
}

export interface FiltroSesiones {
  desde: string;
  hasta: string;
  campaignId?: string | undefined;
  cursos?: string[] | undefined;
  classroomIds?: string[] | undefined;
  guiaUserIds?: string[] | undefined;
  countryScope: string[] | null;
}

export interface SesionSuspendible {
  id: string;
  classroomId: string;
  salon: string;
  campania: string;
  curso: string;
  pais: string;
  guia: string | null;
  /** Fecha y hora en el reloj del SALÓN (lo que se suspende es ese día del salón). */
  fecha: string;
  hora: string;
  startsAt: string;
  tipo: string;
  inscritos: number;
  conAsistencia: number;
  cerrada: boolean;
  repeticion: boolean;
  yaEmpezo: boolean;
}

/** Las clases del HORARIO que cumplen el filtro (lo que se puede suspender). */
export async function sesionesParaSuspender(f: FiltroSesiones): Promise<SesionSuspendible[]> {
  if (!fechaValida(f.desde) || !fechaValida(f.hasta)) {
    throw new ValidationError("Las fechas deben ser YYYY-MM-DD.");
  }
  if (f.hasta < f.desde) throw new ValidationError("La fecha final es anterior a la inicial.");
  const dias = (Date.parse(f.hasta) - Date.parse(f.desde)) / 86_400_000;
  if (dias > DIAS_MAX_BUSQUEDA) {
    throw new ValidationError(`El rango es de máximo ${String(DIAS_MAX_BUSQUEDA)} días.`);
  }
  const v: unknown[] = [f.desde, f.hasta, f.countryScope];
  const conds = [
    "s.slot_id IS NOT NULL",
    "s.fecha BETWEEN $1::date AND $2::date",
    "($3::text[] IS NULL OR cl.holiday_country::text = ANY($3::text[]))",
  ];
  if (f.campaignId !== undefined) {
    v.push(f.campaignId);
    conds.push(`cu.campaign_id = $${String(v.length)}::uuid`);
  }
  if (f.cursos !== undefined && f.cursos.length > 0) {
    v.push(f.cursos);
    conds.push(`cu.tipo::text = ANY($${String(v.length)}::text[])`);
  }
  if (f.classroomIds !== undefined && f.classroomIds.length > 0) {
    v.push(f.classroomIds);
    conds.push(`cl.id = ANY($${String(v.length)}::uuid[])`);
  }
  if (f.guiaUserIds !== undefined && f.guiaUserIds.length > 0) {
    v.push(f.guiaUserIds);
    conds.push(`COALESCE(s.guia_user_id, cl.guia_user_id) = ANY($${String(v.length)}::uuid[])`);
  }
  return queryRows<SesionSuspendible>(
    `SELECT s.id, cl.id AS "classroomId", cl.nombre AS salon, ca.nombre AS campania,
            cu.tipo::text AS curso, cl.holiday_country::text AS pais,
            CASE WHEN gu.id IS NULL THEN NULL ELSE ${NOMBRE_GUIA} END AS guia,
            s.fecha::text AS fecha,
            to_char(s.starts_at AT TIME ZONE cl.timezone, 'HH24:MI') AS hora,
            s.starts_at AS "startsAt", s.tipo::text AS tipo,
            ${SQL_EN_LISTA("s")} AS inscritos,
            (SELECT count(*)::int FROM attendance_attendance a WHERE a.session_id = s.id) AS "conAsistencia",
            (s.cerrada_en IS NOT NULL) AS cerrada,
            EXISTS (SELECT 1 FROM scheduling_repeticion r WHERE r.session_id = s.id) AS repeticion,
            (s.starts_at <= now()) AS "yaEmpezo"
       FROM scheduling_session s
       JOIN scheduling_classroom cl ON cl.id = s.classroom_id
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
       LEFT JOIN identity_user gu ON gu.id = COALESCE(s.guia_user_id, cl.guia_user_id)
       ${JOIN_NOMBRE_GUIA}
      WHERE ${conds.join(" AND ")}
      ORDER BY s.starts_at, cu.tipo, cl.nombre
      LIMIT ${String(MAX_SESIONES_LISTA)}`,
    v,
  );
}

// ── Previo y aplicación (por salón) ──────────────────────────────────────

export interface ItemSuspension {
  classroomId: string;
  fecha: string;
}

export interface ImpactoSuspension {
  classroomId: string;
  salon: string;
  campania: string;
  curso: string;
  pais: string;
  fechas: string[];
  /** Fechas locales de las sesiones FUTURAS que se quitan y de las que se agregan. */
  quita: string[];
  agrega: string[];
  /** Clases ya pasadas (sin dictar) que se borrarían. */
  pasadas: string[];
  finActual: string | null;
  finNuevo: string | null;
  alumnos: number;
  /** Niños que con el fin actual terminaban y con el nuevo ya no (su contrato vence antes). */
  conflictos: ConflictoContrato[];
  /** Por qué este salón no se puede suspender así (no se aplicaría). */
  bloqueo: string | null;
}

export interface ResultadoSuspension extends ImpactoSuspension {
  aplicado: boolean;
  error: string | null;
}

interface SesionDelDia {
  id: string;
  fecha: string;
  hora: string;
  startsAt: Date;
  yaEmpezo: boolean;
  conHistoria: boolean;
  guia: string | null;
}

async function sesionesDelDia(
  classroomId: string,
  fechas: string[],
  client?: PoolClient,
  bloquear = false,
): Promise<SesionDelDia[]> {
  return queryRows<SesionDelDia>(
    `SELECT s.id, s.fecha::text AS fecha,
            to_char(s.starts_at AT TIME ZONE cl.timezone, 'HH24:MI') AS hora,
            s.starts_at AS "startsAt", (s.starts_at <= now()) AS "yaEmpezo",
            (s.cerrada_en IS NOT NULL
             OR EXISTS (SELECT 1 FROM attendance_attendance a WHERE a.session_id = s.id)
             OR EXISTS (SELECT 1 FROM scheduling_repeticion r WHERE r.session_id = s.id)) AS "conHistoria",
            COALESCE(s.guia_user_id, cl.guia_user_id)::text AS guia
       FROM scheduling_session s
       JOIN scheduling_classroom cl ON cl.id = s.classroom_id
      WHERE s.classroom_id = $1 AND s.slot_id IS NOT NULL AND s.fecha = ANY($2::date[])
      ORDER BY s.starts_at
      ${bloquear ? "FOR UPDATE OF s" : ""}`,
    [classroomId, fechas],
    client,
  );
}

async function suspensionesExistentes(
  classroomId: string,
  fechas: string[],
  client?: PoolClient,
): Promise<string[]> {
  const filas = await queryRows<{ fecha: string }>(
    `SELECT fecha::text AS fecha FROM scheduling_suspension
      WHERE classroom_id = $1 AND fecha = ANY($2::date[])`,
    [classroomId, fechas],
    client,
  );
  return filas.map((f) => f.fecha);
}

async function datosSalon(
  classroomId: string,
  client?: PoolClient,
): Promise<{ campania: string; curso: string; alumnos: number }> {
  const fila = await queryOne<{ campania: string; curso: string; alumnos: number }>(
    `SELECT ca.nombre AS campania, cu.tipo::text AS curso,
            (SELECT count(*)::int FROM enrollment_enrollment e
              WHERE e.classroom_id = cl.id AND e.estado = 'ACTIVA') AS alumnos
       FROM scheduling_classroom cl
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
      WHERE cl.id = $1`,
    [classroomId],
    client,
  );
  return fila ?? { campania: "", curso: "", alumnos: 0 };
}

function fechasDe(filas: { startsAt: Date }[], zona: string): string[] {
  const fmt = new Intl.DateTimeFormat("en-CA", {
    timeZone: zona,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  });
  return filas.map((f) => fmt.format(f.startsAt)).sort();
}

/**
 * Qué pasa en UN salón al suspender esas fechas. Con `aplicar`, las suspensiones ya
 * están escritas en `tx` (la generación las lee de la tabla); sin él, se simulan.
 */
async function evaluarSalon(input: {
  classroom: ClassroomRecord;
  fechas: string[];
  permitirPasadas: boolean;
  tx?: PoolClient;
  aplicar: boolean;
}): Promise<{ impacto: ImpactoSuspension; plan: PlanFuturas; pasadas: SesionDelDia[] }> {
  const { classroom, fechas, tx } = input;
  const datos = await datosSalon(classroom.id, tx);
  const problemas: string[] = [];

  const invalidas = fechas.filter((f) => !fechaValida(f));
  if (invalidas.length > 0) problemas.push(`Fecha no válida: ${invalidas.join(", ")}.`);

  if (!input.aplicar) {
    const ya = await suspensionesExistentes(classroom.id, fechas, tx);
    if (ya.length > 0) problemas.push(`Ya está suspendido el ${ya.join(", ")}.`);
  }

  const delDia = await sesionesDelDia(classroom.id, fechas, tx, input.aplicar);
  const conClase = new Set(delDia.map((s) => s.fecha));
  const sinClase = fechas.filter((f) => fechaValida(f) && !conClase.has(f));
  if (sinClase.length > 0) problemas.push(`No tiene clase del horario el ${sinClase.join(", ")}.`);

  const pasadas = delDia.filter((s) => s.yaEmpezo);
  if (pasadas.length > 0 && !input.permitirPasadas) {
    problemas.push(
      `La clase del ${pasadas.map((p) => p.fecha).join(", ")} ya empezó: suspender clases pasadas exige un permiso aparte.`,
    );
  }
  const dictadas = pasadas.filter((p) => p.conHistoria);
  if (dictadas.length > 0) {
    problemas.push(
      `La clase del ${dictadas.map((p) => p.fecha).join(", ")} ya se dictó (tiene asistencia, cierre o repetición pedida): no se suspende.`,
    );
  }

  const plan = await planDeFuturas(
    tx,
    classroom,
    await getSlots(classroom.id, tx),
    input.aplicar ? undefined : { agregar: fechas.filter(fechaValida) },
  );
  // El total se conserva solo si la sesión que se quita se puede agregar al final. Con
  // el curso ya terminado (o el salón dormido) el final cae en el pasado, y no se crean
  // clases hacia atrás: suspender sería perder la clase.
  if (problemas.length === 0 && plan.aBorrar.length + pasadas.length > plan.aInsertar.length) {
    problemas.push(
      `No hay dónde correr la clase: la última sesión caería el ${plan.finDeseado ?? "—"}, que ya pasó. Si hay que reponerla, crea una sesión extra.`,
    );
  }
  const conHistoriaFutura = plan.aBorrar.filter((s) => s.conHistoria).length;
  if (conHistoriaFutura > 0) {
    problemas.push(
      `Ya hay asistencia o cierre en ${String(conHistoriaFutura)} sesión(es) futura(s) que el cambio quitaría.`,
    );
  }

  // Conflicto = el niño que con el fin ACTUAL terminaba su curso y con el nuevo ya no.
  // El que ya vencía antes del fin actual no cambia por esta suspensión.
  const conflictos =
    plan.finDeseado !== null && plan.finDeseado !== plan.finActual
      ? (await conflictosDeContrato(classroom.id, plan.finDeseado, tx)).filter(
          (c) => plan.finActual === null || c.finContrato >= plan.finActual,
        )
      : [];

  return {
    plan,
    pasadas,
    impacto: {
      classroomId: classroom.id,
      salon: classroom.nombre,
      campania: datos.campania,
      curso: datos.curso,
      pais: classroom.holidayCountry,
      fechas,
      quita: fechasDe(plan.aBorrar, classroom.timezone),
      agrega: plan.aInsertar.map((r) => r.fecha).sort(),
      pasadas: pasadas.map((p) => p.fecha),
      finActual: plan.finActual,
      finNuevo: plan.finDeseado,
      alumnos: datos.alumnos,
      conflictos,
      bloqueo: problemas.length > 0 ? problemas.join(" ") : null,
    },
  };
}

function agrupar(items: ItemSuspension[]): Map<string, string[]> {
  if (items.length === 0) throw new ValidationError("No hay sesiones seleccionadas.");
  if (items.length > MAX_ITEMS) {
    throw new ValidationError(`Máximo ${String(MAX_ITEMS)} sesiones por vez.`);
  }
  const m = new Map<string, string[]>();
  for (const it of items) {
    const arr = m.get(it.classroomId) ?? [];
    if (!arr.includes(it.fecha)) arr.push(it.fecha);
    m.set(it.classroomId, arr);
  }
  for (const arr of m.values()) arr.sort();
  return m;
}

/** Qué pasaría, SIN escribir nada: por salón, lo que se quita, lo que se agrega y el nuevo fin. */
export async function previoSuspension(input: {
  items: ItemSuspension[];
  permitirPasadas: boolean;
  countryScope: string[] | null;
}): Promise<ImpactoSuspension[]> {
  const salida: ImpactoSuspension[] = [];
  for (const [classroomId, fechas] of agrupar(input.items)) {
    const classroom = await findClassroomById(classroomId);
    if (classroom === null) throw new NotFoundError("El salón no existe.");
    exigirAlcance(classroom, input.countryScope);
    const { impacto } = await evaluarSalon({
      classroom,
      fechas,
      permitirPasadas: input.permitirPasadas,
      aplicar: false,
    });
    salida.push(impacto);
  }
  return salida;
}

/**
 * Suspende las fechas, un salón por transacción (si uno falla, los demás siguen y el
 * que falló queda como estaba). Un salón con conflicto de contrato solo se suspende
 * con `aceptarConflictos` (coordinación lo vio en el previo y decidió).
 */
export async function suspenderSesiones(input: {
  actorUserId: string;
  countryScope: string[] | null;
  items: ItemSuspension[];
  motivo: string;
  permitirPasadas: boolean;
  aceptarConflictos: boolean;
  ip?: string | null;
}): Promise<ResultadoSuspension[]> {
  const motivo = input.motivo.trim();
  if (motivo.length < MOTIVO_SUSPENSION_MIN || motivo.length > MOTIVO_SUSPENSION_MAX) {
    throw new ValidationError(
      `El motivo es obligatorio (de ${String(MOTIVO_SUSPENSION_MIN)} a ${String(MOTIVO_SUSPENSION_MAX)} caracteres).`,
    );
  }
  const grupos = agrupar(input.items);
  const salida: ResultadoSuspension[] = [];

  for (const [classroomId, fechas] of grupos) {
    const classroom = await findClassroomById(classroomId);
    if (classroom === null) throw new NotFoundError("El salón no existe.");
    exigirAlcance(classroom, input.countryScope);

    // El previo (fuera de la transacción) dice el porqué con las fechas aún sin escribir.
    const previo = await evaluarSalon({
      classroom,
      fechas,
      permitirPasadas: input.permitirPasadas,
      aplicar: false,
    });
    if (previo.impacto.bloqueo !== null) {
      salida.push({ ...previo.impacto, aplicado: false, error: previo.impacto.bloqueo });
      continue;
    }

    try {
      const resultado = await withTransaction(async (tx) => {
        // Un salón a la vez: dos suspensiones simultáneas no se pisan el plan.
        await execute(
          `SELECT 1 FROM scheduling_classroom WHERE id = $1 FOR UPDATE`,
          [classroomId],
          tx,
        );
        for (const fecha of fechas) {
          await execute(
            `INSERT INTO scheduling_suspension (id, classroom_id, fecha, motivo, creado_por, pasada)
             VALUES ($1, $2, $3::date, $4, $5, $6)`,
            [
              newId(),
              classroomId,
              fecha,
              motivo,
              input.actorUserId,
              previo.pasadas.some((p) => p.fecha === fecha),
            ],
            tx,
          );
        }
        // Se vuelve a evaluar DENTRO, con las sesiones bloqueadas: entre el previo y aquí
        // el guía pudo pasar lista.
        const { impacto, plan, pasadas } = await evaluarSalon({
          classroom,
          fechas,
          permitirPasadas: input.permitirPasadas,
          tx,
          aplicar: true,
        });
        if (impacto.bloqueo !== null) throw new ConflictError(impacto.bloqueo);
        if (impacto.conflictos.length > 0 && !input.aceptarConflictos) {
          throw new ConflictError(
            `La última sesión (${impacto.finNuevo ?? "—"}) pasaría del final del contrato de ${String(impacto.conflictos.length)} niño(s): ${impacto.conflictos
              .slice(0, 5)
              .map((c) => c.nombre)
              .join(", ")}. Revísalo en Sesiones › Suspensiones y confírmalo ahí.`,
          );
        }
        await aplicarTx(tx, classroom, plan, pasadas);
        return { impacto, pasadas };
      });

      await registrarAuditoria({
        actorUserId: input.actorUserId,
        accion: "scheduling.dia_suspendido",
        entidad: "scheduling_classroom",
        entidadId: classroomId,
        payload: {
          salon: classroom.nombre,
          fechas,
          motivo,
          quita: resultado.impacto.quita,
          agrega: resultado.impacto.agrega,
          finAntes: resultado.impacto.finActual,
          finDespues: resultado.impacto.finNuevo,
          conflictosAceptados: resultado.impacto.conflictos.map((c) => c.documento),
          // Copia de las clases pasadas que se borraron (no se dictaron).
          pasadasBorradas: resultado.pasadas.map((p) => ({
            id: p.id,
            fecha: p.fecha,
            hora: p.hora,
            guiaUserId: p.guia,
          })),
        },
        ip: input.ip ?? null,
      });
      salida.push({ ...resultado.impacto, aplicado: true, error: null });
    } catch (err) {
      salida.push({
        ...previo.impacto,
        aplicado: false,
        error: err instanceof Error ? err.message : String(err),
      });
    }
  }
  return salida;
}

/**
 * Aplica el plan de las futuras y, si hay clases pasadas suspendidas, las borra y
 * renumera también lo pasado: el plan solo mira hacia adelante, y sin esto las clases
 * pasadas posteriores conservarían su número viejo y chocarían (UNIQUE slot+numero)
 * con las futuras renumeradas.
 */
async function aplicarTx(
  tx: PoolClient,
  classroom: ClassroomRecord,
  plan: PlanFuturas,
  pasadas: SesionDelDia[],
): Promise<void> {
  const cambios = new Map(plan.aRenumerar.map((c) => [c.id, c.numero]));
  if (pasadas.length > 0) {
    const borradas = new Set(pasadas.map((p) => p.id));
    const deseadas = await filasDeSesiones(tx, classroom, await getSlots(classroom.id, tx));
    const numero = new Map(deseadas.map((r) => [r.startsAt.getTime(), r.numero]));
    const existentes = await queryRows<{ id: string; startsAt: Date; numero: number }>(
      `SELECT id, starts_at AS "startsAt", numero FROM scheduling_session
        WHERE classroom_id = $1 AND slot_id IS NOT NULL AND starts_at <= now()`,
      [classroom.id],
      tx,
    );
    for (const e of existentes) {
      if (borradas.has(e.id)) continue;
      const n = numero.get(e.startsAt.getTime());
      if (n !== undefined && n !== e.numero) cambios.set(e.id, n);
    }
  }
  await borrarSesionesPorId(tx, [...pasadas.map((p) => p.id), ...plan.aBorrar.map((s) => s.id)]);
  await renumerarSesiones(
    tx,
    [...cambios].map(([id, numero]) => ({ id, numero })),
  );
  await insertSessionsBatch(tx, classroom.id, plan.aInsertar);
}

// ── Registradas y reactivar ──────────────────────────────────────────────

export interface SuspensionRegistrada {
  id: string;
  classroomId: string;
  salon: string;
  campania: string;
  curso: string;
  pais: string;
  fecha: string;
  motivo: string;
  pasada: boolean;
  creadoPor: string | null;
  creadoEn: string;
  /** La fecha todavía no llega en el reloj del salón: se puede volver a dictar. */
  reactivable: boolean;
}

export async function suspensionesRegistradas(input: {
  countryScope: string[] | null;
  campaignId?: string | undefined;
}): Promise<SuspensionRegistrada[]> {
  const v: unknown[] = [input.countryScope];
  let filtro = "";
  if (input.campaignId !== undefined) {
    v.push(input.campaignId);
    filtro = `AND cu.campaign_id = $2::uuid`;
  }
  return queryRows<SuspensionRegistrada>(
    `SELECT sp.id, cl.id AS "classroomId", cl.nombre AS salon, ca.nombre AS campania,
            cu.tipo::text AS curso, cl.holiday_country::text AS pais,
            sp.fecha::text AS fecha, sp.motivo, sp.pasada,
            CASE WHEN gu.id IS NULL THEN NULL ELSE ${NOMBRE_GUIA} END AS "creadoPor",
            sp.created_at AS "creadoEn",
            (sp.fecha > (now() AT TIME ZONE cl.timezone)::date) AS reactivable
       FROM scheduling_suspension sp
       JOIN scheduling_classroom cl ON cl.id = sp.classroom_id
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
       LEFT JOIN identity_user gu ON gu.id = sp.creado_por
       ${JOIN_NOMBRE_GUIA}
      WHERE ($1::text[] IS NULL OR cl.holiday_country::text = ANY($1::text[])) ${filtro}
      ORDER BY sp.fecha DESC, cu.tipo, cl.nombre
      LIMIT 500`,
    v,
  );
}

/**
 * Revierte una suspensión FUTURA: la fecha vuelve a dictarse y se quita la sesión que
 * se había agregado al final. Una fecha que ya pasó no se reactiva (no se crean clases
 * hacia atrás): si hay que reponerla, va una sesión extra.
 */
export async function reactivarSuspension(input: {
  actorUserId: string;
  countryScope: string[] | null;
  suspensionId: string;
  ip?: string | null;
}): Promise<{ salon: string; fecha: string; finAntes: string | null; finDespues: string | null }> {
  const sp = await queryOne<{ classroomId: string; fecha: string; reactivable: boolean }>(
    `SELECT sp.classroom_id AS "classroomId", sp.fecha::text AS fecha,
            (sp.fecha > (now() AT TIME ZONE cl.timezone)::date) AS reactivable
       FROM scheduling_suspension sp JOIN scheduling_classroom cl ON cl.id = sp.classroom_id
      WHERE sp.id = $1`,
    [input.suspensionId],
  );
  if (sp === null) throw new NotFoundError("La suspensión no existe.");
  const classroom = await findClassroomById(sp.classroomId);
  if (classroom === null) throw new NotFoundError("El salón no existe.");
  exigirAlcance(classroom, input.countryScope);
  if (!sp.reactivable) {
    throw new ConflictError(
      `El ${sp.fecha} ya pasó: no se puede reactivar. Si hay que reponer esa clase, crea una sesión extra.`,
    );
  }

  const plan = await withTransaction(async (tx) => {
    await execute(
      `SELECT 1 FROM scheduling_classroom WHERE id = $1 FOR UPDATE`,
      [classroom.id],
      tx,
    );
    await execute(`DELETE FROM scheduling_suspension WHERE id = $1`, [input.suspensionId], tx);
    const p = await planDeFuturas(tx, classroom, await getSlots(classroom.id, tx));
    const conHistoria = p.aBorrar.filter((s) => s.conHistoria).length;
    if (conHistoria > 0) {
      throw new ConflictError(
        `Ya hay asistencia o cierre en ${String(conHistoria)} sesión(es) que reactivar quitaría.`,
      );
    }
    await aplicarTx(tx, classroom, p, []);
    return p;
  });

  await registrarAuditoria({
    actorUserId: input.actorUserId,
    accion: "scheduling.suspension_reactivada",
    entidad: "scheduling_classroom",
    entidadId: classroom.id,
    payload: {
      salon: classroom.nombre,
      fecha: sp.fecha,
      finAntes: plan.finActual,
      finDespues: plan.finDeseado,
    },
    ip: input.ip ?? null,
  });
  return {
    salon: classroom.nombre,
    fecha: sp.fecha,
    finAntes: plan.finActual,
    finDespues: plan.finDeseado,
  };
}

/**
 * "Suspender este día" del calendario: el MISMO camino, para un salón y una fecha.
 * Si hay conflicto de contrato, no se aplica: hay que verlo y confirmarlo en la
 * pantalla de Suspensiones.
 */
export async function suspenderDia(input: {
  actorUserId: string;
  countryScope: string[] | null;
  classroomId: string;
  fecha: string;
  motivo: string;
  permitirPasadas: boolean;
  ip?: string | null;
}): Promise<ResultadoSuspension> {
  const [r] = await suspenderSesiones({
    actorUserId: input.actorUserId,
    countryScope: input.countryScope,
    items: [{ classroomId: input.classroomId, fecha: input.fecha }],
    motivo: input.motivo,
    permitirPasadas: input.permitirPasadas,
    aceptarConflictos: false,
    ip: input.ip ?? null,
  });
  if (r === undefined) throw new NotFoundError("El salón no existe.");
  if (!r.aplicado) throw new ConflictError(r.error ?? "No se pudo suspender.");
  return r;
}
