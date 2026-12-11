import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { listaDeSesion, verificarAccesoGuia } from "@/modules/attendance";
import { autorizarMisiones, unidadMapa } from "@/modules/catalog";
import { bootstrapIdentity } from "@/modules/identity";
import {
  cerrarSesion,
  reabrirSesion,
  repeticionesDeSesion,
  solicitarRepeticion,
} from "@/modules/scheduling";
import { ValidationError } from "@/platform/errors";
import { handlerWithAuth, json } from "@/platform/http/handler";

bootstrapIdentity();

/**
 * Registro de la sesión: cerrarla y pedir repetirla.
 *
 * Quién puede qué:
 *  - CERRAR: el guía del salón (o coordinación). Se acota con
 *    `verificarAccesoGuia`, el mismo guardia que ya usa la asistencia — así un
 *    guía no cierra sesiones de salones ajenos.
 *  - SOLICITAR repetición: además, `sesiones.solicitar_repeticion` (2026-10-14:
 *    por decisión del negocio, por ahora solo superadmin).
 *  - REABRIR: solo coordinación (`salones.gestionar`).
 */

async function sessionIdDe(context: unknown): Promise<string> {
  const ctx = context as { params: Promise<{ sessionId?: string }> };
  const p = await ctx.params;
  if (typeof p.sessionId !== "string") throw new ValidationError("Falta la sesión.");
  return p.sessionId;
}

function ipDe(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

/**
 * Al REGISTRAR la sesión se abre la misión de su unidad a TODA la lista —vinieran
 * o no—: el niño que faltó también necesita el libro y el cuaderno de lo que se
 * dio. La unidad y el nivel son los de la LECCIÓN de la sesión (derivada del
 * catálogo), no los que cada niño trae en curso.
 *
 * No puede tumbar el registro: la sesión ya quedó cerrada. Si algo falla, o la
 * clase no tiene una unidad con parada en el mapa (repaso, evaluación, club), el
 * guía la abre a mano con "Abrir misión". Abrir de nuevo no duplica y se puede
 * cerrar lo abierto.
 */
async function abrirMisionAlRegistrar(
  sessionId: string,
  userId: string,
  ip: string | null,
): Promise<{ abierta: boolean; unidad?: number; nivel?: string; ninos?: number; motivo?: string }> {
  try {
    const { sesion, lista } = await listaDeSesion(sessionId);
    const nivel = sesion.leccionNivel;
    const parada = unidadMapa(
      sesion.leccionUnidad,
      sesion.cursoTipo ?? undefined,
      nivel ?? undefined,
    );
    if (nivel === null || parada === null) {
      return { abierta: false, motivo: "La lección de esta sesión no tiene una unidad del mapa." };
    }
    if (lista.length === 0) return { abierta: false, motivo: "La sesión no tiene niños." };
    const resultados = await autorizarMisiones({
      actorUserId: userId,
      childPersonIds: lista.map((f) => f.childPersonId),
      parada,
      nivel,
      sessionId,
      ip,
    });
    return {
      abierta: true,
      unidad: parada,
      nivel,
      ninos: resultados.filter((r) => r.nivel !== null && r.noAplica !== true).length,
    };
  } catch {
    return { abierta: false, motivo: "No se pudo abrir la misión; ábrela con «Abrir misión»." };
  }
}

/** GET — estado del registro y solicitudes de repetición de la sesión. */
export const GET = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_VER);
  const sessionId = await sessionIdDe(context);
  return json({
    repeticiones: await repeticionesDeSesion(sessionId),
    // El botón "Solicitar repetir sesión" solo se muestra a quien lo puede usar.
    puedeSolicitarRepeticion: profile.hasPermission(PERMISOS.SESIONES_SOLICITAR_REPETICION),
  });
});

const cuerpoSchema = z.discriminatedUnion("accion", [
  z.object({
    accion: z.literal("cerrar"),
    /** Hora de pared a la que se dictó, en la zona del salón. */
    horaReal: z.string().regex(/^([01][0-9]|2[0-3]):[0-5][0-9]$/, "La hora debe ser HH:MM."),
    nota: z.string().max(1000).nullish(),
    /** Confirmación explícita cuando no hay ninguna asistencia marcada. */
    sinAsistentes: z.boolean().default(false),
  }),
  z.object({ accion: z.literal("reabrir") }),
  z.object({
    accion: z.literal("solicitar_repeticion"),
    motivo: z.string().min(5).max(500),
    repetirLeccion: z.boolean().default(false),
    /** Lección de la referencia curricular. Informativa. */
    cursoRefId: z.uuid().nullish(),
  }),
]);

/** POST — cerrar, reabrir o solicitar repetición. */
export const POST = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.ASISTENCIA_GESTIONAR);
  const sessionId = await sessionIdDe(context);
  const puedeGestionar = profile.hasPermission(PERMISOS.SALONES_GESTIONAR);
  await verificarAccesoGuia(sessionId, {
    userId: auth.userId,
    puedeGestionarCualquierSalon: puedeGestionar,
  });

  const body = cuerpoSchema.parse(await request.json());
  const ip = ipDe(request);

  if (body.accion === "cerrar") {
    profile.requireOpcion("op.calendario.registrar");
    const registro = await cerrarSesion({
      actorUserId: auth.userId,
      sessionId,
      horaReal: body.horaReal,
      nota: body.nota ?? null,
      sinAsistentes: body.sinAsistentes,
      ip,
    });
    return json({ ...registro, mision: await abrirMisionAlRegistrar(sessionId, auth.userId, ip) });
  }
  if (body.accion === "reabrir") {
    // Deshacer un cierre es corrección administrativa, no tarea del guía.
    profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
    profile.requireOpcion("op.calendario.reabrir");
    return json(await reabrirSesion({ actorUserId: auth.userId, sessionId, ip }));
  }
  // Pedir la repetición tiene permiso propio (por ahora, solo superadmin).
  profile.requirePermission(PERMISOS.SESIONES_SOLICITAR_REPETICION);
  return json(
    await solicitarRepeticion({
      actorUserId: auth.userId,
      sessionId,
      motivo: body.motivo,
      repetirLeccion: body.repetirLeccion,
      cursoRefId: body.cursoRefId ?? null,
      ip,
    }),
    { status: 201 },
  );
});
