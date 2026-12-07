import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { handlerWithAuth, json } from "@/platform/http/handler";
import {
  agenda,
  cambiarGuia,
  cambiarGuiaDeSesion,
  crearSalon,
  detalleSalon,
  editarSalon,
  eliminarSalon,
  generarSalonesDesdeCatalogo,
  agregarSalonDesdeCatalogo,
  impactoFinDePrograma,
  listarSalones,
  moverFinDePrograma,
  misNinosDeGuia,
  obtenerDetalleSesion,
  regenerarSesiones,
  sesionesFuturasDelSalon,
} from "../application/gestion-salones";
import { suspenderDia } from "../application/suspensiones";
import {
  actualizarHorario,
  cambiarActivoHorario,
  crearHorario,
  eliminarHorario,
  listarHorarios,
} from "../application/horarios-catalogo";

const slotSchema = z.object({
  tipo: z.enum(["SESION", "CLUB"]),
  diaSemana: z.number().int().min(0).max(6),
  horaLocal: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
  duracionMin: z.number().int().min(30).max(180).optional(),
});

const crearSchema = z.object({
  courseId: z.uuid(),
  nombre: z.string().min(2).max(60),
  guiaUserId: z.uuid().nullish(),
  cupo: z.number().int().min(1).max(50),
  meetingUrl: z.url().nullish(),
  timezone: z.string().min(3).max(40),
  holidayCountry: z
    .string()
    .length(2)
    .transform((c) => c.toUpperCase()),
  slots: z.array(slotSchema).min(1).max(4),
});

function ip(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

async function idFromContext(context: {
  params: Promise<Record<string, string | string[]>>;
}): Promise<string> {
  const params = await context.params;
  return z.uuid().parse(params["id"]);
}

/** POST /api/scheduling/classrooms — crea salón + horario + TODAS las sesiones. */
export const crearSalonHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.salon_crear");
  const body = crearSchema.parse(await request.json());
  const resultado = await crearSalon({
    actorUserId: auth.userId,
    ...body,
    guiaUserId: body.guiaUserId ?? null,
    meetingUrl: body.meetingUrl ?? null,
    ip: ip(request),
  });
  return json(resultado, { status: 201 });
});

/** GET /api/scheduling/classrooms?courseId= */
export const listarSalonesHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_VER);
  const courseId = request.nextUrl.searchParams.get("courseId");
  // ALCANCE DEL GUÍA: en la lista solo ve SUS salones. Misma regla que la
  // agenda del calendario; se aplica en el SERVIDOR, no ocultando en la UI.
  const soloSuyos =
    profile.hasPermission(PERMISOS.PANEL_GUIA) &&
    !profile.hasPermission(PERMISOS.SALONES_GESTIONAR);
  const salones = await listarSalones(
    courseId !== null && courseId !== "" ? z.uuid().parse(courseId) : undefined,
    soloSuyos ? auth.userId : undefined,
  );
  return json({ salones });
});

/** GET /api/scheduling/classrooms/[id] — detalle con sesiones y fin REAL. */
export const detalleSalonHandler = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_VER);
  const id = await idFromContext(context);
  return json(await detalleSalon(id));
});

/** POST /api/scheduling/classrooms/[id]/regenerate */
export const regenerarHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.regenerar");
  const id = await idFromContext(context);
  const resultado = await regenerarSesiones({
    actorUserId: auth.userId,
    classroomId: id,
    ip: ip(request),
  });
  return json(resultado);
});

const suspenderSchema = z.object({
  fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  motivo: z.string().min(5).max(300),
});

/** POST /api/scheduling/classrooms/[id]/suspend — corre la sesión al final. */
export const suspenderHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.suspender");
  const id = await idFromContext(context);
  const body = suspenderSchema.parse(await request.json());
  const resultado = await suspenderDia({
    actorUserId: auth.userId,
    countryScope: auth.countryScope,
    classroomId: id,
    ...body,
    permitirPasadas: profile.hasPermission("op.sesiones.suspender_pasadas"),
    ip: ip(request),
  });
  return json(resultado);
});

const fechaSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato YYYY-MM-DD");

/** GET /api/scheduling/agenda?from=&to=&campaignId= — sesiones del mes (todos los salones). */
export const agendaHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_VER);
  const q = request.nextUrl.searchParams;
  const desde = fechaSchema.parse(q.get("from"));
  const hasta = fechaSchema.parse(q.get("to"));
  const campaignRaw = q.get("campaignId");
  const campaignId =
    campaignRaw !== null && campaignRaw !== "" ? z.uuid().parse(campaignRaw) : undefined;
  // ALCANCE DEL GUÍA: en el calendario solo ve las sesiones de SUS salones.
  // Lo que distingue a un guía puro de coordinación es no poder gestionar
  // cualquier salón; el filtro se aplica en el SERVIDOR, no ocultando en la UI.
  const soloSuyas =
    profile.hasPermission(PERMISOS.PANEL_GUIA) &&
    !profile.hasPermission(PERMISOS.SALONES_GESTIONAR);
  return json({
    sesiones: await agenda({
      desde,
      hasta,
      campaignId,
      ...(soloSuyas && { guiaUserId: auth.userId }),
    }),
  });
});

/** GET /api/scheduling/sessions/[sessionId] — detalle de sesión (evento + salón + guía). */
export const detalleSesionHandler = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_VER);
  const params = await context.params;
  const sessionId = z.uuid().parse(params["sessionId"]);
  return json(await obtenerDetalleSesion(sessionId));
});

// ---- Panel del GUÍA (restringido al guía logueado) ----

/** GET /api/guia/agenda?from=&to= — sesiones de los salones del guía logueado. */
export const agendaGuiaHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.PANEL_GUIA);
  const q = request.nextUrl.searchParams;
  const desde = fechaSchema.parse(q.get("from"));
  const hasta = fechaSchema.parse(q.get("to"));
  return json({ sesiones: await agenda({ desde, hasta, guiaUserId: auth.userId }) });
});

/** GET /api/guia/salones — salones asignados al guía logueado. */
export const misSalonesHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.PANEL_GUIA);
  return json({ salones: await listarSalones(undefined, auth.userId) });
});

/** GET /api/guia/ninos — niños matriculados en los salones del guía logueado. */
export const misNinosHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.PANEL_GUIA);
  return json({ ninos: await misNinosDeGuia(auth.userId) });
});

const cambiarGuiaSchema = z.object({ guiaUserId: z.uuid().nullable() });

/**
 * POST /api/scheduling/classrooms/[id]/guide — cambia (o quita) el guía del
 * SALÓN: de aquí en adelante. Devuelve cuántas sesiones movió, para que la
 * pantalla lo diga en vez de dejarlo a la imaginación.
 */
export const cambiarGuiaHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.salon_editar");
  const id = await idFromContext(context);
  const body = cambiarGuiaSchema.parse(await request.json());
  const cambio = await cambiarGuia({
    actorUserId: auth.userId,
    classroomId: id,
    guiaUserId: body.guiaUserId,
    ip: ip(request),
  });
  return json({ ok: true, ...cambio });
});

/** GET /api/scheduling/classrooms/[id]/guide — qué movería el cambio (para la advertencia). */
export const alcanceCambioGuiaHandler = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.salon_editar");
  const id = await idFromContext(context);
  return json({ sesionesFuturas: await sesionesFuturasDelSalon(id) });
});

/**
 * POST /api/scheduling/sessions/[sessionId]/guia — guía de UNA sesión.
 * El reemplazo de un día: no toca el salón ni las demás sesiones.
 */
export const cambiarGuiaSesionHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.cambiar_guia");
  const params = await context.params;
  const sessionId = z.uuid().parse(params["sessionId"]);
  const body = cambiarGuiaSchema.parse(await request.json());
  return json(
    await cambiarGuiaDeSesion({
      actorUserId: auth.userId,
      sessionId,
      guiaUserId: body.guiaUserId,
      ip: ip(request),
    }),
  );
});

const editarSalonSchema = z.object({
  cupo: z.number().int().min(1).max(50).optional(),
  guiaUserId: z.uuid().nullable().optional(),
  activo: z.boolean().optional(),
});

/** PATCH /api/scheduling/classrooms/[id] — edita cupo, guía y/o activo. */
export const editarSalonHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.salon_editar");
  const id = await idFromContext(context);
  const body = editarSalonSchema.parse(await request.json());
  const cambio = await editarSalon({
    actorUserId: auth.userId,
    classroomId: id,
    ...body,
    ip: ip(request),
  });
  return json({ ok: true, ...cambio });
});

/** DELETE /api/scheduling/classrooms/[id] — elimina el salón (si no tiene matrículas). */
export const eliminarSalonHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.calendario.salon_editar");
  const id = await idFromContext(context);
  await eliminarSalon({ actorUserId: auth.userId, classroomId: id, ip: ip(request) });
  return json({ ok: true });
});

/** POST /api/scheduling/campaigns/[id]/generate — crea los salones de la campaña
 * desde el catálogo de horarios (guía pendiente). Idempotente. */
export const generarSalonesHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.campania_salones");
  const id = await idFromContext(context);
  const resultado = await generarSalonesDesdeCatalogo({
    actorUserId: auth.userId,
    campaignId: id,
    ip: ip(request),
  });
  return json(resultado, { status: 201 });
});

const agregarSalonSchema = z.object({
  horarioId: z.uuid(),
  cupo: z.number().int().min(1).max(50).optional(),
});

/** POST /api/scheduling/campaigns/[id]/salon — agrega UN salón desde un horario del catálogo. */
export const agregarSalonHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.campania_salones");
  const id = await idFromContext(context);
  const body = agregarSalonSchema.parse(await request.json());
  const resultado = await agregarSalonDesdeCatalogo({
    actorUserId: auth.userId,
    campaignId: id,
    horarioId: body.horarioId,
    cupo: body.cupo,
    ip: ip(request),
  });
  return json(resultado, { status: 201 });
});

const ISO_DATE = /^\d{4}-\d{2}-\d{2}$/;

/**
 * GET /api/scheduling/campaigns/[id]/fin-programa?fin=YYYY-MM-DD — PREVIO.
 * Cuántas sesiones quedarían por salón y qué historia se perdería. No escribe.
 */
export const impactoFinProgramaHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.campania_editar");
  const id = await idFromContext(context);
  const q = request.nextUrl.searchParams;
  const fin = z.string().regex(ISO_DATE).parse(q.get("fin"));
  const inicio = z
    .string()
    .regex(ISO_DATE)
    .optional()
    .parse(q.get("inicio") ?? undefined);
  return json(await impactoFinDePrograma(id, fin, inicio));
});

/** POST /api/scheduling/campaigns/[id]/fin-programa — mueve la ventana y regenera. */
export const moverFinProgramaHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.campania_editar");
  const id = await idFromContext(context);
  const body = z
    .object({
      fin: z.string().regex(ISO_DATE),
      inicio: z.string().regex(ISO_DATE).optional(),
    })
    .parse(await request.json());
  return json(
    await moverFinDePrograma({
      actorUserId: auth.userId,
      campaignId: id,
      fin: body.fin,
      inicio: body.inicio,
      ip: ip(request),
    }),
  );
});

// ---- Catálogo de horarios (mantenimiento) ----

const crearHorarioSchema = z.object({
  tipoCurso: z.enum(["JUNIOR", "YOUNGSTER"]),
  grupoPais: z.enum(["01", "02"]),
  salonNumero: z.string().regex(/^\d{2}$/),
  etiqueta: z.string().min(2).max(60),
  orden: z.number().int().min(0).max(999).optional(),
  slots: z.array(slotSchema).min(1).max(4),
});

/** GET /api/scheduling/horarios?tipoCurso=&grupoPais=&activos=1 — lista del catálogo. */
export const listarHorariosHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_VER);
  const q = request.nextUrl.searchParams;
  const tipoCurso = q.get("tipoCurso");
  const grupoPais = q.get("grupoPais");
  const soloActivos = q.get("activos") === "1";
  return json({
    horarios: await listarHorarios({
      ...(tipoCurso !== null && tipoCurso !== "" && { tipoCurso }),
      ...(grupoPais !== null && grupoPais !== "" && { grupoPais }),
      soloActivos,
    }),
  });
});

/** POST /api/scheduling/horarios — crea un horario del catálogo. */
export const crearHorarioHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.horarios_editar");
  const body = crearHorarioSchema.parse(await request.json());
  const resultado = await crearHorario({ actorUserId: auth.userId, ...body, ip: ip(request) });
  return json(resultado, { status: 201 });
});

const actualizarHorarioSchema = z.object({
  tipoCurso: z.enum(["JUNIOR", "YOUNGSTER"]),
  grupoPais: z.enum(["01", "02"]),
  salonNumero: z.string().regex(/^\d{2}$/),
  etiqueta: z.string().min(2).max(60),
  orden: z.number().int().min(0).max(999).optional(),
  slots: z.array(slotSchema).min(1).max(4),
});

/** PUT /api/scheduling/horarios/[id] — edita un horario del catálogo. */
export const actualizarHorarioHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.horarios_editar");
  const id = await idFromContext(context);
  const body = actualizarHorarioSchema.parse(await request.json());
  await actualizarHorario({ actorUserId: auth.userId, horarioId: id, ...body, ip: ip(request) });
  return json({ ok: true });
});

/** DELETE /api/scheduling/horarios/[id] — elimina un horario del catálogo. */
export const eliminarHorarioHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.horarios_editar");
  const id = await idFromContext(context);
  await eliminarHorario({ actorUserId: auth.userId, horarioId: id, ip: ip(request) });
  return json({ ok: true });
});

const toggleHorarioSchema = z.object({ activo: z.boolean() });

/** PATCH /api/scheduling/horarios/[id] — activa/desactiva un horario. */
export const toggleHorarioHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.mant.horarios_editar");
  const id = await idFromContext(context);
  const body = toggleHorarioSchema.parse(await request.json());
  await cambiarActivoHorario({
    actorUserId: auth.userId,
    horarioId: id,
    activo: body.activo,
    ip: ip(request),
  });
  return json({ ok: true });
});
