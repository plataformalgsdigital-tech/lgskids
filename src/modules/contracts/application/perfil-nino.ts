import { registrarAuditoria } from "@/modules/audit";
import { eliminarArchivo, subirArchivo } from "@/modules/files";
import { fijarClaveNinoTx, problemaClaveNino } from "@/modules/identity";
import { enviarEnlacePerfil } from "@/modules/notifications";
import { progresoDeNino } from "@/modules/progression";
import {
  agendadosDeNino,
  agendarNino,
  cancelarAgendado,
  clubesDeLaSemana,
  clubVigente,
  opcionesAgenda,
  reservarWelcomeTx,
  welcomeDeNino,
  welcomePorReagendar,
  welcomesDisponibles,
  type Agendado,
  type ClubSemana,
  type ClubVigente,
  type ContextoNino,
  type OpcionAgenda,
  type TipoAgenda,
  type WelcomeDeNino,
  type WelcomeDisponible,
} from "@/modules/scheduling";
import { env } from "@/platform/config/env";
import { execute, queryOne, queryRows } from "@/platform/db/query";
import { withTransaction } from "@/platform/db/transaction";
import { ConflictError, NotFoundError, ValidationError } from "@/platform/errors";
import { newId } from "@/platform/ids";
import { logger } from "@/platform/logging/logger";
import {
  enlacePerfil,
  estadoEnlacePerfil,
  hashTokenPerfil,
  nuevoTokenPerfil,
  pareceTokenPerfil,
  problemaTextoPerfil,
  type EstadoEnlacePerfil,
} from "../domain/enlace-perfil";

/**
 * CREACIÓN DE PERFIL DEL NIÑO (2026-10-10).
 *
 * Al aprobarse el contrato, KIDS le manda al APODERADO un enlace por WhatsApp.
 * En él el niño ve su usuario, ELIGE su clave, completa su perfil (foto, "sobre
 * ti", hobbies, fecha de nacimiento) y AGENDA su Welcome, obligatorio. Clave,
 * perfil y Welcome van en UNA transacción: o queda todo, o nada, y el enlace
 * sigue sirviendo.
 *
 * Réplica del /nuevo-usuario de LGS, corrigiendo lo que allá falla: el enlace es
 * un token de un solo uso (no el id del registro), la clave va con hash y el
 * cupo del Welcome se toma con bloqueo.
 *
 * La foto es la MISMA que pide /mi-panel: un archivo `student_foto` del niño.
 */

/** Entidad de la foto del alumno en `files` (la que pinta /mi-panel). */
const ENTIDAD_FOTO = "student_foto";
const MIMES_FOTO = new Set(["image/jpeg", "image/png", "image/webp"]);

interface FilaEnlace {
  id: string;
  childPersonId: string;
  usadoEn: string | null;
  revocadoEn: string | null;
  /** false = enlace "sin Welcome" (curso ya andando): no se pide elegir sesión. */
  exigeWelcome: boolean;
}

interface MatriculaNino {
  classroomId: string;
  salon: string;
  curso: string;
  campania: string;
  inicioCurso: string;
}

/** La matrícula ACTIVA del niño: de ella salen los Welcome que le sirven. */
async function matriculaDeNino(childPersonId: string): Promise<MatriculaNino | null> {
  return queryOne<MatriculaNino>(
    `SELECT cl.id AS "classroomId", cl.nombre AS salon, co.tipo::text AS curso,
            ca.nombre AS campania, co.inicio::text AS "inicioCurso"
       FROM enrollment_enrollment e
       JOIN scheduling_classroom cl ON cl.id = e.classroom_id
       JOIN catalog_course co ON co.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = co.campaign_id
      WHERE e.child_person_id = $1 AND e.estado = 'ACTIVA'
      ORDER BY e.created_at DESC LIMIT 1`,
    [childPersonId],
  );
}

/** El nivel en que va el niño, con la MISMA regla del panel del alumno. */
async function nivelDeNino(childPersonId: string): Promise<string> {
  const progreso = await progresoDeNino(childPersonId);
  const actual =
    progreso.niveles.find((n) => n.estado === "EN_CURSO") ??
    progreso.niveles.find((n) => n.estado !== "COMPLETADO") ??
    progreso.niveles[0];
  return actual?.codigo ?? "ROOKIE";
}

/**
 * Emite un enlace NUEVO para el niño y revoca el que tuviera vivo (uno vivo por
 * niño). Devuelve el token: es la única vez que existe en claro.
 */
async function emitirEnlace(input: {
  childPersonId: string;
  contractId: string | null;
  actorUserId: string | null;
  exigeWelcome: boolean;
}): Promise<string> {
  const token = nuevoTokenPerfil();
  await withTransaction(async (tx) => {
    await execute(
      `UPDATE contracts_enlace_perfil SET revocado_en = now()
        WHERE child_person_id = $1 AND usado_en IS NULL AND revocado_en IS NULL`,
      [input.childPersonId],
      tx,
    );
    await execute(
      `INSERT INTO contracts_enlace_perfil
         (id, child_person_id, contract_id, token_hash, creado_por, exige_welcome)
       VALUES ($1, $2, $3, $4, $5, $6)`,
      [
        newId(),
        input.childPersonId,
        input.contractId,
        hashTokenPerfil(token),
        input.actorUserId,
        input.exigeWelcome,
      ],
      tx,
    );
  });
  return token;
}

export interface EnvioEnlacePerfil {
  enviado: boolean;
  destinatario: string | null;
  error?: string;
}

/**
 * Emite el enlace y se lo manda al apoderado. Lo llama el alta única al aprobar
 * el contrato y los botones "Reenviar enlace de perfil" de la ficha.
 *
 * `exigeWelcome: false` (botón "sin Welcome"): para quien entra con el curso ya
 * andando, que no tiene Welcome que agendar. La página no lo pide y el mensaje
 * no lo menciona.
 */
export async function enviarCreacionPerfil(input: {
  actorUserId: string;
  childPersonId: string;
  contractId: string | null;
  exigeWelcome?: boolean;
  ip?: string | null;
}): Promise<EnvioEnlacePerfil> {
  const exigeWelcome = input.exigeWelcome !== false;
  const persona = await queryOne<{ userId: string | null; completado: string | null }>(
    `SELECT user_id AS "userId", perfil_completado_en AS completado
       FROM people_person WHERE id = $1`,
    [input.childPersonId],
  );
  if (persona === null) throw new NotFoundError("El niño no existe.");
  if (persona.userId === null) {
    throw new ConflictError("El niño todavía no tiene cuenta: nace al aprobar su contrato.");
  }
  if (persona.completado !== null) {
    throw new ConflictError("El niño ya creó su perfil: el enlace ya no hace falta.");
  }
  const token = await emitirEnlace({
    childPersonId: input.childPersonId,
    contractId: input.contractId,
    actorUserId: input.actorUserId,
    exigeWelcome,
  });
  const r = await enviarEnlacePerfil({
    actorUserId: input.actorUserId,
    childPersonId: input.childPersonId,
    enlace: enlacePerfil(env().APP_URL, token),
    exigeWelcome,
    ip: input.ip ?? null,
  });
  return r.ok
    ? { enviado: true, destinatario: r.destinatario }
    : { enviado: false, destinatario: r.destinatario, error: r.error ?? "desconocido" };
}

/**
 * Lo mismo, pero SIN romper a quien llama: el alta única no puede fallar porque
 * WhatsApp no respondió. Lo que falle queda dicho en la respuesta y en la
 * auditoría, y se reenvía desde la ficha.
 */
export async function enviarCreacionPerfilSinFallar(input: {
  actorUserId: string;
  childPersonId: string;
  contractId: string | null;
  ip?: string | null;
}): Promise<EnvioEnlacePerfil> {
  try {
    return await enviarCreacionPerfil(input);
  } catch (e) {
    const error = e instanceof Error ? e.message : String(e);
    logger.warn("No se pudo enviar el enlace de creación de perfil", {
      childPersonId: input.childPersonId,
      error,
    });
    return { enviado: false, destinatario: null, error };
  }
}

// —— La página pública del enlace ——————————————————————————————————————

async function enlacePorToken(token: string): Promise<FilaEnlace | null> {
  if (!pareceTokenPerfil(token)) return null;
  return queryOne<FilaEnlace>(
    `SELECT id, child_person_id AS "childPersonId", usado_en AS "usadoEn",
            revocado_en AS "revocadoEn", exige_welcome AS "exigeWelcome"
       FROM contracts_enlace_perfil WHERE token_hash = $1`,
    [hashTokenPerfil(token)],
  );
}

export type FichaPerfil =
  | { estado: "INVALIDO" }
  | { estado: "USADO" | "REVOCADO"; nombre: string }
  | {
      estado: "VIGENTE";
      nombre: string;
      usuario: string;
      fechaNacimiento: string | null;
      curso: string | null;
      salon: string | null;
      inicioCurso: string | null;
      /** false = no se pide Welcome (curso ya andando). */
      exigeWelcome: boolean;
      welcomes: WelcomeDisponible[];
    };

/** Lo que ve el niño al abrir su enlace. Un token desconocido no dice nada más. */
export async function fichaPorEnlacePerfil(token: string): Promise<FichaPerfil> {
  const enlace = await enlacePorToken(token);
  if (enlace === null) return { estado: "INVALIDO" };
  const nino = await queryOne<{
    nombres: string;
    fechaNacimiento: string | null;
    usuario: string | null;
  }>(
    `SELECT p.nombres, p.fecha_nacimiento::text AS "fechaNacimiento", u.username AS usuario
       FROM people_person p LEFT JOIN identity_user u ON u.id = p.user_id
      WHERE p.id = $1`,
    [enlace.childPersonId],
  );
  if (nino === null || nino.usuario === null) return { estado: "INVALIDO" };
  const nombre = nino.nombres.trim().split(/\s+/)[0] ?? nino.nombres;
  const estado: EstadoEnlacePerfil = estadoEnlacePerfil(enlace);
  if (estado !== "VIGENTE") return { estado, nombre };

  const matricula = await matriculaDeNino(enlace.childPersonId);
  const welcomes =
    matricula === null || !enlace.exigeWelcome
      ? []
      : await welcomesDisponibles({
          classroomId: matricula.classroomId,
          nivel: await nivelDeNino(enlace.childPersonId),
        });
  return {
    estado: "VIGENTE",
    nombre,
    usuario: nino.usuario,
    fechaNacimiento: nino.fechaNacimiento,
    curso: matricula?.curso ?? null,
    salon: matricula?.salon ?? null,
    inicioCurso: matricula?.inicioCurso ?? null,
    exigeWelcome: enlace.exigeWelcome,
    welcomes,
  };
}

export interface DatosPerfil {
  clave: string;
  confirmacion: string;
  sobreTi: string;
  hobbies: string;
  fechaNacimiento: string;
  welcomeId: string;
  /**
   * "Sin disponibilidad de Welcome: consultaré a Servicio" (2026-10-19): sin
   * ningún Welcome con cupo para él, termina su perfil sin agendar y Servicio se
   * lo agenda después. El servidor lo acepta SOLO si de verdad no hay uno con cupo.
   */
  sinWelcomeDisponible?: boolean;
  foto: { nombre: string; mime: string; bytes: Buffer } | null;
}

/**
 * Completa el perfil desde el enlace: clave, perfil y Welcome en UNA
 * transacción. La foto se sube ANTES (vive en `files`, fuera de la base) y se
 * suelta si la transacción falla, para no dejar archivos huérfanos.
 */
export async function completarPerfilNino(
  token: string,
  datos: DatosPerfil,
  ip?: string | null,
): Promise<{ usuario: string; welcome: WelcomeDeNino | null }> {
  // —— Validación de lo que no depende de la base ——
  const problemas = [
    problemaClaveNino(datos.clave),
    datos.clave !== datos.confirmacion ? "Las dos claves no coinciden." : null,
    problemaTextoPerfil("Cuéntanos sobre ti", datos.sobreTi),
    problemaTextoPerfil("Hobbies e intereses", datos.hobbies),
    /^\d{4}-\d{2}-\d{2}$/.test(datos.fechaNacimiento) &&
    !Number.isNaN(Date.parse(datos.fechaNacimiento))
      ? null
      : "Falta la fecha de nacimiento.",
    datos.foto === null ? "Falta la foto." : null,
    datos.foto !== null && !MIMES_FOTO.has(datos.foto.mime)
      ? "La foto debe ser JPG, PNG o WebP."
      : null,
  ].filter((p): p is string => p !== null);
  if (problemas.length > 0) {
    throw new ValidationError(problemas[0] ?? "Datos inválidos.", { details: problemas });
  }

  const enlace = await enlacePorToken(token);
  if (enlace === null) throw new NotFoundError("El enlace no es válido.");
  if (estadoEnlacePerfil(enlace) !== "VIGENTE") {
    throw new ConflictError(
      "Este enlace ya se usó o fue reemplazado. Si necesitas uno nuevo, pídelo a LGS Kids.",
    );
  }
  // El Welcome es obligatorio salvo en el enlace "sin Welcome" (curso ya andando)
  // o cuando no hay NINGUNO con cupo y el niño marcó "consultaré a Servicio".
  const sinWelcome = enlace.exigeWelcome && datos.welcomeId === "";
  if (sinWelcome && datos.sinWelcomeDisponible !== true) {
    throw new ValidationError("Elige tu sesión Welcome.");
  }
  const nino = await queryOne<{ userId: string | null; usuario: string | null }>(
    `SELECT p.user_id AS "userId", u.username AS usuario
       FROM people_person p LEFT JOIN identity_user u ON u.id = p.user_id
      WHERE p.id = $1`,
    [enlace.childPersonId],
  );
  if (nino?.userId == null || nino.usuario === null) {
    throw new ConflictError("El niño todavía no tiene cuenta.");
  }
  const userId = nino.userId;
  const matricula = await matriculaDeNino(enlace.childPersonId);
  if (matricula === null) {
    throw new ConflictError("El niño no tiene matrícula activa: avisa a LGS Kids.");
  }
  const nivel = await nivelDeNino(enlace.childPersonId);
  // La casilla no sirve para saltarse el Welcome si hay uno que se puede elegir:
  // se mira con la MISMA regla que la lista que vio el niño.
  if (sinWelcome) {
    const conCupo = (await welcomesDisponibles({ classroomId: matricula.classroomId, nivel })).some(
      (w) => w.libres > 0,
    );
    if (conCupo) {
      throw new ConflictError("Ya hay sesiones Welcome con cupo: elige una.");
    }
  }

  // La foto va primero; si algo falla después, se suelta.
  const foto = datos.foto as NonNullable<DatosPerfil["foto"]>;
  const subida = await subirArchivo({
    actorUserId: userId,
    nombreOriginal: foto.nombre,
    mime: foto.mime,
    bytes: foto.bytes,
    entidad: ENTIDAD_FOTO,
    entidadId: enlace.childPersonId,
  });

  try {
    await withTransaction(async (tx) => {
      // El enlace se bloquea y se vuelve a mirar: dos envíos del mismo
      // formulario no pueden fijar la clave dos veces.
      const vivo = await queryOne<{ id: string }>(
        `SELECT id FROM contracts_enlace_perfil
          WHERE id = $1 AND usado_en IS NULL AND revocado_en IS NULL FOR UPDATE`,
        [enlace.id],
        tx,
      );
      if (vivo === null) {
        throw new ConflictError("Este enlace ya se usó o fue reemplazado.");
      }
      await fijarClaveNinoTx(tx, userId, datos.clave);
      await execute(
        `UPDATE people_person
            SET sobre_ti = $2, hobbies = $3, fecha_nacimiento = $4::date,
                perfil_completado_en = now(), updated_at = now()
          WHERE id = $1`,
        [enlace.childPersonId, datos.sobreTi.trim(), datos.hobbies.trim(), datos.fechaNacimiento],
        tx,
      );
      if (enlace.exigeWelcome && !sinWelcome) {
        await reservarWelcomeTx(tx, {
          welcomeId: datos.welcomeId,
          childPersonId: enlace.childPersonId,
          classroomId: matricula.classroomId,
          nivel,
          agendadoPor: null,
        });
      }
      // `sin_welcome_disponible` deja la marca para Servicio › Welcome › Pendientes.
      await execute(
        `UPDATE contracts_enlace_perfil SET usado_en = now(), sin_welcome_disponible = $2
          WHERE id = $1`,
        [enlace.id, sinWelcome],
        tx,
      );
    });
  } catch (e) {
    await eliminarArchivo(subida.id).catch(() => undefined);
    throw e;
  }

  await registrarAuditoria({
    actorUserId: userId,
    accion: "contracts.perfil_completado",
    entidad: "people_person",
    entidadId: enlace.childPersonId,
    payload: {
      welcomeId: sinWelcome ? null : datos.welcomeId,
      sinWelcomeDisponible: sinWelcome,
      fotoId: subida.id,
    },
    ip: ip ?? null,
  });
  return { usuario: nino.usuario, welcome: await welcomeDeNino(enlace.childPersonId) };
}

// —— Estado en la ficha del niño ————————————————————————————————————————

/** El niño, si está en el alcance por país de quien mira; si no, 404. */
async function exigirAlcance(childPersonId: string, countryScope: string[] | null): Promise<void> {
  const p = await queryOne<{ pais: string }>(
    `SELECT country_code AS pais FROM people_person WHERE id = $1`,
    [childPersonId],
  );
  if (p === null || (countryScope !== null && !countryScope.includes(p.pais))) {
    throw new NotFoundError("El niño no existe.");
  }
}

/** "Reenviar enlace de perfil" de la ficha: emite uno nuevo y revoca el anterior. */
export async function reenviarEnlacePerfil(input: {
  actorUserId: string;
  childPersonId: string;
  countryScope: string[] | null;
  /** false = "Enviar enlace sin Welcome" (curso ya andando). */
  exigeWelcome?: boolean;
  ip?: string | null;
}): Promise<EnvioEnlacePerfil> {
  await exigirAlcance(input.childPersonId, input.countryScope);
  return enviarCreacionPerfil({
    actorUserId: input.actorUserId,
    childPersonId: input.childPersonId,
    contractId: null,
    exigeWelcome: input.exigeWelcome !== false,
    ip: input.ip ?? null,
  });
}

/**
 * Los Welcome que coordinación puede agendarle a un niño desde su ficha: los
 * mismos que vería él (misma regla, `sqlElegible`), incluidos los "para curso en
 * marcha" si su curso ya empezó.
 */
export async function opcionesWelcomeNino(
  childPersonId: string,
  countryScope: string[] | null,
): Promise<{ welcomes: WelcomeDisponible[]; actual: WelcomeDeNino | null; motivo: string | null }> {
  await exigirAlcance(childPersonId, countryScope);
  const matricula = await matriculaDeNino(childPersonId);
  const actual = await welcomeDeNino(childPersonId);
  if (matricula === null) {
    return { welcomes: [], actual, motivo: "El niño no tiene matrícula activa." };
  }
  const welcomes = await welcomesDisponibles({
    classroomId: matricula.classroomId,
    nivel: await nivelDeNino(childPersonId),
  });
  return { welcomes, actual, motivo: null };
}

/**
 * Coordinación agenda (o cambia) el Welcome de un niño desde su ficha. Pasa por
 * la MISMA reserva que el enlace de perfil: la regla de elegibilidad y el cupo
 * con bloqueo. Queda quién lo agendó.
 */
export async function agendarWelcomeNino(input: {
  actorUserId: string;
  childPersonId: string;
  welcomeId: string;
  countryScope: string[] | null;
  ip?: string | null;
}): Promise<WelcomeDeNino | null> {
  await exigirAlcance(input.childPersonId, input.countryScope);
  const matricula = await matriculaDeNino(input.childPersonId);
  if (matricula === null) throw new ConflictError("El niño no tiene matrícula activa.");
  const nivel = await nivelDeNino(input.childPersonId);
  await withTransaction((tx) =>
    reservarWelcomeTx(tx, {
      welcomeId: input.welcomeId,
      childPersonId: input.childPersonId,
      classroomId: matricula.classroomId,
      nivel,
      agendadoPor: input.actorUserId,
    }),
  );
  await registrarAuditoria({
    actorUserId: input.actorUserId,
    accion: "scheduling.welcome_agendado",
    entidad: "people_person",
    entidadId: input.childPersonId,
    payload: { welcomeId: input.welcomeId, desde: "ficha" },
    ip: input.ip ?? null,
  });
  return welcomeDeNino(input.childPersonId);
}

// —— Reagendar Bienvenida (panel del ALUMNO) ——————————————————————————————

/**
 * Lo que ve el NIÑO en "Reagendar Bienvenida": solo si faltó a su Welcome y está
 * en Servicio › Welcome › Reagendamientos sin reagendar (`welcomePorReagendar`,
 * la misma regla de la bandeja). Los Welcome que le sirven son los mismos que le
 * ofrece Servicio (`welcomesDisponibles` con su salón y su nivel).
 */
export async function reagendarPropioOpciones(childPersonId: string): Promise<{
  pendiente: { perdidoEl: string; perdidos: number; maximo: number } | null;
  welcomes: WelcomeDisponible[];
}> {
  const pendiente = await welcomePorReagendar(childPersonId);
  const matricula = await matriculaDeNino(childPersonId);
  if (pendiente === null || matricula === null) return { pendiente: null, welcomes: [] };
  const welcomes = await welcomesDisponibles({
    classroomId: matricula.classroomId,
    nivel: await nivelDeNino(childPersonId),
  });
  return { pendiente, welcomes };
}

/**
 * El NIÑO reagenda su Welcome desde su panel. Se vuelve a exigir que esté por
 * reagendar (no basta con que la pantalla muestre el botón) y pasa por la MISMA
 * reserva con bloqueo de Servicio y de la ficha: regla, cupo y tope de intentos.
 * La sesión perdida no se borra: queda REAGENDADA en su Welcome.
 */
export async function reagendarPropio(input: {
  userId: string;
  childPersonId: string;
  welcomeId: string;
  ip?: string | null;
}): Promise<WelcomeDeNino | null> {
  if ((await welcomePorReagendar(input.childPersonId)) === null) {
    throw new ConflictError("No tienes una Bienvenida por reagendar.");
  }
  const matricula = await matriculaDeNino(input.childPersonId);
  if (matricula === null) throw new ConflictError("No tienes matrícula activa.");
  const nivel = await nivelDeNino(input.childPersonId);
  await withTransaction((tx) =>
    reservarWelcomeTx(tx, {
      welcomeId: input.welcomeId,
      childPersonId: input.childPersonId,
      classroomId: matricula.classroomId,
      nivel,
      agendadoPor: input.userId,
    }),
  );
  await registrarAuditoria({
    actorUserId: input.userId,
    accion: "scheduling.welcome_agendado",
    entidad: "people_person",
    entidadId: input.childPersonId,
    payload: { welcomeId: input.welcomeId, desde: "panel_alumno" },
    ip: input.ip ?? null,
  });
  return welcomeDeNino(input.childPersonId);
}

// —— Inscripción Clubes (panel del ALUMNO) ——————————————————————————————————

/** El niño de la sesión, visto desde Inscripción Clubes. */
async function contextoPropio(childPersonId: string): Promise<ContextoNino | null> {
  const matricula = await matriculaDeNino(childPersonId);
  if (matricula === null) return null;
  return {
    childPersonId,
    classroomId: matricula.classroomId,
    nivel: await nivelDeNino(childPersonId),
  };
}

/** Los clubes de la semana en curso que le corresponden al niño. */
export async function clubesPropios(childPersonId: string): Promise<ClubSemana[]> {
  const nino = await contextoPropio(childPersonId);
  return nino === null ? [] : clubesDeLaSemana(nino);
}

/** El club en que el niño ya está (UN niño, UN club), o null. */
export async function clubActualPropio(childPersonId: string): Promise<ClubVigente | null> {
  return clubVigente(childPersonId);
}

/**
 * El NIÑO se inscribe en un club: la MISMA inscripción de coordinación (regla,
 * cupo con bloqueo y choque), sin sobrecupo —un club lleno no admite a nadie
 * más—. Queda en la lista de TODAS las sesiones que le quedan al club, inscrito
 * por su propia cuenta; con 2 faltas seguidas sale (`retirarClubesPorFaltas`).
 */
export async function inscribirClubPropio(input: {
  userId: string;
  childPersonId: string;
  sessionId: string;
  ip?: string | null;
}): Promise<{ startsAt: string }> {
  const nino = await contextoPropio(input.childPersonId);
  if (nino === null) throw new ConflictError("No tienes matrícula activa.");
  const r = await agendarNino({
    actorUserId: input.userId,
    nino,
    tipo: "CLUB",
    id: input.sessionId,
    autorizarSobrecupo: false,
    puedeSobrecupo: false,
    ip: input.ip ?? null,
  });
  return { startsAt: r.startsAt };
}

/** El niño sale de un club al que se inscribió: libera las sesiones que faltan. */
export async function cancelarClubPropio(input: {
  userId: string;
  childPersonId: string;
  agendadoId: string;
  ip?: string | null;
}): Promise<void> {
  await cancelarAgendado({
    actorUserId: input.userId,
    childPersonId: input.childPersonId,
    agendadoId: input.agendadoId,
    soloFuturoDeTipo: "CLUB",
    ip: input.ip ?? null,
  });
}

// —— Agendar (Academic management) ———————————————————————————————————————

/** El niño visto desde Agendar: su salón y su nivel, o por qué no se puede. */
async function contextoAgenda(
  childPersonId: string,
  countryScope: string[] | null,
): Promise<ContextoNino> {
  await exigirAlcance(childPersonId, countryScope);
  const matricula = await matriculaDeNino(childPersonId);
  if (matricula === null) throw new ConflictError("El niño no tiene matrícula activa.");
  return {
    childPersonId,
    classroomId: matricula.classroomId,
    nivel: await nivelDeNino(childPersonId),
  };
}

/** Lo que se le puede agendar ese día, del tipo pedido (llenos y choques marcados). */
export async function opcionesAgendaNino(input: {
  childPersonId: string;
  countryScope: string[] | null;
  tipo: TipoAgenda;
  fecha: string;
  /** Solo Gestión Festivos: clases regulares de cualquier campaña y curso. */
  amplio?: boolean;
}): Promise<OpcionAgenda[]> {
  const nino = await contextoAgenda(input.childPersonId, input.countryScope);
  return opcionesAgenda({
    nino,
    tipo: input.tipo,
    fecha: input.fecha,
    ...(input.amplio === true && { amplio: true }),
  });
}

/** Agenda al niño (la regla, el cupo y el choque los vuelve a mirar `agendarNino`). */
export async function agendarParaNino(input: {
  actorUserId: string;
  childPersonId: string;
  countryScope: string[] | null;
  tipo: TipoAgenda;
  id: string;
  autorizarSobrecupo: boolean;
  puedeSobrecupo: boolean;
  /** Solo Gestión Festivos. */
  amplio?: boolean;
  motivo?: string | null;
  ip?: string | null;
}): Promise<{ startsAt: string; sobrecupo: boolean }> {
  const nino = await contextoAgenda(input.childPersonId, input.countryScope);
  return agendarNino({
    actorUserId: input.actorUserId,
    nino,
    tipo: input.tipo,
    id: input.id,
    autorizarSobrecupo: input.autorizarSobrecupo,
    puedeSobrecupo: input.puedeSobrecupo,
    ...(input.amplio === true && { amplio: true }),
    ...(input.motivo != null && { motivo: input.motivo }),
    ip: input.ip ?? null,
  });
}

/** Lo agendado fuera de su salón y su Welcome, para la ficha. */
export async function agendaDeNino(
  childPersonId: string,
  countryScope: string[] | null,
): Promise<{ agendados: Agendado[]; welcome: WelcomeDeNino | null }> {
  await exigirAlcance(childPersonId, countryScope);
  const [agendados, welcome] = await Promise.all([
    agendadosDeNino(childPersonId),
    welcomeDeNino(childPersonId),
  ]);
  return { agendados, welcome };
}

export async function cancelarAgendadoNino(input: {
  actorUserId: string;
  childPersonId: string;
  countryScope: string[] | null;
  agendadoId: string;
  ip?: string | null;
}): Promise<void> {
  await exigirAlcance(input.childPersonId, input.countryScope);
  await cancelarAgendado({
    actorUserId: input.actorUserId,
    childPersonId: input.childPersonId,
    agendadoId: input.agendadoId,
    ip: input.ip ?? null,
  });
}

/** Un niño con cuenta que todavía no creó su perfil (Servicio › Usuarios sin perfil). */
export interface NinoSinPerfil {
  childPersonId: string;
  nombre: string;
  documento: string;
  pais: string;
  username: string | null;
  contractId: string;
  numero: number;
  externalRef: string | null;
  campania: string | null;
  curso: string | null;
  salon: string | null;
  inicioCurso: string | null;
  apoderado: string | null;
  /** El último enlace emitido: nunca, vigente sin usar, o revocado. */
  enlace: { estado: EstadoEnlacePerfil; creadoEn: string; exigeWelcome: boolean } | null;
  /** ¿Tiene ya un Welcome agendado (por coordinación)? */
  tieneWelcome: boolean;
  /**
   * Cada vez que se mandó el enlace por WhatsApp (el más reciente primero), con los
   * intentos que fallaron: sale del historial de mensajes, no de una tabla aparte.
   */
  envios: EnvioDeEnlace[];
  /** Cuándo creó su perfil (null = todavía no). */
  perfilCompletadoEn: string | null;
  /** Día (hora de Bogotá) de la última aprobación del contrato, según la auditoría. */
  fechaAprobacion: string | null;
}

/** Filtro de perfil del listado: sin crear (por defecto), ya creado, o todos. */
export type FiltroPerfil = "SIN" | "CREADO" | "TODOS";

export interface EnvioDeEnlace {
  /** Instante del envío (el de la entrega si salió; si no, el del intento). */
  en: string;
  sinWelcome: boolean;
  ok: boolean;
  error: string | null;
}

/** Tope de envíos que se listan por niño. */
const MAX_ENVIOS_POR_NINO = 30;

/** Tope de filas: la lista es de trabajo, no un reporte. */
const MAX_SIN_PERFIL = 500;

/**
 * Niños con contrato APROBADO —tienen cuenta— que todavía no crearon su perfil:
 * a quiénes hay que mandarles (o reenviarles) el enlace. El equivalente de
 * "Usuarios sin perfil creado" de MOSAICO. El perfil está creado cuando
 * `people_person.perfil_completado_en` tiene fecha, que es lo que marca
 * `completarPerfilNino`.
 */
export async function ninosSinPerfil(filtros: {
  countryScope: string[] | null;
  campaignId?: string | null;
  buscar?: string | null;
  /** true = solo contratos que vinieron de LGS (Usuarios Nuevos › Reservas confirmadas). */
  soloLgs?: boolean;
  perfil?: FiltroPerfil;
}): Promise<NinoSinPerfil[]> {
  const values: unknown[] = [filtros.countryScope];
  let extra = "";
  if (filtros.soloLgs === true) extra += " AND c.external_ref IS NOT NULL";
  const perfil = filtros.perfil ?? "SIN";
  if (perfil === "SIN") extra += " AND b.perfil_completado_en IS NULL";
  if (perfil === "CREADO") extra += " AND b.perfil_completado_en IS NOT NULL";
  if (filtros.campaignId != null && filtros.campaignId !== "") {
    values.push(filtros.campaignId);
    extra += ` AND ca.id = $${String(values.length)}`;
  }
  const buscar = filtros.buscar?.trim() ?? "";
  if (buscar !== "") {
    values.push(`%${buscar}%`);
    const i = `$${String(values.length)}`;
    extra += ` AND (b.nombres || ' ' || b.apellidos ILIKE ${i} OR b.doc_numero ILIKE ${i}
                    OR u.username ILIKE ${i} OR c.external_ref ILIKE ${i})`;
  }
  values.push(MAX_SIN_PERFIL);
  const filas = await queryRows<
    Omit<NinoSinPerfil, "enlace" | "envios"> & {
      enviosRaw: { en: string; sinWelcome: boolean; estado: string; error: string | null }[];
      enlaceCreadoEn: string | null;
      enlaceUsadoEn: string | null;
      enlaceRevocadoEn: string | null;
      enlaceExigeWelcome: boolean | null;
    }
  >(
    `SELECT * FROM (
       SELECT DISTINCT ON (b.id)
              b.id AS "childPersonId", b.nombres || ' ' || b.apellidos AS nombre,
              b.doc_numero AS documento, b.country_code AS pais, u.username,
              c.id AS "contractId", c.numero, c.external_ref AS "externalRef",
              ca.nombre AS campania, co.tipo::text AS curso, cl.nombre AS salon,
              co.inicio::text AS "inicioCurso",
              (SELECT a.nombres || ' ' || a.apellidos
                 FROM people_guardianship g JOIN people_person a ON a.id = g.apoderado_id
                WHERE g.nino_id = b.id ORDER BY a.nombres LIMIT 1) AS apoderado,
              ep.creado_en AS "enlaceCreadoEn", ep.usado_en AS "enlaceUsadoEn",
              ep.revocado_en AS "enlaceRevocadoEn", ep.exige_welcome AS "enlaceExigeWelcome",
              EXISTS (SELECT 1 FROM scheduling_welcome_reserva r
                       WHERE r.child_person_id = b.id AND r.estado = 'ACTIVA') AS "tieneWelcome",
              (SELECT COALESCE(json_agg(json_build_object(
                        'en', COALESCE(o.enviada_en, o.created_at),
                        'sinWelcome', o.plantilla_slug = 'creacion-perfil-kids-sin-welcome',
                        'estado', o.estado::text,
                        'error', o.ultimo_error) ORDER BY o.created_at DESC), '[]'::json)
                 FROM notifications_outbox o
                WHERE o.child_person_id = b.id
                  AND o.plantilla_slug IN ('creacion-perfil-kids', 'creacion-perfil-kids-sin-welcome')
              ) AS "enviosRaw",
              b.perfil_completado_en AS "perfilCompletadoEn",
              (SELECT (max(al.created_at) AT TIME ZONE 'America/Bogota')::date::text
                 FROM audit_log al
                WHERE al.accion = 'contracts.aprobado' AND al.entidad = 'contracts_contract'
                  AND al.entidad_id = c.id::text) AS "fechaAprobacion"
         FROM contracts_contract c
         JOIN people_person b ON b.id = c.beneficiario_id
         LEFT JOIN identity_user u ON u.id = b.user_id
         LEFT JOIN enrollment_enrollment e ON e.contract_id = c.id AND e.estado = 'ACTIVA'
         LEFT JOIN scheduling_classroom cl ON cl.id = e.classroom_id
         LEFT JOIN catalog_course co ON co.id = cl.course_id
         LEFT JOIN catalog_campaign ca ON ca.id = co.campaign_id
         LEFT JOIN LATERAL (
              SELECT creado_en, usado_en, revocado_en, exige_welcome
                FROM contracts_enlace_perfil
               WHERE child_person_id = b.id
               ORDER BY creado_en DESC LIMIT 1) ep ON true
        WHERE c.estado = 'APROBADO'
          AND b.user_id IS NOT NULL
          AND ($1::text[] IS NULL OR c.country_code = ANY($1::text[]))
          ${extra}
        ORDER BY b.id, c.created_at DESC
     ) x
     ORDER BY x.campania NULLS LAST, x.salon NULLS LAST, x.nombre
     LIMIT $${String(values.length)}`,
    values,
  );
  return filas.map(
    ({ enlaceCreadoEn, enlaceUsadoEn, enlaceRevocadoEn, enlaceExigeWelcome, enviosRaw, ...f }) => ({
      ...f,
      envios: enviosRaw.slice(0, MAX_ENVIOS_POR_NINO).map((e) => ({
        en: e.en,
        sinWelcome: e.sinWelcome,
        ok: e.estado === "ENVIADA",
        error: e.error,
      })),
      enlace:
        enlaceCreadoEn === null
          ? null
          : {
              estado: estadoEnlacePerfil({ usadoEn: enlaceUsadoEn, revocadoEn: enlaceRevocadoEn }),
              creadoEn: enlaceCreadoEn,
              exigeWelcome: enlaceExigeWelcome !== false,
            },
    }),
  );
}

export interface EstadoPerfilNino {
  perfilCompletadoEn: string | null;
  sobreTi: string | null;
  hobbies: string | null;
  /** El último enlace emitido, si lo hay. */
  enlace: { estado: EstadoEnlacePerfil; creadoEn: string } | null;
  welcome: WelcomeDeNino | null;
}

export async function estadoPerfilNino(
  childPersonId: string,
  countryScope: string[] | null,
): Promise<EstadoPerfilNino> {
  await exigirAlcance(childPersonId, countryScope);
  const p = await queryOne<{
    perfilCompletadoEn: string | null;
    sobreTi: string | null;
    hobbies: string | null;
  }>(
    `SELECT perfil_completado_en AS "perfilCompletadoEn", sobre_ti AS "sobreTi", hobbies
       FROM people_person WHERE id = $1`,
    [childPersonId],
  );
  if (p === null) throw new NotFoundError("El niño no existe.");
  const e = await queryOne<{ creadoEn: string; usadoEn: string | null; revocadoEn: string | null }>(
    `SELECT creado_en AS "creadoEn", usado_en AS "usadoEn", revocado_en AS "revocadoEn"
       FROM contracts_enlace_perfil WHERE child_person_id = $1
      ORDER BY creado_en DESC LIMIT 1`,
    [childPersonId],
  );
  return {
    ...p,
    enlace: e === null ? null : { estado: estadoEnlacePerfil(e), creadoEn: e.creadoEn },
    welcome: await welcomeDeNino(childPersonId),
  };
}
