import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { bootstrapIdentity } from "@/modules/identity";
import { previoSuspension } from "@/modules/scheduling";
import { handlerWithAuth, json } from "@/platform/http/handler";

bootstrapIdentity();

/**
 * POST /api/scheduling/suspensiones/previo — qué pasaría al suspender esas clases, SIN
 * escribir nada: por salón, lo que se quita y lo que se agrega al final, el nuevo fin,
 * los niños cuyo contrato vence antes y por qué un salón no se podría suspender.
 */
export const POST = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.sesiones.suspensiones");
  const body = z
    .object({
      items: z
        .array(z.object({ classroomId: z.uuid(), fecha: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }))
        .min(1)
        .max(200),
    })
    .parse(await request.json());
  return json({
    salones: await previoSuspension({
      items: body.items,
      permitirPasadas: profile.hasPermission("op.sesiones.suspender_pasadas"),
      countryScope: auth.countryScope,
    }),
  });
});
