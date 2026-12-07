import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { bootstrapIdentity } from "@/modules/identity";
import { reactivarSuspension } from "@/modules/scheduling";
import { handlerWithAuth, json } from "@/platform/http/handler";

bootstrapIdentity();

/** POST /api/scheduling/suspensiones/[id]/reactivar — la fecha (futura) vuelve a dictarse. */
export const POST = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.SALONES_GESTIONAR);
  profile.requireOpcion("op.sesiones.suspender");
  const id = z.uuid().parse((await context.params)["id"]);
  return json(
    await reactivarSuspension({
      actorUserId: auth.userId,
      countryScope: auth.countryScope,
      suspensionId: id,
      ip: request.headers.get("x-forwarded-for"),
    }),
  );
});
