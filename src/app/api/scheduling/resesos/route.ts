import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import {
  MOTIVO_RECESO_MAX,
  REFERENCIA_RECESO_MAX,
  REFERENCIA_RECESO_MIN,
  crearReceso,
  resesosRegistrados,
} from "@/modules/contracts";
import { bootstrapIdentity } from "@/modules/identity";
import { handlerWithAuth, json } from "@/platform/http/handler";

bootstrapIdentity();

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** GET /api/scheduling/resesos — resesos registrados (`salones.gestionar` + `op.sesiones.resesos`). */
export const GET = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.sesiones.resesos");
  return json({
    registrados: await resesosRegistrados(),
    puedeCrear: profile.hasPermission("op.sesiones.resesos_crear"),
    referenciaMin: REFERENCIA_RECESO_MIN,
    referenciaMax: REFERENCIA_RECESO_MAX,
    motivoMax: MOTIVO_RECESO_MAX,
  });
});

/**
 * POST — crea el receso: suspende las clases elegidas y corre el final del contrato de
 * los niños de esos salones los días del rango. Referencia y motivo obligatorios.
 */
export const POST = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requirePermission(PERMISOS.CONTRATOS_GESTIONAR);
  profile.requireOpcion("op.sesiones.resesos_crear");
  const body = z
    .object({
      items: z
        .array(z.object({ classroomId: z.uuid(), fecha }))
        .min(1)
        .max(200),
      desde: fecha,
      hasta: fecha,
      referencia: z.string().max(REFERENCIA_RECESO_MAX * 2),
      motivo: z.string().max(MOTIVO_RECESO_MAX * 2),
    })
    .parse(await request.json());
  return json(
    await crearReceso({
      actorUserId: auth.userId,
      countryScope: auth.countryScope,
      ...body,
      permitirPasadas: profile.hasPermission("op.sesiones.suspender_pasadas"),
      ip: request.headers.get("x-forwarded-for"),
    }),
  );
});
