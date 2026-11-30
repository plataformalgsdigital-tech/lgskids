import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { ninosSinPerfil } from "@/modules/contracts";
import { bootstrapIdentity } from "@/modules/identity";
import { handlerWithAuth, json } from "@/platform/http/handler";

bootstrapIdentity();

/**
 * GET — Servicio › Usuarios sin perfil creado: niños con contrato aprobado que
 * todavía no completaron su perfil (`personas.ver`, con alcance por país).
 * Con `origen=LGS` y `perfil=SIN|CREADO|TODOS` es también la pestaña "Reservas
 * confirmadas (Aprobados)" de Usuarios Nuevos.
 * El envío del enlace va por la ruta de siempre de la ficha del niño.
 */
export const GET = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.PERSONAS_VER);
  const url = new URL(request.url);
  const q = z
    .object({
      campaignId: z.uuid().optional(),
      buscar: z.string().max(100).optional(),
      origen: z.enum(["LGS"]).optional(),
      perfil: z.enum(["SIN", "CREADO", "TODOS"]).optional(),
    })
    .parse({
      campaignId: url.searchParams.get("campaignId") || undefined,
      buscar: url.searchParams.get("buscar") || undefined,
      origen: url.searchParams.get("origen") || undefined,
      perfil: url.searchParams.get("perfil") || undefined,
    });
  return json({
    ninos: await ninosSinPerfil({
      countryScope: auth.countryScope,
      campaignId: q.campaignId ?? null,
      buscar: q.buscar ?? null,
      soloLgs: q.origen === "LGS",
      ...(q.perfil !== undefined && { perfil: q.perfil }),
    }),
    puedeEnviar: profile.hasPermission("op.kids.enlace_perfil"),
  });
});
