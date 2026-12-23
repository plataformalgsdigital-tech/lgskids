import { z } from "zod";
import { NextResponse } from "next/server";
import { PERMISOS, getAccessProfile } from "@/modules/access";
import { descargarArchivo } from "@/modules/files";
import { handler, handlerWithAuth, json } from "@/platform/http/handler";
import { origenPublico } from "@/platform/http/origen";
import { NotFoundError, ValidationError } from "@/platform/errors";
import {
  arteAsignado,
  arteId,
  descargarImagenCurso,
  subirArte,
  type ArteTipo,
} from "../application/imagen-curso";
import { getHotspots, setHotspots } from "../application/hotspots";
import {
  TAMANO_MAXIMO_MATERIAL,
  archivoDeMaterial,
  descartarBorrador,
  eliminarMaterial,
  publicarBorrador,
  estadoMaterial,
  subirMaterial,
  tipoMaterialValido,
  type ArchivoMaterial,
  type MaterialResumen,
} from "../application/material";
import {
  CLAVE_AUTORIZACIONES_LIBRO,
  MENSAJE_ALMACEN_LIBRO,
  PREFIJO_NOMBRE_LIBRO,
  cspLibro,
  inyectarPuente,
  urlLibroConPuente,
  autorizacionPreviaDelLibro,
} from "../domain/libro-interactivo";
import { baseVideosLibro } from "../application/video-libro";
import { vocesParaLibro } from "../application/voz-libro";
import { paradaValida, paradasDelNivel, unidadesDelNivel } from "../domain/unidad-mapa";
import {
  MAX_AVISOS_LOGIN,
  agregarAvisoLogin,
  avisoVigente,
  avisosLoginVigentes,
  descargarAvisoLoginPublico,
  editarAvisosLogin,
  getAvisoLogin,
  hoyAvisoLogin,
  quitarAvisoLogin,
  setAvisoLoginActivo,
  type AvisoLogin,
} from "../application/aviso-login";
import {
  TICKER_MAX_CARACTERES,
  borrarTicker,
  getTicker,
  guardarTicker,
  setTickerActivo,
  setTickerColor,
  tickerVigente,
} from "../application/ticker";
import { crearCampania } from "../application/crear-campania";
import { actualizarFechasCampania, eliminarCampania } from "../application/editar-campania";
import { detalleCampania, listarCampanias } from "../application/consultas";
import {
  actualizarReferenciaNivel,
  actualizarReferenciaQuiz,
  obtenerReferenciaNivel,
  obtenerReferenciaQuiz,
} from "../application/referencia-curricular";
import {
  actualizarCursoReferencia,
  crearCursoReferencia,
  eliminarCursoReferencia,
  importarCursoReferencia,
  validarImportacionCurso,
  listarCursoReferencia,
  obtenerCursoReferencia,
} from "../application/curso-referencia";

const FECHA = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Formato YYYY-MM-DD");

const crearSchema = z.object({
  nombre: z.string().min(3).max(80),
  inicio: FECHA, // inicio de campaña
  cursoInicio: FECHA, // inicio del curso
  fin: FECHA.optional(), // editable; por defecto inicio + 12 meses
});

const actualizarSchema = z.object({
  nombre: z.string().min(3).max(80).optional(),
  inicio: FECHA.optional(),
  fin: FECHA.optional(),
  finalVenta: FECHA.optional(),
});

/** POST /api/catalog/campaigns — crea la campaña con toda su estructura. */
export const crearCampaniaHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.campania_crear");

  const body = crearSchema.parse(await request.json());
  const campania = await crearCampania({
    actorUserId: auth.userId,
    ...body,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });
  return json({ campania }, { status: 201 });
});

/** GET /api/catalog/campaigns — lista con estado derivado por fecha. */
export const listarCampaniasHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  return json({ campanias: await listarCampanias() });
});

/** GET /api/catalog/campaigns/[id] — árbol completo de la campaña. */
export const detalleCampaniaHandler = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  const params = await context.params;
  const id = z.uuid().parse(params["id"]);
  return json({ campania: await detalleCampania(id) });
});

/** DELETE /api/catalog/campaigns/[id] — elimina la campaña con sus salones. */
export const eliminarCampaniaHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.campania_eliminar");
  const params = await context.params;
  const id = z.uuid().parse(params["id"]);
  return json(
    await eliminarCampania({
      actorUserId: auth.userId,
      campaignId: id,
      ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
    }),
  );
});

/** PATCH /api/catalog/campaigns/[id] — edita nombre, inicio, fin y cierre de ventas. */
export const actualizarCampaniaHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.campania_editar");
  const params = await context.params;
  const id = z.uuid().parse(params["id"]);
  const body = actualizarSchema.parse(await request.json());
  await actualizarFechasCampania({
    actorUserId: auth.userId,
    campaignId: id,
    ...body,
    ip: request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null,
  });
  return json({ ok: true });
});

// ============================================================
// Referencia curricular (material/video/actividades/evaluación)
// ============================================================

function ipDe(request: Request): string | null {
  return request.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? null;
}

async function idParam(context: {
  params: Promise<Record<string, string | string[]>>;
}): Promise<string> {
  return z.uuid().parse((await context.params)["id"]);
}

const materialItem = z.object({
  nombre: z.string().min(1).max(200),
  url: z.string().min(1).max(1000),
});
const actividadItem = z.object({
  nombre: z.string().min(1).max(200),
  link: z.string().min(1).max(1000),
});
const preguntaItem = z.object({
  id: z.string().max(60).optional(),
  tipo: z.enum(["opcion_multiple", "verdadero_falso"]).default("opcion_multiple"),
  enunciado: z.string().min(1).max(1000),
  opciones: z.array(z.string().max(500)).min(2).max(6),
  correcta: z.number().int().min(0).max(5),
  explicacion: z.string().max(1000).optional(),
});

// Tabla maestra catalog_curso
const cursoBaseSchema = {
  curso: z.enum(["JUNIOR", "YOUNGSTER"]),
  nivel: z.enum(["ROOKIE", "CHAMPION", "ELITE", "LEGENDARY", "ULTIMATE"]),
  unidad: z.string().max(120).nullish(),
  // Contenido del quiz (JSON libre): el editor de Referencia guarda un arreglo de
  // preguntas; Gestión de Contenido guarda { cuestionarios: [...] }. La forma la
  // definen los editores; aquí solo se persiste como JSONB.
  quiz: z.unknown().nullish(),
  leccion: z.string().min(1).max(200),
  orden: z.number().int().min(0).max(999).optional(),
  contenido: z.string().max(20000).nullish(),
  video: z.string().max(1000).nullish(),
  clase: z.string().max(200).nullish(),
  clubes: z.array(actividadItem).max(50).optional(),
  materialUsuario: z.array(materialItem).max(50).optional(),
  materialGuia: z.array(materialItem).max(50).optional(),
  actividades: z.array(actividadItem).max(50).optional(),
  recursos: z.array(actividadItem).max(50).optional(),
};
const cursoCrearSchema = z.object(cursoBaseSchema);

const refNivelSchema = z.object({
  descripcion: z.string().max(5000).nullable().optional(),
  recursos: z.array(actividadItem).max(50).optional(),
});
const refQuizSchema = z.object({
  modo: z.enum(["IA", "MANUAL"]).optional(),
  minutos: z.number().int().min(1).max(180).nullable().optional(),
  preguntas: z.array(preguntaItem).max(100).optional(),
});

/** GET /api/catalog/curso?curso=&nivel= — lista la referencia maestra de cursos. */
export const cursoReferenciaListHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  const q = request.nextUrl.searchParams;
  const curso = q.get("curso");
  const nivel = q.get("nivel");
  return json({
    referencias: await listarCursoReferencia({
      ...(curso !== null && curso !== "" && { curso }),
      ...(nivel !== null && nivel !== "" && { nivel }),
    }),
  });
});

/** POST /api/catalog/curso — crea una fila de referencia (curso·nivel·módulo·lección). */
export const cursoReferenciaCrearHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.lecciones_editar");
  const body = cursoCrearSchema.parse(await request.json());
  const r = await crearCursoReferencia({ actorUserId: auth.userId, ...body, ip: ipDe(request) });
  return json(r, { status: 201 });
});

// El CSV nunca trae cuestionarios: `quiz` queda fuera a propósito, para que
// una carga no pueda pisar lo que se arma en Gestión de Contenido.
const cursoBulkSchema = z.object({
  filas: z
    .array(
      z
        .object(cursoBaseSchema)
        .omit({ quiz: true })
        .extend({ linea: z.number().int().min(1).optional() }),
    )
    .min(1)
    .max(1000),
});

/**
 * POST /api/catalog/curso/bulk/validar — el PREVIO: dice qué fila se crea, cuál
 * se actualiza (y qué le cambia) y cuál tiene error, SIN escribir nada.
 */
export const cursoReferenciaValidarHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.admin.carga_csv");
  const body = cursoBulkSchema.parse(await request.json());
  return json(await validarImportacionCurso(body.filas));
});

/** POST /api/catalog/curso/bulk — carga el archivo, todo o nada. */
export const cursoReferenciaBulkHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.admin.carga_csv");
  const body = cursoBulkSchema.parse(await request.json());
  const r = await importarCursoReferencia({
    actorUserId: auth.userId,
    filas: body.filas,
    ip: ipDe(request),
  });
  return json(r);
});

/** GET /api/catalog/curso/[id] */
export const cursoReferenciaGetHandler = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  return json({ referencia: await obtenerCursoReferencia(await idParam(context)) });
});

/** PUT /api/catalog/curso/[id] */
export const cursoReferenciaPutHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.lecciones_editar");
  const id = await idParam(context);
  const body = cursoCrearSchema.parse(await request.json());
  await actualizarCursoReferencia({ actorUserId: auth.userId, id, ...body, ip: ipDe(request) });
  return json({ ok: true });
});

/** DELETE /api/catalog/curso/[id] */
export const cursoReferenciaDeleteHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.lecciones_editar");
  const id = await idParam(context);
  await eliminarCursoReferencia({ actorUserId: auth.userId, id, ip: ipDe(request) });
  return json({ ok: true });
});

/** GET /api/catalog/levels/[id]/referencia */
export const referenciaNivelGetHandler = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  return json({ referencia: await obtenerReferenciaNivel(await idParam(context)) });
});

/** PUT /api/catalog/levels/[id]/referencia */
export const referenciaNivelPutHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.lecciones_editar");
  const id = await idParam(context);
  const body = refNivelSchema.parse(await request.json());
  await actualizarReferenciaNivel({
    actorUserId: auth.userId,
    levelId: id,
    ...body,
    ip: ipDe(request),
  });
  return json({ ok: true });
});

/** GET /api/catalog/quizzes/[id]/referencia */
export const referenciaQuizGetHandler = handlerWithAuth(async (_request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  return json({ referencia: await obtenerReferenciaQuiz(await idParam(context)) });
});

/** PUT /api/catalog/quizzes/[id]/referencia */
export const referenciaQuizPutHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.lecciones_editar");
  const id = await idParam(context);
  const body = refQuizSchema.parse(await request.json());
  await actualizarReferenciaQuiz({
    actorUserId: auth.userId,
    quizId: id,
    ...body,
    ip: ipDe(request),
  });
  return json({ ok: true });
});

// ============================================================
// Arte curricular (banner · premio · unidad · insignia · mapa · vobo) por curso/nivel
// ============================================================

const TIPOS_ARTE: readonly ArteTipo[] = [
  "banner",
  "premio",
  "unidad",
  "insignia",
  "mapa",
  "vobo",
  "aviso_login",
];

/**
 * La parada llega como texto en el formulario/query; sin número válido, no aplica.
 *
 * OJO con el CERO: es la parada Welcome, no "ausente". Un `n > 0` aquí la
 * descartaba en silencio y el arte del Welcome se guardaba en la clave del
 * nivel entero, sin que nada fallara.
 */
function unidadParam(v: string | null | undefined): number | undefined {
  if (typeof v !== "string" || v.trim() === "") return undefined;
  const n = Number(v);
  return paradaValida(n) ? n : undefined;
}
function tipoArte(v: string | null | undefined): ArteTipo {
  return (TIPOS_ARTE as readonly string[]).includes(v ?? "") ? (v as ArteTipo) : "banner";
}

/** POST /api/catalog/imagen-curso — multipart (tipo?, curso?, nivel?, archivo). */
export const imagenCursoSubirHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  const form = await request.formData().catch(() => null);
  const archivo = form?.get("archivo");
  if (form === null || !(archivo instanceof File)) {
    throw new ValidationError(
      "Envía multipart/form-data con 'archivo' (y curso/nivel según el tipo).",
    );
  }
  const tipo = tipoArte(typeof form.get("tipo") === "string" ? (form.get("tipo") as string) : null);
  // La misma ruta sube el arte curricular y la imagen del aviso de login: cada
  // una con la opción de SU pantalla.
  profile.requireOpcion(tipo === "aviso_login" ? "op.admin.aviso_login" : "op.mant.imagenes_subir");
  const curso = typeof form.get("curso") === "string" ? (form.get("curso") as string) : undefined;
  const nivel = typeof form.get("nivel") === "string" ? (form.get("nivel") as string) : undefined;
  const unidad = unidadParam(
    typeof form.get("unidad") === "string" ? (form.get("unidad") as string) : null,
  );
  const r = await subirArte({
    actorUserId: auth.userId,
    tipo,
    ...(curso !== undefined && { curso }),
    ...(nivel !== undefined && { nivel }),
    ...(unidad !== undefined && { unidad }),
    nombreOriginal: archivo.name,
    mime: archivo.type,
    bytes: Buffer.from(await archivo.arrayBuffer()),
  });
  return json(r, { status: 201 });
});

/**
 * GET /api/catalog/imagen-curso?tipo=&curso=&nivel= — id del arte vigente (o null)
 * y las PARADAS de ese nivel, para que la pantalla no copie cuántas unidades tiene
 * (Youngster·Elite tiene cinco; los demás, cuatro).
 */
export const imagenCursoInfoHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  const q = request.nextUrl.searchParams;
  const curso = q.get("curso") ?? undefined;
  const nivel = q.get("nivel") ?? undefined;
  const id = await arteId(tipoArte(q.get("tipo")), curso, nivel, unidadParam(q.get("unidad")));
  return json({
    id,
    url: id !== null ? `/api/catalog/imagen-curso/${id}` : null,
    paradas: curso !== undefined && nivel !== undefined ? paradasDelNivel(curso, nivel) : null,
  });
});

/**
 * GET /api/catalog/imagen-curso/asignadas — todo el arte vigente, con su URL,
 * para descargarlo de una vez desde Imágenes de curso.
 */
export const imagenesAsignadasHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  const arte = await arteAsignado();
  return json({
    imagenes: arte.map((a) => ({ ...a, url: `/api/catalog/imagen-curso/${a.id}` })),
  });
});

/** GET /api/catalog/imagen-curso/[id] — sirve la imagen (autenticado; arte curricular). */
export const imagenCursoServeHandler = handlerWithAuth(async (_request, _auth, context) => {
  const id = await idParam(context);
  const { meta, bytes } = await descargarImagenCurso(id);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": meta.mime,
      "Content-Disposition": "inline",
      // Los bytes de un id NO cambian nunca: subir arte nuevo crea otro
      // archivo y por tanto otra URL. Con 5 minutos el navegador volvía a
      // bajar el mismo banner de megas cada vez que el niño entraba, que era
      // la mitad del problema de "a veces no carga". Sigue siendo `private`:
      // es material del alumno y no debe quedar en cachés compartidas.
      "Cache-Control": "private, max-age=31536000, immutable",
    },
  });
});

// ============================================================
// Material del alumno (libro interactivo HTML + libro imprimible PDF)
// ============================================================

function textoForm(form: FormData, campo: string): string {
  const v = form.get(campo);
  return typeof v === "string" ? v : "";
}

/** "" = sin unidad (el libro interactivo, o el PDF antiguo de todo el nivel). */
function paradaDeForm(valor: string): number | null {
  if (valor.trim() === "") return null;
  const n = Number(valor);
  if (!paradaValida(n)) throw new ValidationError(`Unidad inválida: ${valor}.`);
  return n;
}

/**
 * GET /api/catalog/material — qué hay cargado, por curso y nivel.
 *
 * Cada libro interactivo viaja con lo que hace falta para abrirlo en SU
 * pestaña, igual que lo ve el niño: la base de sus videos (con token) y la
 * caja. Van AQUÍ y no en una segunda llamada porque `window.open` tiene que
 * ocurrir en el mismo clic; tras esperar una respuesta, el navegador lo toma
 * por ventana emergente y lo bloquea.
 */
export const materialEstadoHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  const cursos = await estadoMaterial();
  return json({
    tamanoMaximo: TAMANO_MAXIMO_MATERIAL,
    cursos: Object.fromEntries(
      await Promise.all(
        Object.entries(cursos).map(async ([curso, filas]) => [
          curso,
          await Promise.all(
            filas.map(async (f) => {
              const voces = await vocesParaLibro(curso, f.nivel);
              const conCaja = (libro: MaterialResumen | null) =>
                libro === null
                  ? null
                  : {
                      ...libro,
                      // La URL con la versión del puente (ver `VERSION_PUENTE`).
                      url: urlLibroConPuente(`/api/catalog/material/${libro.id}`),
                      videosBase: baseVideosLibro(libro.id),
                      voces,
                      // Vista previa del equipo y del advisor: TODAS las unidades de ESTE
                      // libro, ni una más (si sobra una, el libro descarta la lista).
                      autorizacion: autorizacionPreviaDelLibro(curso, f.nivel),
                    };
              return {
                ...f,
                interactivo: conCaja(f.interactivo),
                // El libro EN REVISIÓN se abre igual que el vigente: misma caja,
                // mismos videos y voces del nivel. Así se revisa lo que verá el niño.
                borradores: { ...f.borradores, interactivo: conCaja(f.borradores.interactivo) },
              };
            }),
          ),
        ]),
      ),
    ),
    libro: {
      prefijo: PREFIJO_NOMBRE_LIBRO,
      mensaje: MENSAJE_ALMACEN_LIBRO,
      claveAutorizaciones: CLAVE_AUTORIZACIONES_LIBRO,
    },
    // La vista previa del EQUIPO abre todas las unidades (se revisa el libro entero);
    // al niño solo le llegan las que su guía le abrió. La lista va en CADA libro
    // (`interactivo.autorizacion`), no aquí: una lista única con la unidad 5 de
    // Youngster·Elite hacía que los libros de cuatro unidades la descartaran entera.
  });
});

/** POST /api/catalog/material — multipart (tipo, curso, nivel, archivo). Reemplaza. */
export const materialSubirHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.material_subir");
  const form = await request.formData().catch(() => null);
  const archivo = form?.get("archivo");
  if (form === null || !(archivo instanceof File)) {
    throw new ValidationError("Envía multipart/form-data con tipo, curso, nivel y 'archivo'.");
  }
  const tipo = textoForm(form, "tipo");
  if (!tipoMaterialValido(tipo)) {
    throw new ValidationError("Tipo inválido: 'interactivo' o 'imprimible'.");
  }
  const r = await subirMaterial({
    actorUserId: auth.userId,
    tipo,
    curso: textoForm(form, "curso"),
    nivel: textoForm(form, "nivel"),
    // El PDF va por unidad; el libro interactivo, por nivel (lo exige `subirMaterial`).
    parada: paradaDeForm(textoForm(form, "parada")),
    nombreOriginal: archivo.name,
    bytes: Buffer.from(await archivo.arrayBuffer()),
    // revisar=1: queda EN REVISIÓN y el vigente sigue intacto hasta publicarlo.
    borrador: textoForm(form, "revisar") === "1",
  });
  return json(r, { status: 201 });
});

const borradorSchema = z.object({
  accion: z.enum(["publicar", "descartar"]),
  tipo: z.string(),
  curso: z.string(),
  nivel: z.string(),
  parada: z.number().int().nullable().optional(),
});

/**
 * POST /api/catalog/material/borrador — { accion: publicar|descartar, tipo, curso,
 * nivel, parada? }. Publicar reemplaza al vigente por el que se revisó; descartar
 * lo borra y deja el vigente como estaba.
 */
export const materialBorradorHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.material_subir");
  const body = borradorSchema.parse(await request.json().catch(() => ({})));
  if (!tipoMaterialValido(body.tipo)) {
    throw new ValidationError("Tipo inválido: 'interactivo', 'imprimible' o 'actividades'.");
  }
  const casilla = {
    actorUserId: auth.userId,
    tipo: body.tipo,
    curso: body.curso,
    nivel: body.nivel,
    parada: body.parada ?? null,
  };
  return json(
    body.accion === "publicar" ? await publicarBorrador(casilla) : await descartarBorrador(casilla),
  );
});

/**
 * DELETE /api/catalog/material?tipo=&curso=&nivel=&parada= — quita un material.
 * Sin `parada` en el PDF se quita el del nivel entero, el que se cargaba antes
 * de que fuera por unidad.
 */
export const materialEliminarHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.material_subir");
  const q = request.nextUrl.searchParams;
  const tipo = q.get("tipo");
  if (!tipoMaterialValido(tipo)) {
    throw new ValidationError("Tipo inválido: 'interactivo' o 'imprimible'.");
  }
  return json(
    await eliminarMaterial({
      actorUserId: auth.userId,
      tipo,
      curso: q.get("curso") ?? "",
      nivel: q.get("nivel") ?? "",
      parada: paradaDeForm(q.get("parada") ?? ""),
    }),
  );
});

/**
 * La respuesta que SIRVE un material ya autorizado. La comparten la vista
 * previa del equipo y la del niño, que autorizan distinto pero deben servir
 * exactamente igual.
 *
 * El HTML sale con el puente inyectado y la CSP de la caja (origen opaco, sin
 * red, solo enmarcable por la plataforma). Su única salida es la ruta de SUS
 * videos y audios, `<origen>/api/material/<id>/`: `origen` es el que ve el
 * navegador (`origenPublico`: localhost, la IP de la red o el dominio), NO
 * `nextUrl.origin`, que detrás del proxy es el puerto del contenedor. El PDF,
 * en línea o como descarga.
 * Los bytes de un id no cambian nunca —reemplazar crea otro archivo—, de ahí
 * la caché inmutable: 30 MB se bajan una vez por dispositivo.
 */
export async function respuestaMaterial(
  id: string,
  material: ArchivoMaterial,
  opciones: { descargar: boolean; origen: string },
): Promise<NextResponse> {
  const { bytes } = await descargarArchivo(id);
  const cache = "private, max-age=31536000, immutable";
  if (material.tipo === "interactivo") {
    return new NextResponse(new Uint8Array(inyectarPuente(bytes)), {
      headers: {
        "Content-Type": "text/html; charset=utf-8",
        "Content-Security-Policy": cspLibro(`${opciones.origen}/api/material/${id}/`),
        "Content-Disposition": "inline",
        "Cache-Control": cache,
      },
    });
  }
  const nombre = encodeURIComponent(material.nombreOriginal);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${opciones.descargar ? "attachment" : "inline"}; filename*=UTF-8''${nombre}`,
      "Cache-Control": cache,
    },
  });
}

/** GET /api/catalog/material/[id][?descargar=1] — vista previa del equipo. */
export const materialVerHandler = handlerWithAuth(async (request, auth, context) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  const id = await idParam(context);
  const material = await archivoDeMaterial(id);
  if (material === null) throw new NotFoundError("El material no existe.");
  return respuestaMaterial(id, material, {
    descargar: request.nextUrl.searchParams.get("descargar") === "1",
    origen: origenPublico(request),
  });
});

// ============================================================
// Hotspots del arte (posiciones de unidades/premio/centro para "Avance")
// ============================================================

/** GET /api/catalog/hotspots?scope=&curso=&nivel= — hotspots normalizados. */
export const hotspotsInfoHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  const q = request.nextUrl.searchParams;
  const curso = q.get("curso") ?? "";
  const nivel = q.get("nivel") ?? "";
  const data = await getHotspots(q.get("scope") ?? "ISLA", curso, nivel);
  // Cuántas unidades marca el editor en ESE nivel (Youngster·Elite: cinco).
  return json({ ...data, nUnidades: unidadesDelNivel(curso, nivel) });
});

const hotspotsBodySchema = z.object({
  scope: z.enum(["ISLA", "MAPA"]),
  curso: z.string(),
  nivel: z.string(),
  data: z.unknown(),
});

/** PUT /api/catalog/hotspots — guarda (upsert) los hotspots de (scope, curso, nivel). */
export const hotspotsGuardarHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.mant.mapa_editar");
  const body = hotspotsBodySchema.parse(await request.json());
  const data = await setHotspots({ actorUserId: auth.userId, ...body });
  return json(data);
});

// ============================================================
// Aviso de la pantalla de login (imagen cambiable + interruptor)
// ============================================================

/**
 * GET /api/public/login-aviso — PÚBLICO (sin sesión): lo consume /login.
 * Solo revela los avisos vigentes y sus URLs (por id de AVISO, nunca de archivo).
 */
export const avisoLoginPublicoHandler = handler(async () => {
  const vigentes = await avisosLoginVigentes();
  const avisos = vigentes.map((a) => ({
    id: a.id,
    // `v` = archivo: cambia si se reemplaza la imagen, así el navegador no
    // muestra una vieja de su caché.
    url: `/api/public/login-aviso/imagen?id=${encodeURIComponent(a.id)}&v=${a.fileId.slice(0, 8)}`,
  }));
  return json({
    activo: avisos.length > 0,
    avisos,
    // Compatibilidad con un login antiguo abierto durante el despliegue.
    url: avisos[0]?.url ?? null,
  });
});

/**
 * GET /api/public/login-aviso/imagen?id= — PÚBLICO: sirve la imagen de UN aviso.
 * Recibe el id del aviso (no de archivo) y solo responde si ese aviso está
 * vigente. Así apagarlo deja de EXPONER la imagen, no solo de mostrarla, y no
 * se puede usar para pedir archivos privados.
 */
export const avisoLoginImagenHandler = handler(async (request) => {
  const id = request.nextUrl.searchParams.get("id");
  const { meta, bytes } = await descargarAvisoLoginPublico(id);
  return new NextResponse(new Uint8Array(bytes), {
    headers: {
      "Content-Type": meta.mime,
      "Content-Disposition": "inline",
      "Cache-Control": "public, max-age=60",
    },
  });
});

/** Estado para el panel: el panel SÍ está autenticado y previsualiza por la ruta de arte. */
function estadoAvisoPanel(estado: AvisoLogin) {
  const hoy = hoyAvisoLogin();
  return {
    activo: estado.activo,
    actualizadoEn: estado.actualizadoEn,
    hoy,
    max: MAX_AVISOS_LOGIN,
    avisos: estado.avisos.map((a) => ({
      id: a.id,
      nombre: a.nombre,
      activo: a.activo,
      orden: a.orden,
      desde: a.desde,
      hasta: a.hasta,
      subidoEn: a.subidoEn,
      vigente: avisoVigente(a, hoy),
      url: `/api/catalog/imagen-curso/${a.fileId}`,
    })),
  };
}

async function perfilAvisoLogin(userId: string) {
  const profile = await getAccessProfile(userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.admin.aviso_login");
}

/** GET /api/catalog/aviso-login — estado para el panel (ve también los apagados). */
export const avisoLoginEstadoHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  return json(estadoAvisoPanel(await getAvisoLogin()));
});

const fechaAviso = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .nullable()
  .optional();
const avisoLoginBodySchema = z.object({
  activo: z.boolean().optional(),
  avisos: z
    .array(
      z.object({
        id: z.string().min(1),
        nombre: z.string().max(80).optional(),
        activo: z.boolean().optional(),
        desde: fechaAviso,
        hasta: fechaAviso,
      }),
    )
    .max(MAX_AVISOS_LOGIN)
    .optional(),
});

/**
 * PATCH /api/catalog/aviso-login — { activo } prende/apaga todos los avisos;
 * { avisos: [...] } guarda orden, nombre, activo y fechas (lista completa).
 */
export const avisoLoginActivarHandler = handlerWithAuth(async (request, auth) => {
  await perfilAvisoLogin(auth.userId);
  const body = avisoLoginBodySchema.parse(await request.json());
  if (body.activo !== undefined) await setAvisoLoginActivo(body.activo, auth.userId);
  if (body.avisos !== undefined) await editarAvisosLogin(body.avisos, auth.userId);
  return json(estadoAvisoPanel(await getAvisoLogin()));
});

/** POST /api/catalog/aviso-login — multipart (archivo, nombre?, desde?, hasta?): agrega un aviso. */
export const avisoLoginAgregarHandler = handlerWithAuth(async (request, auth) => {
  await perfilAvisoLogin(auth.userId);
  const form = await request.formData().catch(() => null);
  const archivo = form?.get("archivo");
  if (form === null || !(archivo instanceof File)) {
    throw new ValidationError("Envía multipart/form-data con 'archivo'.");
  }
  const campo = (k: string) => (typeof form.get(k) === "string" ? (form.get(k) as string) : "");
  const estado = await agregarAvisoLogin({
    actorUserId: auth.userId,
    nombreOriginal: archivo.name,
    mime: archivo.type,
    bytes: Buffer.from(await archivo.arrayBuffer()),
    nombre: campo("nombre"),
    desde: campo("desde"),
    hasta: campo("hasta"),
  });
  return json(estadoAvisoPanel(estado), { status: 201 });
});

/** DELETE /api/catalog/aviso-login?id= — quita SOLO ese aviso; los demás quedan igual. */
export const avisoLoginQuitarHandler = handlerWithAuth(async (request, auth) => {
  await perfilAvisoLogin(auth.userId);
  const id = request.nextUrl.searchParams.get("id");
  if (id === null || id === "") throw new ValidationError("Falta el id del aviso.");
  return json(estadoAvisoPanel(await quitarAvisoLogin(id, auth.userId)));
});

// ============================================================
// Ticker (texto que se desplaza bajo el encabezado del panel)
// ============================================================

/** GET /api/ticker — cualquier usuario con sesión: el texto vigente o null. */
export const tickerVigenteHandler = handlerWithAuth(async () => {
  const v = await tickerVigente();
  const res = json({ ticker: v });
  res.headers.set("Cache-Control", "no-store");
  return res;
});

/** GET /api/catalog/ticker — estado completo para administración. */
export const tickerEstadoHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_VER);
  return json({ ...(await getTicker()), max: TICKER_MAX_CARACTERES });
});

const tickerBodySchema = z.object({
  /** Con texto: reemplaza o agrega. Sin texto: solo cambia activo/color. */
  texto: z.string().max(TICKER_MAX_CARACTERES).optional(),
  modo: z.enum(["REEMPLAZAR", "AGREGAR"]).optional(),
  color: z.string().optional(),
  activo: z.boolean().optional(),
});

/** PUT /api/catalog/ticker — guarda el mensaje y/o prende, apaga o cambia el color. */
export const tickerGuardarHandler = handlerWithAuth(async (request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.admin.aviso_login");
  const body = tickerBodySchema.parse(await request.json());
  const actual = await getTicker();
  if (body.texto !== undefined && body.texto.trim() !== "") {
    await guardarTicker({
      actorUserId: auth.userId,
      texto: body.texto,
      modo: body.modo ?? "REEMPLAZAR",
      color: body.color ?? actual.color,
      activo: body.activo ?? true,
    });
  } else {
    if (body.color !== undefined) await setTickerColor(body.color, auth.userId);
    if (body.activo !== undefined) await setTickerActivo(body.activo, auth.userId);
  }
  return json({ ...(await getTicker()), max: TICKER_MAX_CARACTERES });
});

/** DELETE /api/catalog/ticker — borra el mensaje (queda apagado). */
export const tickerBorrarHandler = handlerWithAuth(async (_request, auth) => {
  const profile = await getAccessProfile(auth.userId);
  profile.requirePermission(PERMISOS.CATALOGO_GESTIONAR);
  profile.requireOpcion("op.admin.aviso_login");
  await borrarTicker(auth.userId);
  return json({ ...(await getTicker()), max: TICKER_MAX_CARACTERES });
});
