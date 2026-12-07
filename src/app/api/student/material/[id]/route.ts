import { z } from "zod";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import {
  PARADA_WELCOME,
  archivoDeMaterial,
  misionesAutorizadas,
  respuestaMaterial,
  todasLasUnidades,
} from "@/modules/catalog";
import { bootstrapIdentity } from "@/modules/identity";
import { NotFoundError } from "@/platform/errors";
import { handlerWithAuth } from "@/platform/http/handler";
import { origenPublico } from "@/platform/http/origen";
import { alcanceDelAlumno } from "../alcance";

bootstrapIdentity();

/**
 * GET /api/student/material/[id][?descargar=1] — sirve un libro al NIÑO.
 *
 * Tres comprobaciones, y las tres importan:
 * 1. que el archivo SEA material PUBLICADO (si no, esta ruta serviría cualquier
 *    archivo de `files` —fotos de menores incluidas— a quien tuviera el id, o un
 *    libro que el equipo todavía está revisando);
 * 2. que sea de SU curso y de un nivel que ya alcanzó;
 * 3. si es un PDF, que su guía haya abierto esa unidad —o una posterior, ver
 *    `caminoAbierto`—. El Welcome va siempre, como en el libro, y los dos PDF
 *    del NIVEL ENTERO piden TODAS las unidades del nivel (cinco en Youngster·Elite).
 * Cualquiera que falle responde 404, no 403: no se confirma que el id exista.
 */
export const GET = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.PANEL_ALUMNO);
  const id = z.uuid().parse((await context.params)["id"]);

  const [material, alcance] = await Promise.all([
    archivoDeMaterial(id),
    alcanceDelAlumno(auth.userId),
  ]);
  if (
    material === null ||
    // Un BORRADOR está en revisión: lo ve el equipo, nunca un niño.
    material.borrador ||
    material.curso !== alcance.curso ||
    !alcance.alcanzados.includes(material.nivel)
  ) {
    throw new NotFoundError("Ese material no está en tu recorrido.");
  }
  if (material.tipo !== "interactivo") {
    const abiertas = await misionesAutorizadas(alcance.personaId, material.curso, material.nivel);
    const abierta =
      material.parada === null
        ? // Sin unidad: el del NIVEL ENTERO (cualquiera de los dos PDF), que
          // pide todas las unidades del nivel abiertas.
          todasLasUnidades(abiertas, material.curso, material.nivel)
        : material.parada === PARADA_WELCOME || abiertas.includes(material.parada);
    if (!abierta) throw new NotFoundError("Tu guía todavía no abrió eso.");
  }
  return respuestaMaterial(id, material, {
    descargar: request.nextUrl.searchParams.get("descargar") === "1",
    origen: origenPublico(request),
  });
});
