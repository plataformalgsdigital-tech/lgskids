import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { previoReceso } from "@/modules/contracts";
import { bootstrapIdentity } from "@/modules/identity";
import { handlerWithAuth, json } from "@/platform/http/handler";

bootstrapIdentity();

const fecha = z.string().regex(/^\d{4}-\d{2}-\d{2}$/);

/** POST /api/scheduling/resesos/previo — qué pasaría, SIN escribir: clases, nuevo fin y contratos. */
export const POST = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.sesiones.resesos");
  const body = z
    .object({
      items: z
        .array(z.object({ classroomId: z.uuid(), fecha }))
        .min(1)
        .max(200),
      desde: fecha,
      hasta: fecha,
    })
    .parse(await request.json());
  return json(
    await previoReceso({
      ...body,
      permitirPasadas: profile.hasPermission("op.sesiones.suspender_pasadas"),
      countryScope: auth.countryScope,
    }),
  );
});
