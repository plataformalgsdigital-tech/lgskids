import type { PoolClient } from "pg";
import { SQL_SECUENCIA_LECCIONES } from "@/modules/catalog";
import {
  SQL_EN_RESERVA,
  SQL_LINK_CLUB,
  SQL_ORDINAL_CLASE,
  SQL_SESION_CANCELADA,
} from "@/modules/scheduling";
import { execute, queryOne, queryRows } from "@/platform/db/query";
import { newId } from "@/platform/ids";

type Queryable = Pick<PoolClient, "query">;

export interface SessionInfo {
  id: string;
  classroomId: string;
  courseId: string;
  salon: string;
  tipo: string;
  fecha: string;
  startsAt: Date;
  numero: number;
  /**
   * Guía EFECTIVO de la sesión: el suyo si se lo cambiaron para ese día, si no
   * el del salón. Es el que decide el alcance del guía sobre la sesión — con el
   * del salón, un reemplazo de un día no podía ni pasar lista.
   */
  guiaUserId: string | null;
  /** Nombre COMPLETO del guía: SIEMPRE visible, aunque no se pueda cambiar. */
  guia: string | null;
  /** El guía es solo de ESTA sesión (reemplazo), no el del salón. */
  guiaSoloEstaSesion: boolean;
  /** Enlace de la clase (Zoom/meeting) del salón. */
  meetingUrl: string | null;
  /** Registro de la sesión: quién la cerró y cuándo. */
  cerradaPor: string | null;
  cerradaEn: string | null;
  campania: string | null;
  cursoTipo: string | null;
  cupo: number;
  /** Reservas del salón (contrato sin aprobar): ocupan cupo, no están en la lista. */
  enReserva: number;
  /**
   * La lección que toca en esta sesión, DERIVADA: la sesión N del curso es la
   * N-ésima lección del catálogo Curso de ese tipo, en el orden de los niveles
   * (Rookie → Ultimate) y luego por `orden`. Nada se guarda en la sesión: si
   * el catálogo se corrige o se regenera el salón, la cuenta sigue cuadrando.
   * Null para lo que no es parte de la secuencia (refuerzos, eventos con
   * `numero = 0`) o cuando el catálogo todavía no tiene tantas lecciones.
   */
  leccion: string | null;
  leccionNivel: string | null;
  /** La fila del catálogo Curso de esa lección (de ahí cuelga el Material Guía). */
  leccionRefId: string | null;
  /** Unidad, clase y temario de esa lección (columnas del catálogo Curso). */
  leccionUnidad: string | null;
  leccionClase: string | null;
  leccionContenido: string | null;
  /**
   * Puesto de la sesión entre las CLASES regulares del salón (sin clubes,
   * eventos ni refuerzos). Es el "Sesión N" que se muestra y el que elige la
   * lección. Null si no es una clase regular.
   */
  claseNumero: number | null;
  /**
   * Evento creado A MANO en el calendario (sesión extra, club, taller o
   * refuerzo): no nace del horario del salón (`slot_id` NULL). Es lo que se puede
   * EDITAR; las clases del horario se mueven con suspensiones y regeneración.
   */
  esEvento: boolean;
  duracionMin: number;
  nivel: string | null;
  observaciones: string | null;
  limiteUsuarios: number | null;
  /** Zona del salón: la hora del evento se escribe en su reloj. */
  timezone: string;
  /** Evento compartido entre salones (misma hora, guía y Zoom). */
  grupoId: string | null;
  /** Club de una TANDA semanal: su rango y cuántas semanas le quedan por delante. */
  tanda: { id: string; inicio: string; fin: string; futuras: number } | null;
  /** Club con link propio (Links de Clubes): su `meetingUrl` sale de ahí. */
  linkClubId: string | null;
  /** El guía la canceló y administración lo aprobó sin cubrirla: no se dicta. */
  /** No se dicta: cancelada sin reemplazo o SUSPENDIDA (con su motivo abajo). */
  cancelada: boolean;
  /** Evento suspendido desde la Agenda: su motivo (null = no está suspendido). */
  suspensionMotivo: string | null;
  /** Evento ABIERTO (p. ej. un Club para "Todos"): a quién es. */
  alcanceEtiqueta: string | null;
  /** Evento suelto abierto a otros salones (Agendar): su alcance; null = Todos. */
  apertura: {
    abierto: boolean;
    campaignId: string | null;
    curso: "JUNIOR" | "YOUNGSTER" | null;
    pais: "CL" | "CO" | "EC" | "PE" | null;
    classroomId: string | null;
  };
}

/** Nombre COMPLETO del guía efectivo `g` (su ficha, la del staff o el usuario). */
const NOMBRE_GUIA = `COALESCE(
              NULLIF(TRIM(CONCAT_WS(' ', gg.nombres, gg.apellidos)), ''),
              NULLIF(TRIM(CONCAT_WS(' ', gpf.nombres, gpf.apellidos)), ''),
              g.username)`;

/**
 * Sala de la sesión `s`: el link propio del Club (si lo tiene), si no la del
 * guía efectivo (`gg`) y, si no tiene, la del salón.
 */
const SALA_ZOOM = `COALESCE(${SQL_LINK_CLUB("s")}, NULLIF(TRIM(gg.zoom_url), ''), cl.meeting_url)`;

export async function getSessionInfo(sessionId: string): Promise<SessionInfo | null> {
  return queryOne<SessionInfo>(
    `SELECT s.id, s.classroom_id AS "classroomId", cl.course_id AS "courseId",
            cl.nombre AS salon, s.tipo::text AS tipo, s.fecha::text AS fecha,
            s.starts_at AS "startsAt", s.numero,
            COALESCE(s.guia_user_id, cl.guia_user_id) AS "guiaUserId",
            -- El nombre NO está en la cuenta: el guía lo tiene en su ficha
            -- (scheduling_guia) y el staff en identity_perfil. Sin esto el
            -- panel mostraba el usuario generado (vespinosa7913).
            ${NOMBRE_GUIA} AS guia,
            (s.guia_user_id IS NOT NULL
              AND s.guia_user_id IS DISTINCT FROM cl.guia_user_id) AS "guiaSoloEstaSesion",
            ${SALA_ZOOM} AS "meetingUrl", COALESCE(s.limite_usuarios, cl.cupo) AS cupo,
            ${SQL_EN_RESERVA("s")} AS "enReserva",
            -- Club UNO para varios salones: a quién es, en vez del salón anfitrión.
            CASE WHEN s.abierto THEN concat_ws(' · ',
                   COALESCE(ac.nombre, 'Todas las campañas'),
                   COALESCE(initcap(s.alcance_curso), 'Todos los cursos'),
                   COALESCE(s.alcance_pais, 'Todos los países'),
                   COALESCE(acl.nombre, 'Todos los salones')) END AS "alcanceEtiqueta",
            s.cerrada_por AS "cerradaPor", s.cerrada_en::text AS "cerradaEn",
            ca.nombre AS campania, co.tipo::text AS "cursoTipo",
            sec.leccion, sec.nivel AS "leccionNivel", sec.id AS "leccionRefId",
            sec.unidad AS "leccionUnidad", sec.clase AS "leccionClase",
            sec.contenido AS "leccionContenido",
            ord.n::int AS "claseNumero",
            (s.slot_id IS NULL) AS "esEvento", s.duracion_min AS "duracionMin", s.nivel,
            s.observaciones, s.limite_usuarios AS "limiteUsuarios", cl.timezone,
            s.grupo_id AS "grupoId", ${SQL_SESION_CANCELADA("s")} AS cancelada,
            s.suspension_motivo AS "suspensionMotivo",
            s.link_club_id AS "linkClubId",
            CASE WHEN tc.id IS NULL THEN NULL ELSE json_build_object(
              'id', tc.id, 'inicio', tc.inicio::text, 'fin', tc.fin::text,
              'futuras', (SELECT count(DISTINCT t2.starts_at)::int FROM scheduling_session t2
                           WHERE t2.tanda_id = tc.id AND t2.starts_at > now()
                             AND t2.cerrada_en IS NULL)) END AS tanda,
            json_build_object('abierto', s.abierto, 'campaignId', s.alcance_campaign_id,
                              'curso', s.alcance_curso, 'pais', s.alcance_pais,
                              'classroomId', s.alcance_classroom_id)
              AS apertura
       FROM scheduling_session s
       JOIN scheduling_classroom cl ON cl.id = s.classroom_id
       JOIN catalog_course co ON co.id = cl.course_id
       JOIN catalog_campaign ca ON ca.id = co.campaign_id
       LEFT JOIN ${SQL_ORDINAL_CLASE} ord ON ord.session_id = s.id
       LEFT JOIN ${SQL_SECUENCIA_LECCIONES} sec ON sec.curso = co.tipo AND sec.n = ord.n
       LEFT JOIN identity_user g ON g.id = COALESCE(s.guia_user_id, cl.guia_user_id)
       LEFT JOIN scheduling_guia gg ON gg.guia_user_id = g.id
       LEFT JOIN identity_perfil gpf ON gpf.user_id = g.id
       LEFT JOIN scheduling_tanda_club tc ON tc.id = s.tanda_id
       LEFT JOIN catalog_campaign ac ON ac.id = s.alcance_campaign_id
       LEFT JOIN scheduling_classroom acl ON acl.id = s.alcance_classroom_id
      WHERE s.id = $1`,
    [sessionId],
  );
}

export interface FilaHistorial {
  sessionId: string;
  classroomId: string;
  salon: string;
  tipo: string;
  fecha: string;
  startsAt: Date;
  guiaUserId: string | null;
  guia: string | null;
  meetingUrl: string | null;
  claseNumero: number | null;
  leccion: string | null;
  leccionNivel: string | null;
  estado: string | null;
  justificacion: string | null;
}

/**
 * HISTORIAL DE ASISTENCIA del niño: las sesiones ya empezadas de los salones
 * en que estuvo matriculado, DENTRO del tiempo en que lo estuvo, más cualquier
 * sesión en la que tenga una marca (aunque caiga fuera de esa ventana).
 *
 * La ventana importa: el niño que entra tarde no "faltó" a las clases de
 * antes de su matrícula, y el que se cambió de salón no falta a las del salón
 * que dejó. Una matrícula cerrada termina en su `updated_at`, que es cuando se
 * cerró. Las RESERVADAS no cuentan: el niño todavía no está en clase.
 */
export async function historialDeNino(childPersonId: string): Promise<FilaHistorial[]> {
  return queryRows<FilaHistorial>(
    `WITH ord AS ${SQL_ORDINAL_CLASE}, sec AS ${SQL_SECUENCIA_LECCIONES},
          ventanas AS (
            SELECT e.classroom_id, e.created_at AS desde,
                   CASE WHEN e.estado = 'ACTIVA' THEN now() ELSE e.updated_at END AS hasta
              FROM enrollment_enrollment e
             WHERE e.child_person_id = $1 AND e.estado <> 'RESERVADA'
          ),
          sesiones AS (
            -- Un CLUB de su salón no es suyo si no se inscribió (2026-10-29).
            SELECT s.id FROM scheduling_session s
              JOIN ventanas v ON v.classroom_id = s.classroom_id
             WHERE s.starts_at <= now() AND s.tipo <> 'CLUB'
               AND s.starts_at + make_interval(mins => s.duracion_min) >= v.desde
               AND s.starts_at <= v.hasta
            UNION
            -- Lo que se le agendó (clubes inscritos, recuperaciones), ya empezado.
            SELECT s.id FROM scheduling_agendado g
              JOIN scheduling_session s
                ON s.classroom_id = g.classroom_id AND s.starts_at = g.starts_at
             WHERE g.child_person_id = $1 AND g.estado = 'ACTIVA' AND s.starts_at <= now()
            UNION
            SELECT a.session_id FROM attendance_attendance a WHERE a.child_person_id = $1
          )
     SELECT s.id AS "sessionId", s.classroom_id AS "classroomId", cl.nombre AS salon,
            s.tipo::text AS tipo, s.fecha::text AS fecha, s.starts_at AS "startsAt",
            COALESCE(s.guia_user_id, cl.guia_user_id) AS "guiaUserId",
            ${NOMBRE_GUIA} AS guia,
            ${SALA_ZOOM} AS "meetingUrl", ord.n::int AS "claseNumero",
            sec.leccion, sec.nivel AS "leccionNivel",
            a.estado::text AS estado, a.justificacion
       FROM sesiones x
       JOIN scheduling_session s ON s.id = x.id
       JOIN scheduling_classroom cl ON cl.id = s.classroom_id
       JOIN catalog_course co ON co.id = cl.course_id
       LEFT JOIN ord ON ord.session_id = s.id
       LEFT JOIN sec ON sec.curso = co.tipo AND sec.n = ord.n
       LEFT JOIN attendance_attendance a ON a.session_id = s.id AND a.child_person_id = $1
       LEFT JOIN identity_user g ON g.id = COALESCE(s.guia_user_id, cl.guia_user_id)
       LEFT JOIN scheduling_guia gg ON gg.guia_user_id = g.id
       LEFT JOIN identity_perfil gpf ON gpf.user_id = g.id
      ORDER BY s.starts_at DESC`,
    [childPersonId],
  );
}

/** Salón de la matrícula ACTIVA del niño: solo ahí se puede marcar asistencia. */
export async function salonActivoDeNino(childPersonId: string): Promise<string | null> {
  const row = await queryOne<{ classroomId: string }>(
    `SELECT classroom_id AS "classroomId" FROM enrollment_enrollment
      WHERE child_person_id = $1 AND estado = 'ACTIVA' LIMIT 1`,
    [childPersonId],
  );
  return row?.classroomId ?? null;
}

export interface RosterConPais {
  childPersonId: string;
  nombres: string;
  apellidos: string;
  username: string | null;
  paisContrato: string;
  /** Viene de OTRO salón: se le agendó esta sesión (Academic management › Agendar). */
  agendado: boolean;
}

/**
 * Roster DERIVADO de matrículas activas, con el país del contrato de cada niño,
 * MÁS los niños de otros salones agendados en ESTA sesión (salón + instante: la
 * reserva sobrevive a la regeneración del horario). Sin `startsAt`, solo el salón.
 * Un CLUB es SOLO de inscritos (2026-10-29): su lista son los agendados, aunque
 * sean del mismo salón (ver `SQL_EN_LISTA`).
 */
export async function getRosterConPais(
  classroomId: string,
  startsAt?: Date | string,
): Promise<RosterConPais[]> {
  return queryRows<RosterConPais>(
    `SELECT * FROM (
       SELECT p.id AS "childPersonId", p.nombres, p.apellidos, u.username,
              c.country_code AS "paisContrato", false AS agendado
         FROM enrollment_enrollment e
         JOIN people_person p ON p.id = e.child_person_id
         JOIN contracts_contract c ON c.id = e.contract_id
         LEFT JOIN identity_user u ON u.id = p.user_id
        WHERE e.classroom_id = $1 AND e.estado = 'ACTIVA'
          AND NOT EXISTS (SELECT 1 FROM scheduling_session cs
                           WHERE cs.classroom_id = $1 AND cs.starts_at = $2 AND cs.tipo = 'CLUB')
       UNION ALL
       -- "agendado" = viene de OTRO salón (el inscrito de un club de su salón, no).
       SELECT p.id, p.nombres, p.apellidos, u.username, p.country_code,
              NOT EXISTS (SELECT 1 FROM enrollment_enrollment pe
                           WHERE pe.child_person_id = p.id AND pe.classroom_id = $1
                             AND pe.estado = 'ACTIVA')
         FROM scheduling_agendado a
         JOIN people_person p ON p.id = a.child_person_id
         LEFT JOIN identity_user u ON u.id = p.user_id
        WHERE a.classroom_id = $1 AND a.starts_at = $2 AND a.estado = 'ACTIVA'
     ) r
     ORDER BY r.apellidos, r.nombres`,
    [classroomId, startsAt ?? null],
  );
}

/** Países (de la lista dada) que tienen feriado en la fecha. */
export async function paisesConFeriado(fecha: string, paises: string[]): Promise<Set<string>> {
  if (paises.length === 0) return new Set();
  const rows = await queryRows<{ country_code: string }>(
    `SELECT country_code FROM scheduling_holiday
      WHERE fecha = $1::date AND country_code = ANY($2)`,
    [fecha, paises],
  );
  return new Set(rows.map((r) => r.country_code));
}

export interface MarcaExistente {
  childPersonId: string;
  estado: string;
  justificacion: string | null;
  participo: boolean;
  comentarioUsuario: string | null;
  notaPrivada: string | null;
  requiereAtencion: boolean;
}

export async function getMarcasDeSesion(sessionId: string): Promise<MarcaExistente[]> {
  return queryRows<MarcaExistente>(
    `SELECT child_person_id AS "childPersonId", estado::text AS estado, justificacion,
            participo, comentario_usuario AS "comentarioUsuario",
            nota_privada AS "notaPrivada", requiere_atencion AS "requiereAtencion"
       FROM attendance_attendance WHERE session_id = $1`,
    [sessionId],
  );
}

/** UPSERT: re-marcar actualiza la marca existente. */
export async function upsertMarca(
  tx: Queryable,
  input: {
    sessionId: string;
    childPersonId: string;
    estado: string;
    justificacion: string | null;
    marcadoPor: string;
    /**
     * Ficha del alumno en la sesión. `undefined` = no tocar (una marca masiva
     * de asistencia no debe borrar el comentario que el guía ya escribió).
     */
    participo?: boolean | undefined;
    comentarioUsuario?: string | null | undefined;
    notaPrivada?: string | null | undefined;
    requiereAtencion?: boolean | undefined;
  },
): Promise<void> {
  await execute(
    // COALESCE con el valor existente: los campos que llegan `null` (porque
    // el llamador no los envió) conservan lo que ya había.
    `INSERT INTO attendance_attendance
       (id, session_id, child_person_id, estado, justificacion, marcado_por,
        participo, comentario_usuario, nota_privada, requiere_atencion, updated_at)
     VALUES ($1, $2, $3, $4::attendance_estado, $5, $6,
             COALESCE($7::boolean, FALSE), $8, $9, COALESCE($10::boolean, FALSE), now())
     ON CONFLICT (session_id, child_person_id) DO UPDATE
        SET estado = $4::attendance_estado, justificacion = $5,
            marcado_por = $6, updated_at = now(),
            participo = COALESCE($7::boolean, attendance_attendance.participo),
            comentario_usuario = COALESCE($8, attendance_attendance.comentario_usuario),
            nota_privada = COALESCE($9, attendance_attendance.nota_privada),
            requiere_atencion = COALESCE($10::boolean, attendance_attendance.requiere_atencion)`,
    [
      newId(),
      input.sessionId,
      input.childPersonId,
      input.estado,
      input.justificacion,
      input.marcadoPor,
      input.participo ?? null,
      input.comentarioUsuario ?? null,
      input.notaPrivada ?? null,
      input.requiereAtencion ?? null,
    ],
    tx,
  );
}
