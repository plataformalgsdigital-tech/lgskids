import type { PoolClient } from "pg";
import { execute, queryOne, queryRows } from "@/platform/db/query";
import { newId } from "@/platform/ids";

type Queryable = Pick<PoolClient, "query">;

/**
 * Nombre COMPLETO del guía. `identity_user` solo guarda el acceso: la ficha del
 * guía vive en `scheduling_guia`, la del staff en `identity_perfil` y la del
 * alumno en `people_person`. Esto miraba SOLO `people_person` —vacía para un
 * guía—, así que el calendario mostraba el usuario (`vespinosa7913`).
 * Requiere los alias `gu` (cuenta), `gg`, `gpf` y `gp` de `JOIN_NOMBRE_GUIA`.
 */
export const NOMBRE_GUIA = `COALESCE(
        NULLIF(TRIM(CONCAT_WS(' ', gg.nombres, gg.apellidos)), ''),
        NULLIF(TRIM(CONCAT_WS(' ', gpf.nombres, gpf.apellidos)), ''),
        NULLIF(TRIM(CONCAT_WS(' ', gp.nombres, gp.apellidos)), ''),
        gu.username)`;

/** Joins de las tres fichas donde puede estar el nombre de `gu`. */
export const JOIN_NOMBRE_GUIA = `LEFT JOIN scheduling_guia gg ON gg.guia_user_id = gu.id
       LEFT JOIN identity_perfil gpf ON gpf.user_id = gu.id
       LEFT JOIN people_person gp ON gp.user_id = gu.id`;

/** Columnas de las fichas, para el GROUP BY de una consulta agregada. */
const GROUP_NOMBRE_GUIA = `gu.username, gg.nombres, gg.apellidos, gg.zoom_url,
               gpf.nombres, gpf.apellidos, gp.nombres, gp.apellidos`;

/**
 * Guía EFECTIVO de una sesión: el suyo propio si lo tiene, si no el del salón.
 * `scheduling_session.guia_user_id` es a la vez el histórico (lo fija cerrar la
 * sesión) y el reemplazo de un día, y en las dos lecturas manda sobre el del
 * salón. Mismo COALESCE que usa la estadística mensual del guía.
 */
const GUIA_EFECTIVO = `COALESCE(s.guia_user_id, cl.guia_user_id)`;

/**
 * Sala de Zoom: la del GUÍA (`gg`, unido por `JOIN_NOMBRE_GUIA`) y, solo si no
 * tiene, la del salón. El guía dicta siempre desde su sala; los salones
 * generados del catálogo nacen sin `meeting_url`, así que leer solo esa decía
 * "Sin enlace configurado" con el guía con su sala cargada.
 */
export const SALA_ZOOM = `COALESCE(NULLIF(TRIM(gg.zoom_url), ''), cl.meeting_url)`;

/**
 * El link PROPIO de un Club (`scheduling_link_club`, 2026-10-28) de la sesión
 * `alias`, o NULL. Cuando lo tiene, manda sobre la sala del guía: va primero en
 * el COALESCE de toda lectura del enlace de UNA sesión.
 */
export const SQL_LINK_CLUB = (alias: string) =>
  `(SELECT NULLIF(TRIM(lc.link), '') FROM scheduling_link_club lc WHERE lc.id = ${alias}.link_club_id)`;

/** Matrículas del salón de la sesión `alias` en esos estados (0 en un CLUB: es de inscritos). */
const matriculasDeSesion = (alias: string, estados: string) =>
  `(CASE WHEN ${alias}.tipo = 'CLUB' THEN 0 ELSE
      (SELECT count(*) FROM enrollment_enrollment e
        WHERE e.classroom_id = ${alias}.classroom_id AND e.estado IN (${estados})) END)`;

/** Agendados en la sesión `alias` (salón + instante): clubes inscritos, recuperaciones. */
const agendadosDeSesion = (alias: string) =>
  `(SELECT count(*) FROM scheduling_agendado ag
     WHERE ag.classroom_id = ${alias}.classroom_id AND ag.starts_at = ${alias}.starts_at
       AND ag.estado = 'ACTIVA')`;

/**
 * Lo que OCUPA el cupo de la sesión `alias`: los matriculados de su salón
 * —ACTIVA y RESERVADA: la reserva retiene cupo— (salvo en un CLUB, que es SOLO
 * de inscritos, 2026-10-29) más los agendados en ella (salón + instante).
 * NO es la lista para pasar asistencia: la reserva no está en clase hasta que
 * se apruebe su contrato (ver `SQL_INSCRITOS` y `SQL_EN_RESERVA`).
 */
export const SQL_EN_LISTA = (alias: string) =>
  `(${matriculasDeSesion(alias, "'ACTIVA', 'RESERVADA'")} + ${agendadosDeSesion(alias)})::int`;

/**
 * INSCRITOS de la sesión `alias` (2026-12-03): la lista a la que se le pasa
 * asistencia —matrícula ACTIVA (contrato aprobado) más agendados—, la misma que
 * `getRosterConPais`. `SQL_EN_LISTA` = `SQL_INSCRITOS` + `SQL_EN_RESERVA`.
 */
export const SQL_INSCRITOS = (alias: string) =>
  `(${matriculasDeSesion(alias, "'ACTIVA'")} + ${agendadosDeSesion(alias)})::int`;

/** Matrículas RESERVADAS del salón de la sesión `alias`: ocupan cupo, sin asistencia. */
export const SQL_EN_RESERVA = (alias: string) => `${matriculasDeSesion(alias, "'RESERVADA'")}::int`;

/** Sala de UNA sesión `s`: su link de Club y, si no tiene, `SALA_ZOOM`. */
const SALA_SESION = `COALESCE(${SQL_LINK_CLUB("s")}, ${SALA_ZOOM})`;

// ============================================================
// Catálogo de horarios (mantenimiento centralizado por tipo de curso)
// ============================================================

export interface HorarioSlotInput {
  tipo: "SESION" | "CLUB";
  diaSemana: number;
  horaLocal: string;
  duracionMin?: number | undefined;
}

export interface HorarioCatalogoRecord {
  id: string;
  tipoCurso: string;
  /** Grupo de país: '01' = Chile; '02' = Colombia, Ecuador y Perú. */
  grupoPais: string;
  /** Salón del horario completo (todos sus días son el mismo salón), ej. '01'. */
  salonNumero: string;
  etiqueta: string;
  activo: boolean;
  orden: number;
  slots: { tipo: string; diaSemana: number; horaLocal: string; duracionMin: number }[];
}

/** Inserta un horario del catálogo con sus slots (dentro de una transacción). */
export async function insertHorarioCatalogo(
  tx: Queryable,
  input: {
    tipoCurso: string;
    grupoPais: string;
    salonNumero: string;
    etiqueta: string;
    orden: number;
    slots: HorarioSlotInput[];
  },
): Promise<string> {
  const id = newId();
  await execute(
    `INSERT INTO scheduling_horario
       (id, tipo_curso, grupo_pais, salon_numero, etiqueta, orden, updated_at)
     VALUES ($1, $2::catalog_course_tipo, $3, $4, $5, $6, now())`,
    [id, input.tipoCurso, input.grupoPais, input.salonNumero, input.etiqueta.trim(), input.orden],
    tx,
  );
  for (const slot of input.slots) {
    await execute(
      `INSERT INTO scheduling_horario_slot
         (id, horario_id, tipo, dia_semana, hora_local, duracion_min)
       VALUES ($1, $2, $3::scheduling_slot_tipo, $4, $5, $6)`,
      [newId(), id, slot.tipo, slot.diaSemana, slot.horaLocal, slot.duracionMin ?? 60],
      tx,
    );
  }
  return id;
}

const SELECT_HORARIO = `SELECT h.id, h.tipo_curso::text AS "tipoCurso",
    h.grupo_pais AS "grupoPais", h.salon_numero AS "salonNumero",
    h.etiqueta, h.activo, h.orden,
    COALESCE(
      (SELECT json_agg(json_build_object(
                'tipo', s.tipo, 'diaSemana', s.dia_semana,
                'horaLocal', s.hora_local, 'duracionMin', s.duracion_min)
                ORDER BY s.dia_semana, s.hora_local)
         FROM scheduling_horario_slot s WHERE s.horario_id = h.id),
      '[]'::json) AS slots
  FROM scheduling_horario h`;

export async function listHorariosCatalogo(filtros?: {
  tipoCurso?: string | undefined;
  grupoPais?: string | undefined;
  soloActivos?: boolean | undefined;
}): Promise<HorarioCatalogoRecord[]> {
  const where: string[] = [];
  const values: unknown[] = [];
  if (filtros?.tipoCurso !== undefined && filtros.tipoCurso !== "") {
    values.push(filtros.tipoCurso);
    where.push(`h.tipo_curso = $${values.length}::catalog_course_tipo`);
  }
  if (filtros?.grupoPais !== undefined && filtros.grupoPais !== "") {
    values.push(filtros.grupoPais);
    where.push(`h.grupo_pais = $${values.length}`);
  }
  if (filtros?.soloActivos === true) {
    where.push(`h.activo = true`);
  }
  return queryRows<HorarioCatalogoRecord>(
    `${SELECT_HORARIO}
      ${where.length > 0 ? `WHERE ${where.join(" AND ")}` : ""}
      ORDER BY h.tipo_curso, h.grupo_pais, h.salon_numero, h.orden, h.etiqueta`,
    values,
  );
}

export async function getHorarioCatalogo(id: string): Promise<HorarioCatalogoRecord | null> {
  return queryOne<HorarioCatalogoRecord>(`${SELECT_HORARIO} WHERE h.id = $1`, [id]);
}

export async function existsHorarioEtiqueta(
  tipoCurso: string,
  grupoPais: string,
  salonNumero: string,
  etiqueta: string,
  exceptId?: string,
): Promise<boolean> {
  const values: unknown[] = [tipoCurso, grupoPais, salonNumero, etiqueta.trim()];
  let extra = "";
  if (exceptId !== undefined) {
    values.push(exceptId);
    extra = ` AND id <> $${values.length}`;
  }
  const row = await queryOne<{ id: string }>(
    `SELECT id FROM scheduling_horario
      WHERE tipo_curso = $1::catalog_course_tipo AND grupo_pais = $2
        AND salon_numero = $3 AND lower(etiqueta) = lower($4)${extra}`,
    values,
  );
  return row !== null;
}

/** Actualiza un horario del catálogo y REEMPLAZA sus slots (en una transacción). */
export async function updateHorarioCatalogo(
  tx: Queryable,
  input: {
    id: string;
    tipoCurso: string;
    grupoPais: string;
    salonNumero: string;
    etiqueta: string;
    orden: number;
    slots: HorarioSlotInput[];
  },
): Promise<void> {
  await execute(
    `UPDATE scheduling_horario
        SET tipo_curso = $2::catalog_course_tipo, grupo_pais = $3, salon_numero = $4,
            etiqueta = $5, orden = $6, updated_at = now()
      WHERE id = $1`,
    [
      input.id,
      input.tipoCurso,
      input.grupoPais,
      input.salonNumero,
      input.etiqueta.trim(),
      input.orden,
    ],
    tx,
  );
  await execute(`DELETE FROM scheduling_horario_slot WHERE horario_id = $1`, [input.id], tx);
  for (const slot of input.slots) {
    await execute(
      `INSERT INTO scheduling_horario_slot
         (id, horario_id, tipo, dia_semana, hora_local, duracion_min)
       VALUES ($1, $2, $3::scheduling_slot_tipo, $4, $5, $6)`,
      [newId(), input.id, slot.tipo, slot.diaSemana, slot.horaLocal, slot.duracionMin ?? 60],
      tx,
    );
  }
}

export async function setHorarioActivo(id: string, activo: boolean): Promise<void> {
  await execute(`UPDATE scheduling_horario SET activo = $2, updated_at = now() WHERE id = $1`, [
    id,
    activo,
  ]);
}

/** Borra un horario del catálogo. Sus slots caen por cascada (FK ON DELETE CASCADE). */
export async function deleteHorarioCatalogo(id: string): Promise<void> {
  await execute(`DELETE FROM scheduling_horario WHERE id = $1`, [id]);
}

export interface ClassroomRecord {
  id: string;
  courseId: string;
  nombre: string;
  guiaUserId: string | null;
  cupo: number;
  meetingUrl: string | null;
  timezone: string;
  holidayCountry: string;
  activo: boolean;
}

export interface SlotRecord {
  id: string;
  tipo: "SESION" | "CLUB";
  diaSemana: number;
  horaLocal: string;
  duracionMin: number;
}

const SELECT_CLASSROOM = `SELECT id, course_id AS "courseId", nombre,
  guia_user_id AS "guiaUserId", cupo, meeting_url AS "meetingUrl", timezone,
  holiday_country AS "holidayCountry", activo
  FROM scheduling_classroom`;

export async function findClassroomById(
  id: string,
  client?: Queryable,
): Promise<ClassroomRecord | null> {
  return queryOne<ClassroomRecord>(`${SELECT_CLASSROOM} WHERE id = $1`, [id], client);
}

export async function getSlots(classroomId: string, client?: Queryable): Promise<SlotRecord[]> {
  return queryRows<SlotRecord>(
    `SELECT id, tipo, dia_semana AS "diaSemana", hora_local AS "horaLocal",
            duracion_min AS "duracionMin"
       FROM scheduling_slot WHERE classroom_id = $1
      ORDER BY dia_semana, hora_local`,
    [classroomId],
    client,
  );
}

/** Ventana NOMINAL del curso (catalog). Solo lectura, con ::text. */
export async function getCourseWindow(
  courseId: string,
  client?: Queryable,
): Promise<{ inicio: string; finalCurso: string; tipo: string } | null> {
  return queryOne<{ inicio: string; finalCurso: string; tipo: string }>(
    `SELECT inicio::text AS inicio, final_curso::text AS "finalCurso", tipo::text AS tipo
       FROM catalog_course WHERE id = $1`,
    [courseId],
    client,
  );
}

export async function insertClassroom(
  tx: Queryable,
  input: {
    courseId: string;
    nombre: string;
    guiaUserId: string | null;
    cupo: number;
    meetingUrl: string | null;
    timezone: string;
    holidayCountry: string;
  },
): Promise<string> {
  const id = newId();
  await execute(
    `INSERT INTO scheduling_classroom
       (id, course_id, nombre, guia_user_id, cupo, meeting_url, timezone,
        holiday_country, updated_at)
     VALUES ($1, $2, $3, $4, $5, $6, $7, $8, now())`,
    [
      id,
      input.courseId,
      input.nombre.trim(),
      input.guiaUserId,
      input.cupo,
      input.meetingUrl,
      input.timezone,
      input.holidayCountry,
    ],
    tx,
  );
  return id;
}

export async function insertSlot(
  tx: Queryable,
  classroomId: string,
  slot: { tipo: string; diaSemana: number; horaLocal: string; duracionMin: number },
): Promise<string> {
  const id = newId();
  await execute(
    `INSERT INTO scheduling_slot (id, classroom_id, tipo, dia_semana, hora_local, duracion_min)
     VALUES ($1, $2, $3::scheduling_slot_tipo, $4, $5, $6)`,
    [id, classroomId, slot.tipo, slot.diaSemana, slot.horaLocal, slot.duracionMin],
    tx,
  );
  return id;
}

/**
 * La regeneración es DESTRUCTIVA: borra las sesiones GENERADAS del salón.
 *
 * Respeta los eventos creados a mano (`slot_id IS NULL`): no vienen del
 * horario, así que regenerar el curso no debe hacerlos desaparecer. Borrarlos
 * aquí perdería un taller o una sesión extra sin que nadie se enterara.
 */
export async function deleteSessions(tx: Queryable, classroomId: string): Promise<number> {
  return execute(
    `DELETE FROM scheduling_session WHERE classroom_id = $1 AND slot_id IS NOT NULL`,
    [classroomId],
    tx,
  );
}

export interface SessionRow {
  slotId: string;
  tipo: string;
  fecha: string;
  startsAt: Date;
  duracionMin: number;
  numero: number;
}

/** Inserción POR LOTES con unnest (trampa 2.8.3: nada de un INSERT por fila). */
export async function insertSessionsBatch(
  tx: Queryable,
  classroomId: string,
  rows: SessionRow[],
): Promise<void> {
  if (rows.length === 0) return;
  await execute(
    `INSERT INTO scheduling_session
       (id, classroom_id, slot_id, tipo, fecha, starts_at, duracion_min, numero)
     SELECT unnest($1::uuid[]), $2, unnest($3::uuid[]),
            unnest($4::text[])::scheduling_slot_tipo, unnest($5::date[]),
            unnest($6::timestamptz[]), unnest($7::int[]), unnest($8::int[])`,
    [
      rows.map(() => newId()),
      classroomId,
      rows.map((r) => r.slotId),
      rows.map((r) => r.tipo),
      rows.map((r) => r.fecha),
      rows.map((r) => r.startsAt),
      rows.map((r) => r.duracionMin),
      rows.map((r) => r.numero),
    ],
    tx,
  );
}

export async function getHolidayDates(
  countryCode: string,
  desde: string,
  hasta: string,
  client?: Queryable,
): Promise<string[]> {
  const rows = await queryRows<{ fecha: string }>(
    `SELECT fecha::text AS fecha FROM scheduling_holiday
      WHERE country_code = $1 AND fecha BETWEEN $2::date AND $3::date`,
    [countryCode, desde, hasta],
    client,
  );
  return rows.map((r) => r.fecha);
}

/** Los feriados de un país en un rango, con su nombre (para avisarlos). */
export async function getHolidays(
  countryCode: string,
  desde: string,
  hasta: string,
): Promise<{ fecha: string; nombre: string }[]> {
  return queryRows<{ fecha: string; nombre: string }>(
    `SELECT fecha::text AS fecha, nombre FROM scheduling_holiday
      WHERE country_code = $1 AND fecha BETWEEN $2::date AND $3::date
      ORDER BY fecha`,
    [countryCode, desde, hasta],
  );
}

export async function upsertHolidays(
  countryCode: string,
  feriados: { fecha: string; nombre: string; fuente: string }[],
  client?: Queryable,
): Promise<void> {
  for (const feriado of feriados) {
    await execute(
      `INSERT INTO scheduling_holiday (country_code, fecha, nombre, fuente)
       VALUES ($1, $2::date, $3, $4)
       ON CONFLICT (country_code, fecha) DO UPDATE SET nombre = $3, fuente = $4
        -- Un feriado PROPIO (fuente MANUAL) no lo pisa el que calcula el código.
        WHERE scheduling_holiday.fuente <> 'MANUAL'`,
      [countryCode, feriado.fecha, feriado.nombre, feriado.fuente],
      client,
    );
  }
}

export interface SesionFutura {
  id: string;
  startsAt: Date;
  numero: number;
  tipo: string;
  /** Tiene marcas de asistencia o ya está cerrada: borrarla perdería historia. */
  conHistoria: boolean;
}

/** Las sesiones GENERADAS del salón que todavía no empiezan (las únicas que un ajuste toca). */
export async function sesionesFuturasGeneradas(
  classroomId: string,
  client?: Queryable,
): Promise<SesionFutura[]> {
  return queryRows<SesionFutura>(
    `SELECT s.id, s.starts_at AS "startsAt", s.numero, s.tipo::text AS tipo,
            (s.cerrada_en IS NOT NULL OR EXISTS (
               SELECT 1 FROM attendance_attendance a WHERE a.session_id = s.id)) AS "conHistoria"
       FROM scheduling_session s
      WHERE s.classroom_id = $1 AND s.slot_id IS NOT NULL AND s.starts_at > now()`,
    [classroomId],
    client,
  );
}

/** Fecha local de la última clase (tipo SESION) que tiene hoy el salón. */
export async function finActualDeSesiones(
  classroomId: string,
  client?: Queryable,
): Promise<string | null> {
  const row = await queryOne<{ fin: string | null }>(
    `SELECT max(fecha)::text AS fin FROM scheduling_session
      WHERE classroom_id = $1 AND slot_id IS NOT NULL AND tipo = 'SESION'`,
    [classroomId],
    client,
  );
  return row?.fin ?? null;
}

export async function borrarSesionesPorId(tx: Queryable, ids: string[]): Promise<void> {
  if (ids.length === 0) return;
  await execute(`DELETE FROM scheduling_session WHERE id = ANY($1::uuid[])`, [ids], tx);
}

export async function renumerarSesiones(
  tx: Queryable,
  cambios: { id: string; numero: number }[],
): Promise<void> {
  if (cambios.length === 0) return;
  // UNIQUE (slot_id, numero) se comprueba fila por fila: correr todos los números un
  // puesto chocaría a mitad de la sentencia. Primero se apartan a un rango libre.
  await execute(
    `UPDATE scheduling_session SET numero = numero + 1000000 WHERE id = ANY($1::uuid[])`,
    [cambios.map((c) => c.id)],
    tx,
  );
  await execute(
    `UPDATE scheduling_session s SET numero = v.numero
       FROM (SELECT unnest($1::uuid[]) AS id, unnest($2::int[]) AS numero) v
      WHERE s.id = v.id`,
    [cambios.map((c) => c.id), cambios.map((c) => c.numero)],
    tx,
  );
}

/** Fuente de los feriados que escribe una persona desde el panel. */
export const FUENTE_FERIADO_PROPIO = "MANUAL";

/** Los feriados de TODOS los países entre dos fechas (inclusive), con su fuente. */
export async function feriadosEntre(
  desde: string,
  hasta: string,
): Promise<{ pais: string; fecha: string; nombre: string; fuente: string }[]> {
  return queryRows(
    `SELECT country_code::text AS pais, fecha::text AS fecha, nombre, fuente
       FROM scheduling_holiday
      WHERE fecha BETWEEN $1::date AND $2::date
      ORDER BY fecha, country_code`,
    [desde, hasta],
  );
}

export async function getSuspensionDates(
  classroomId: string,
  client?: Queryable,
): Promise<string[]> {
  const rows = await queryRows<{ fecha: string }>(
    `SELECT fecha::text AS fecha FROM scheduling_suspension WHERE classroom_id = $1`,
    [classroomId],
    client,
  );
  return rows.map((r) => r.fecha);
}

export async function insertSuspension(
  tx: Queryable,
  classroomId: string,
  fecha: string,
  motivo: string,
): Promise<void> {
  await execute(
    `INSERT INTO scheduling_suspension (id, classroom_id, fecha, motivo)
     VALUES ($1, $2, $3::date, $4)
     ON CONFLICT (classroom_id, fecha) DO NOTHING`,
    [newId(), classroomId, fecha, motivo],
    tx,
  );
}

export interface SlotResumen {
  tipo: string;
  diaSemana: number;
  horaLocal: string;
  duracionMin: number;
}

export interface ClassroomListItem extends ClassroomRecord {
  curso: string;
  campania: string;
  /** Inicio de la campaña: ordena y agrupa de la más reciente a la más antigua. */
  campaniaInicio: string;
  guia: string | null;
  horario: SlotResumen[];
  ocupados: number;
  sesiones: number;
  primeraSesion: string | null;
  ultimaSesion: string | null;
}

export async function listClassrooms(
  courseId?: string,
  guiaUserId?: string,
): Promise<ClassroomListItem[]> {
  const values: unknown[] = [];
  const conds: string[] = [];
  if (courseId !== undefined) {
    values.push(courseId);
    conds.push(`cl.course_id = $${values.length}`);
  }
  if (guiaUserId !== undefined) {
    values.push(guiaUserId);
    conds.push(`cl.guia_user_id = $${values.length}`);
  }
  const where = conds.length > 0 ? `WHERE ${conds.join(" AND ")}` : "";
  const rows = await queryRows<
    Omit<ClassroomListItem, "horario"> & { horario: SlotResumen[] | null }
  >(
    `SELECT cl.id, cl.course_id AS "courseId", cl.nombre,
            cl.guia_user_id AS "guiaUserId", cl.cupo, ${SALA_ZOOM} AS "meetingUrl",
            cl.timezone, cl.holiday_country AS "holidayCountry", cl.activo,
            cu.tipo::text AS curso, ca.nombre AS campania,
            ca.inicio::text AS "campaniaInicio",
            ${NOMBRE_GUIA} AS guia,
            (SELECT json_agg(json_build_object(
                       'tipo', sl.tipo, 'diaSemana', sl.dia_semana,
                       'horaLocal', sl.hora_local, 'duracionMin', sl.duracion_min)
                       ORDER BY sl.dia_semana, sl.hora_local)
               FROM scheduling_slot sl WHERE sl.classroom_id = cl.id) AS horario,
            (SELECT count(*) FROM enrollment_enrollment e
              WHERE e.classroom_id = cl.id AND e.estado IN ('ACTIVA', 'RESERVADA'))::int AS ocupados,
            count(s.id)::int AS sesiones,
            min(s.fecha)::text AS "primeraSesion",
            max(s.fecha)::text AS "ultimaSesion"
       FROM scheduling_classroom cl
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
       LEFT JOIN identity_user gu ON gu.id = cl.guia_user_id
       ${JOIN_NOMBRE_GUIA}
       LEFT JOIN scheduling_session s ON s.classroom_id = cl.id
      ${where}
      GROUP BY cl.id, cu.tipo, ca.nombre, ca.inicio, ${GROUP_NOMBRE_GUIA}
      -- Campaña más RECIENTE primero: por fecha de inicio, no por nombre
      -- (alfabéticamente "AGOSTO" iría antes que "SEPTIEMBRE" sin significar nada).
      ORDER BY ca.inicio DESC, ca.nombre, cu.tipo, cl.nombre`,
    values,
  );
  return rows.map((r) => ({ ...r, horario: r.horario ?? [] }));
}

export interface AgendaItem {
  id: string;
  fecha: string;
  horaLocal: string;
  tipo: string;
  numero: number;
  classroomId: string;
  salon: string;
  cursoTipo: string;
  campania: string;
  cupo: number;
  /** Lo que ocupa el cupo: inscritos + en reserva. */
  ocupados: number;
  /** Reservas (contrato sin aprobar): ocupan cupo, sin asistencia. Inscritos = ocupados − enReserva. */
  enReserva: number;
  guia: string | null;
  /** El guía EFECTIVO de la sesión (para filtrar por advisor). */
  guiaUserId: string | null;
  /** El INSTANTE: con él se muestra la hora de Chile y la de Colombia. */
  startsAt: string;
  /** País del salón (su calendario de feriados). */
  pais: string;
  meetingUrl: string | null;
  /** Niños marcados PRESENTE. */
  asistieron: number;
  cerrada: boolean;
  /** Creado a mano (sin horario): se edita y se cancela; la clase del horario se suspende. */
  esEvento: boolean;
  tandaId: string | null;
  /** Evento SUSPENDIDO desde la Agenda (sigue en el calendario, no se dicta). */
  suspendida: boolean;
  motivoSuspension: string | null;
  /** Club UNO para varios salones: su alcance y la etiqueta que lo describe. */
  alcance: { etiqueta: string; curso: string | null } | null;
}

/**
 * Agenda del mes: TODAS las sesiones entre [desde, hasta] de todos los salones.
 * La hora local se resuelve EN SQL con AT TIME ZONE del salón (ADR-0007).
 */
export async function agendaSesiones(
  desde: string,
  hasta: string,
  filtros?: { campaignId?: string | undefined; guiaUserId?: string | undefined },
): Promise<AgendaItem[]> {
  const values: unknown[] = [desde, hasta];
  let extra = "";
  if (filtros?.campaignId !== undefined && filtros.campaignId !== "") {
    values.push(filtros.campaignId);
    // Un club con alcance sale en toda campaña que cubra, no solo en la del anfitrión.
    extra += ` AND (cu.campaign_id = $${values.length}
                    OR (s.abierto AND (s.alcance_campaign_id IS NULL
                                       OR s.alcance_campaign_id = $${values.length})))`;
  }
  if (filtros?.guiaUserId !== undefined && filtros.guiaUserId !== "") {
    values.push(filtros.guiaUserId);
    // El guía EFECTIVO de la sesión, no el del salón: un Club para "Todos" vive en
    // un salón anfitrión que puede tener otro guía, y un reemplazo de un día es
    // del que lo cubre.
    extra += ` AND ${GUIA_EFECTIVO} = $${values.length}`;
  }
  return queryRows<AgendaItem>(
    `SELECT s.id, s.fecha::text AS fecha,
            to_char(s.starts_at AT TIME ZONE cl.timezone, 'HH24:MI') AS "horaLocal",
            s.tipo::text AS tipo, s.numero,
            cl.id AS "classroomId", cl.nombre AS salon,
            COALESCE(s.limite_usuarios, cl.cupo) AS cupo,
            cu.tipo::text AS "cursoTipo", ca.nombre AS campania,
            ${NOMBRE_GUIA} AS guia, gu.id AS "guiaUserId",
            s.starts_at AS "startsAt", cl.holiday_country AS pais,
            ${SALA_SESION} AS "meetingUrl", (s.cerrada_en IS NOT NULL) AS cerrada,
            (s.slot_id IS NULL) AS "esEvento", s.tanda_id AS "tandaId",
            (s.suspendida_en IS NOT NULL) AS suspendida, s.suspension_motivo AS "motivoSuspension",
            CASE WHEN s.abierto THEN json_build_object(
              'etiqueta', concat_ws(' · ',
                 COALESCE(ac.nombre, 'Todas las campañas'),
                 COALESCE(initcap(s.alcance_curso), 'Todos los cursos'),
                 COALESCE(s.alcance_pais, 'Todos los países'),
                 COALESCE(acl.nombre, 'Todos los salones')),
              'curso', s.alcance_curso) END AS alcance,
            ${SQL_EN_LISTA("s")} AS ocupados, ${SQL_EN_RESERVA("s")} AS "enReserva",
            (SELECT count(*) FROM attendance_attendance a
              WHERE a.session_id = s.id AND a.estado = 'PRESENTE')::int AS asistieron
       FROM scheduling_session s
       JOIN scheduling_classroom cl ON cl.id = s.classroom_id
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
       LEFT JOIN catalog_campaign ac ON ac.id = s.alcance_campaign_id
       LEFT JOIN scheduling_classroom acl ON acl.id = s.alcance_classroom_id
       -- El EFECTIVO: si ese día lo cubre un reemplazo, es el que va en la agenda.
       LEFT JOIN identity_user gu ON gu.id = ${GUIA_EFECTIVO}
       ${JOIN_NOMBRE_GUIA}
      WHERE s.fecha BETWEEN $1::date AND $2::date ${extra}
      ORDER BY s.starts_at, cl.nombre`,
    values,
  );
}

export interface NinoDeGuia {
  childPersonId: string;
  nombres: string;
  apellidos: string;
  docTipo: string;
  docNumero: string;
  username: string | null;
  salon: string;
  campania: string;
  cursoTipo: string;
}

/** Niños matriculados (ACTIVA) en los salones del guía. */
export async function ninosDeGuia(guiaUserId: string): Promise<NinoDeGuia[]> {
  return queryRows<NinoDeGuia>(
    `SELECT p.id AS "childPersonId", p.nombres, p.apellidos,
            p.doc_tipo AS "docTipo", p.doc_numero AS "docNumero", u.username,
            cl.nombre AS salon, ca.nombre AS campania, cu.tipo::text AS "cursoTipo"
       FROM enrollment_enrollment e
       JOIN scheduling_classroom cl ON cl.id = e.classroom_id
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
       JOIN people_person p ON p.id = e.child_person_id
       LEFT JOIN identity_user u ON u.id = p.user_id
      WHERE cl.guia_user_id = $1 AND e.estado = 'ACTIVA'
      ORDER BY ca.nombre, cl.nombre, p.apellidos, p.nombres`,
    [guiaUserId],
  );
}

export interface SesionDetalle {
  sesion: {
    id: string;
    tipo: string;
    fecha: string;
    horaLocal: string;
    numero: number;
    duracionMin: number;
  };
  salon: {
    id: string;
    nombre: string;
    cupo: number;
    timezone: string;
    holidayCountry: string;
    meetingUrl: string | null;
  };
  curso: { id: string; tipo: string; campania: string };
  guia: { userId: string; nombre: string; pais: string; soloEstaSesion: boolean } | null;
}

/** Detalle de una sesión con su salón, curso y guía (para el resumen del evento). */
export async function detalleSesion(sessionId: string): Promise<SesionDetalle | null> {
  interface Row {
    sesionId: string;
    sesionTipo: string;
    fecha: string;
    horaLocal: string;
    numero: number;
    duracionMin: number;
    classroomId: string;
    salon: string;
    cupo: number;
    timezone: string;
    holidayCountry: string;
    meetingUrl: string | null;
    courseId: string;
    cursoTipo: string;
    campania: string;
    guiaUserId: string | null;
    guiaNombre: string | null;
    guiaSoloEstaSesion: boolean;
  }
  const row = await queryOne<Row>(
    `SELECT s.id AS "sesionId", s.tipo::text AS "sesionTipo", s.fecha::text AS fecha,
            to_char(s.starts_at AT TIME ZONE cl.timezone, 'HH24:MI') AS "horaLocal",
            s.numero, s.duracion_min AS "duracionMin",
            cl.id AS "classroomId", cl.nombre AS salon, cl.cupo, cl.timezone,
            cl.holiday_country AS "holidayCountry", ${SALA_SESION} AS "meetingUrl",
            cu.id AS "courseId", cu.tipo::text AS "cursoTipo", ca.nombre AS campania,
            gu.id AS "guiaUserId", ${NOMBRE_GUIA} AS "guiaNombre",
            (s.guia_user_id IS NOT NULL
              AND s.guia_user_id IS DISTINCT FROM cl.guia_user_id) AS "guiaSoloEstaSesion"
       FROM scheduling_session s
       JOIN scheduling_classroom cl ON cl.id = s.classroom_id
       JOIN catalog_course cu ON cu.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
       LEFT JOIN identity_user gu ON gu.id = ${GUIA_EFECTIVO}
       ${JOIN_NOMBRE_GUIA}
      WHERE s.id = $1`,
    [sessionId],
  );
  if (row === null) return null;
  return {
    sesion: {
      id: row.sesionId,
      tipo: row.sesionTipo,
      fecha: row.fecha,
      horaLocal: row.horaLocal,
      numero: row.numero,
      duracionMin: row.duracionMin,
    },
    salon: {
      id: row.classroomId,
      nombre: row.salon,
      cupo: row.cupo,
      timezone: row.timezone,
      holidayCountry: row.holidayCountry,
      meetingUrl: row.meetingUrl,
    },
    curso: { id: row.courseId, tipo: row.cursoTipo, campania: row.campania },
    guia:
      row.guiaUserId !== null
        ? {
            userId: row.guiaUserId,
            nombre: row.guiaNombre ?? "(sin nombre)",
            pais: row.holidayCountry,
            soloEstaSesion: row.guiaSoloEstaSesion,
          }
        : null,
  };
}

/** Actualiza el guía del salón (null = quitar). No regenera sesiones. */
export async function updateGuiaSalon(
  classroomId: string,
  guiaUserId: string | null,
  client?: Queryable,
): Promise<void> {
  await execute(
    `UPDATE scheduling_classroom SET guia_user_id = $2, updated_at = now() WHERE id = $1`,
    [classroomId, guiaUserId],
    client,
  );
}

/** Guía de UNA sesión (null = vuelve a heredar el del salón). */
export async function updateGuiaSesion(
  sessionId: string,
  guiaUserId: string | null,
  client?: Queryable,
): Promise<void> {
  await execute(
    `UPDATE scheduling_session SET guia_user_id = $2 WHERE id = $1`,
    [sessionId, guiaUserId],
    client,
  );
}

/**
 * CONGELA el pasado antes de cambiar el guía del salón: escribe el guía que
 * está saliendo en las sesiones YA EMPEZADAS que lo heredaban. Sin esto, dar
 * de alta a otro guía reescribiría quién dictó todo el curso anterior.
 * Devuelve cuántas quedaron fijadas.
 */
export async function congelarGuiaSesionesPasadas(
  classroomId: string,
  guiaSaliente: string,
  client?: Queryable,
): Promise<number> {
  return execute(
    `UPDATE scheduling_session
        SET guia_user_id = $2
      WHERE classroom_id = $1 AND guia_user_id IS NULL AND starts_at < now()`,
    [classroomId, guiaSaliente],
    client,
  );
}

/**
 * Suelta las sesiones FUTURAS que tenían un guía propio para que vuelvan a
 * heredar el del salón: el cambio de salón manda sobre los cambios de un día.
 * Devuelve cuántas se soltaron.
 */
export async function soltarGuiaSesionesFuturas(
  classroomId: string,
  client?: Queryable,
): Promise<number> {
  return execute(
    `UPDATE scheduling_session
        SET guia_user_id = NULL
      WHERE classroom_id = $1 AND guia_user_id IS NOT NULL AND starts_at >= now()`,
    [classroomId],
    client,
  );
}

/** Cuántas sesiones del salón están por venir (para advertir antes de cambiar). */
export async function contarSesionesFuturas(
  classroomId: string,
  client?: Queryable,
): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n FROM scheduling_session
      WHERE classroom_id = $1 AND starts_at >= now()`,
    [classroomId],
    client,
  );
  return row?.n ?? 0;
}

/** Edita cupo, guía y activo del salón (no toca el horario ni las sesiones). */
export async function updateClassroom(
  classroomId: string,
  datos: { cupo: number; guiaUserId: string | null; activo: boolean },
  client?: Queryable,
): Promise<void> {
  await execute(
    `UPDATE scheduling_classroom
        SET cupo = $2, guia_user_id = $3, activo = $4, updated_at = now()
      WHERE id = $1`,
    [classroomId, datos.cupo, datos.guiaUserId, datos.activo],
    client,
  );
}

/** ¿El salón tiene matrículas (activas, reservadas o históricas)? Bloquea el borrado. */
export async function classroomTieneMatriculas(classroomId: string): Promise<boolean> {
  const row = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n FROM enrollment_enrollment WHERE classroom_id = $1`,
    [classroomId],
  );
  return (row?.n ?? 0) > 0;
}

/** Niños que HOY ocupan el salón (matrícula ACTIVA o RESERVADA). */
export async function matriculasVivasDeSalon(
  classroomId: string,
  client?: Queryable,
): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n FROM enrollment_enrollment
      WHERE classroom_id = $1 AND estado IN ('ACTIVA', 'RESERVADA')`,
    [classroomId],
    client,
  );
  return row?.n ?? 0;
}

/**
 * Quita las sesiones FUTURAS del horario de un salón que se desactiva vacío.
 * Nunca toca lo que tiene historia: una sesión cerrada, con asistencia o con un
 * niño de otro salón agendado se queda (los eventos a mano tampoco se tocan).
 */
export async function quitarSesionesFuturasDeHorario(
  tx: Queryable,
  classroomId: string,
): Promise<number> {
  return execute(
    `DELETE FROM scheduling_session s
      WHERE s.classroom_id = $1 AND s.slot_id IS NOT NULL
        AND s.starts_at > now() AND s.cerrada_en IS NULL
        AND NOT EXISTS (SELECT 1 FROM attendance_attendance a WHERE a.session_id = s.id)
        AND NOT EXISTS (SELECT 1 FROM scheduling_agendado g
                         WHERE g.classroom_id = s.classroom_id AND g.starts_at = s.starts_at
                           AND g.estado = 'ACTIVA')`,
    [classroomId],
    tx,
  );
}

/** Instantes de las sesiones del horario que el salón YA tiene. */
export async function instantesDeHorario(tx: Queryable, classroomId: string): Promise<Set<number>> {
  const filas = await queryRows<{ startsAt: Date }>(
    `SELECT starts_at AS "startsAt" FROM scheduling_session
      WHERE classroom_id = $1 AND slot_id IS NOT NULL`,
    [classroomId],
    tx,
  );
  return new Set(filas.map((f) => f.startsAt.getTime()));
}

/** Borra el salón y sus dependencias (sesiones, slots, suspensiones). Úsese solo
 * tras verificar que no tiene matrículas. Transaccional. */
export async function deleteClassroom(tx: Queryable, id: string): Promise<void> {
  await execute(`DELETE FROM scheduling_session WHERE classroom_id = $1`, [id], tx);
  await execute(`DELETE FROM scheduling_slot WHERE classroom_id = $1`, [id], tx);
  await execute(`DELETE FROM scheduling_suspension WHERE classroom_id = $1`, [id], tx);
  await execute(`DELETE FROM scheduling_classroom WHERE id = $1`, [id], tx);
}

export interface SalonCampania {
  campaignId: string;
  campaignNombre: string;
  campaignInicio: string;
  fin: string;
  finalVenta: string;
  cursoInicio: string;
  finalCurso: string;
}

/** Cursos (id + tipo) de una campaña — para generar sus salones desde el catálogo. */
export async function coursesDeCampania(
  campaignId: string,
): Promise<{ courseId: string; tipo: string }[]> {
  return queryRows<{ courseId: string; tipo: string }>(
    `SELECT id AS "courseId", tipo::text AS tipo FROM catalog_course WHERE campaign_id = $1
      ORDER BY tipo`,
    [campaignId],
  );
}

/**
 * Mueve el fin NOMINAL del curso. Es lo ÚNICO que reescribe `final_curso`, y
 * solo cuando una persona cambia el fin del programa desde la campaña: la
 * regla dura 1 prohíbe que el sistema lo derive de las sesiones generadas
 * (cada regeneración correría el fin un poco más), no que el negocio decida
 * que el programa termina en otra fecha.
 */
export async function setCourseVentana(
  courseId: string,
  ventana: { inicio?: string | undefined; finalCurso: string },
  client?: Queryable,
): Promise<void> {
  await execute(
    `UPDATE catalog_course
        SET inicio = COALESCE($3::date, inicio), final_curso = $2::date, updated_at = now()
      WHERE id = $1`,
    [courseId, ventana.finalCurso, ventana.inicio ?? null],
    client,
  );
}

/**
 * Borra los salones de una campaña (y con ellos slots, sesiones y suspensiones,
 * por cascada). Lo llama `catalog` al eliminar la campaña: `scheduling_classroom`
 * NO tiene clave foránea contra `catalog_course`, así que borrar la campaña sin
 * esto dejaría salones apuntando a un curso que ya no existe — y su pantalla
 * fallando sin decir por qué. La matrícula sí la protege la base
 * (`ON DELETE RESTRICT`), pero el aviso se da antes.
 */
export async function deleteClassroomsDeCampania(
  campaignId: string,
  client?: Queryable,
): Promise<number> {
  return execute(
    `DELETE FROM scheduling_classroom cl
      USING catalog_course cu
      WHERE cu.id = cl.course_id AND cu.campaign_id = $1`,
    [campaignId],
    client,
  );
}

/** ¿Algún salón de la campaña tiene matrículas (vivas o históricas)? */
export async function campaniaTieneMatriculas(campaignId: string): Promise<number> {
  const row = await queryOne<{ n: number }>(
    `SELECT count(*)::int AS n
       FROM enrollment_enrollment e
       JOIN scheduling_classroom cl ON cl.id = e.classroom_id
       JOIN catalog_course cu ON cu.id = cl.course_id
      WHERE cu.campaign_id = $1`,
    [campaignId],
  );
  return row?.n ?? 0;
}

/**
 * HISTORIA que se perdería al regenerar: la asistencia cuelga de la sesión con
 * ON DELETE CASCADE, y regenerar BORRA y recrea. Con el curso empezado, mover
 * el fin del programa se llevaría las marcas por delante sin avisar.
 */
export async function historiaDeCampania(
  campaignId: string,
): Promise<{ conAsistencia: number; cerradas: number }> {
  const row = await queryOne<{ conAsistencia: number; cerradas: number }>(
    `SELECT count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM attendance_attendance a WHERE a.session_id = s.id))::int
              AS "conAsistencia",
            count(*) FILTER (WHERE s.cerrada_en IS NOT NULL)::int AS cerradas
       FROM scheduling_session s
       JOIN scheduling_classroom cl ON cl.id = s.classroom_id
       JOIN catalog_course cu ON cu.id = cl.course_id
      WHERE cu.campaign_id = $1 AND s.slot_id IS NOT NULL`,
    [campaignId],
  );
  return { conAsistencia: row?.conAsistencia ?? 0, cerradas: row?.cerradas ?? 0 };
}

/** Salones de una campaña con lo que hace falta para simular su regeneración. */
export async function salonesDeCampania(campaignId: string): Promise<
  {
    id: string;
    nombre: string;
    holidayCountry: string;
    cursoInicio: string;
    sesiones: number;
  }[]
> {
  return queryRows(
    `SELECT cl.id, cl.nombre, cl.holiday_country AS "holidayCountry",
            cu.inicio::text AS "cursoInicio",
            (SELECT count(*) FROM scheduling_session s
              WHERE s.classroom_id = cl.id AND s.slot_id IS NOT NULL)::int AS sesiones
       FROM scheduling_classroom cl
       JOIN catalog_course cu ON cu.id = cl.course_id
      WHERE cu.campaign_id = $1
      ORDER BY cu.tipo, cl.nombre`,
    [campaignId],
  );
}

/** ¿Ya existe un salón con ese nombre en el curso? (idempotencia de la generación). */
export async function classroomExisteNombre(courseId: string, nombre: string): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    `SELECT id FROM scheduling_classroom WHERE course_id = $1 AND lower(nombre) = lower($2)`,
    [courseId, nombre.trim()],
  );
  return row !== null;
}

/** El salón del curso con alguno de esos nombres (sin distinguir mayúsculas). */
export async function findClassroomPorNombres(
  courseId: string,
  nombres: string[],
): Promise<ClassroomRecord | null> {
  return queryOne<ClassroomRecord>(
    `${SELECT_CLASSROOM}
      WHERE course_id = $1 AND lower(nombre) = ANY(SELECT lower(n) FROM unnest($2::text[]) n)
      ORDER BY created_at LIMIT 1`,
    [courseId, nombres.map((n) => n.trim())],
  );
}

/** Lo que una regeneración del salón BORRARÍA: asistencia y sesiones cerradas. */
export async function historiaDeSalon(
  classroomId: string,
): Promise<{ conAsistencia: number; cerradas: number }> {
  const row = await queryOne<{ conAsistencia: number; cerradas: number }>(
    `SELECT count(*) FILTER (WHERE EXISTS (
              SELECT 1 FROM attendance_attendance a WHERE a.session_id = s.id))::int
              AS "conAsistencia",
            count(*) FILTER (WHERE s.cerrada_en IS NOT NULL)::int AS cerradas
       FROM scheduling_session s
      WHERE s.classroom_id = $1 AND s.slot_id IS NOT NULL`,
    [classroomId],
  );
  return { conAsistencia: row?.conAsistencia ?? 0, cerradas: row?.cerradas ?? 0 };
}

/**
 * Deja el salón SIN horario para volver a ponerle otro: zona y país nuevos,
 * fuera sus sesiones de horario y sus bloques. Las sesiones sueltas (eventos,
 * refuerzos) no cuelgan de un bloque y se quedan. Transaccional.
 */
export async function vaciarHorarioSalon(
  tx: Queryable,
  classroomId: string,
  datos: { timezone: string; holidayCountry: string },
): Promise<void> {
  await execute(
    `UPDATE scheduling_classroom SET timezone = $2, holiday_country = $3, updated_at = now()
      WHERE id = $1`,
    [classroomId, datos.timezone, datos.holidayCountry],
    tx,
  );
  await deleteSessions(tx, classroomId);
  await execute(`DELETE FROM scheduling_slot WHERE classroom_id = $1`, [classroomId], tx);
}

/** Fechas de la campaña/curso de un salón (para mostrarlas en su detalle). */
export async function getSalonCampania(courseId: string): Promise<SalonCampania | null> {
  return queryOne<SalonCampania>(
    `SELECT ca.id AS "campaignId", ca.nombre AS "campaignNombre",
            ca.inicio::text AS "campaignInicio", ca.fin::text AS fin,
            ca.final_venta::text AS "finalVenta",
            cu.inicio::text AS "cursoInicio", cu.final_curso::text AS "finalCurso"
       FROM catalog_course cu
       JOIN catalog_campaign ca ON ca.id = cu.campaign_id
      WHERE cu.id = $1`,
    [courseId],
  );
}

export interface SessionListItem {
  id: string;
  tipo: string;
  fecha: string;
  startsAt: Date;
  duracionMin: number;
  numero: number;
}

export async function getSessions(classroomId: string): Promise<SessionListItem[]> {
  return queryRows<SessionListItem>(
    `SELECT id, tipo::text AS tipo, fecha::text AS fecha, starts_at AS "startsAt",
            duracion_min AS "duracionMin", numero
       FROM scheduling_session WHERE classroom_id = $1
      ORDER BY starts_at`,
    [classroomId],
  );
}

export async function sessionExisteEnFecha(
  classroomId: string,
  fecha: string,
  client?: Queryable,
): Promise<boolean> {
  const row = await queryOne<{ id: string }>(
    `SELECT id FROM scheduling_session WHERE classroom_id = $1 AND fecha = $2::date LIMIT 1`,
    [classroomId, fecha],
    client,
  );
  return row !== null;
}
