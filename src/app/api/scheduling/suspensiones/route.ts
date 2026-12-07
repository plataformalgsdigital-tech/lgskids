import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { bootstrapIdentity } from "@/modules/identity";
import {
  MOTIVO_SUSPENSION_MAX,
  MOTIVO_SUSPENSION_MIN,
  opcionesSuspension,
  sesionesParaSuspender,
  suspenderSesiones,
  suspensionesRegistradas,
} from "@/modules/scheduling";
import { handlerWithAuth, json } from "@/platform/http/handler";

bootstrapIdentity();

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);
const lista = (v: string | null) =>
  v === null || v === ""
    ? undefined
    : v
        .split(",")
        .map((x) => x.trim())
        .filter(Boolean);

/**
 * GET /api/scheduling/suspensiones — Académica › Sesiones › Suspensiones.
 *   ?opciones=1 → solo los catálogos de los filtros y las suspensiones registradas;
 *   ?desde=&hasta=&campaignId=&cursos=&salones=&guias= → además, las clases que cumplen.
 * `salones.gestionar` + `op.sesiones.suspensiones`; alcance por país del salón.
 */
export const GET = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.sesiones.suspensiones");
  const q = request.nextUrl.searchParams;
  const campaignRaw = q.get("campaignId");
  const campaignId = campaignRaw ? z.uuid().parse(campaignRaw) : undefined;
  const base = {
    opciones: await opcionesSuspension(auth.countryScope),
    registradas: await suspensionesRegistradas({ countryScope: auth.countryScope, campaignId }),
    puedeSuspender: profile.hasPermission("op.sesiones.suspender"),
    puedePasadas: profile.hasPermission("op.sesiones.suspender_pasadas"),
    motivoMin: MOTIVO_SUSPENSION_MIN,
    motivoMax: MOTIVO_SUSPENSION_MAX,
  };
  if (q.get("desde") === null) return json({ ...base, sesiones: [] });
  const desde = fecha.parse(q.get("desde"));
  const hasta = fecha.parse(q.get("hasta") || desde);
  const uuids = (v: string | null) => lista(v)?.map((x) => z.uuid().parse(x));
  return json({
    ...base,
    sesiones: await sesionesParaSuspender({
      desde,
      hasta,
      campaignId,
      cursos: lista(q.get("cursos"))?.map((c) => z.enum(["JUNIOR", "YOUNGSTER"]).parse(c)),
      classroomIds: uuids(q.get("salones")),
      guiaUserIds: uuids(q.get("guias")),
      countryScope: auth.countryScope,
    }),
  });
});

const itemsSchema = z
  .array(z.object({ classroomId: z.uuid(), fecha }))
  .min(1)
  .max(200);

/**
 * POST — suspende las clases elegidas (motivo obligatorio). Un salón con conflicto de
 * contrato solo con `aceptarConflictos`; clases ya pasadas (sin dictar) solo con
 * `op.sesiones.suspender_pasadas`.
 */
export const POST = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.sesiones.suspender");
  const body = z
    .object({
      items: itemsSchema,
      motivo: z.string().max(MOTIVO_SUSPENSION_MAX * 2),
      aceptarConflictos: z.boolean().optional(),
    })
    .parse(await request.json());
  return json({
    resultados: await suspenderSesiones({
      actorUserId: auth.userId,
      countryScope: auth.countryScope,
      items: body.items,
      motivo: body.motivo,
      aceptarConflictos: body.aceptarConflictos === true,
      permitirPasadas: profile.hasPermission("op.sesiones.suspender_pasadas"),
      ip: request.headers.get("x-forwarded-for"),
    }),
  });
});
