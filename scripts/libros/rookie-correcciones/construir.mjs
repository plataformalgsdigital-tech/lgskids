// Genera la versión CORREGIDA del libro JUNIOR Rookie a partir del HTML que usa la plataforma.
//
//   node scripts/libros/rookie-correcciones/construir.mjs [origen.html] [destino.html]
//
// No edita el original. Todo cambio es un parche con ancla: si el libro de origen cambia y un
// ancla ya no existe, el script FALLA en vez de dejar el libro a medias.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bloquesScript, leerLiteral, reemplazarUno, validarSintaxis } from "./html.mjs";
import {
  EQUIPO,
  HISTORIAS,
  NOMBRE_LETRA,
  corregirEvaluaciones,
  corregirPaginas,
  quitarCancion,
  renombrarPersonaje,
} from "./datos.mjs";
import { parchearProyectos, CAPA_PROYECTOS_ESTILO } from "./proyectos.mjs";
import { inventarioDeAudio, intervencionesSembradas, inventarioCsv } from "./audio.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(aqui, "../../..");
const ORIGEN_POR_DEFECTO = path.join(
  RAIZ,
  "Libros/Junior/Rookie/Interactivo/LGS_Kids_JUNIOR_Rookie_Interactivo_Proyectos.html",
);

const leerCapa = (nombre) => fs.readFileSync(path.join(aqui, "capa", nombre), "utf8");

export function construir(html) {
  const bloques = bloquesScript(html);
  const iD = bloques.findIndex((b) => b.texto.includes("const D={"));
  const iVideos = bloques.findIndex((b) => b.texto.includes("const FINAL_LESSON_VIDEOS="));
  const iProyectos = bloques.findIndex((b) => b.texto.includes("LGS written projects v1"));
  if (iD < 0 || iVideos < 0 || iProyectos < 0)
    throw new Error("No reconocí la estructura del libro de origen.");

  const nuevos = new Map(); // índice de bloque → texto nuevo

  // 1) Datos (D)
  {
    const { valor, ini, fin } = leerLiteral(bloques[iD].texto, "D");
    let D = renombrarPersonaje(valor);
    corregirPaginas(D);
    corregirEvaluaciones(D);
    D = renombrarPersonaje(D); // lo recién escrito también pasa por el glosario
    D.team = EQUIPO;
    D.tts = Object.fromEntries(Object.entries(NOMBRE_LETRA).map(([L, v]) => [L, v.tts]));
    for (const [u, lineas] of Object.entries(HISTORIAS)) {
      D.units[Number(u)].dialog = lineas;
      // La narración de arriba pasa a ser la suma de los diálogos (la usa el audio por frase).
      D.units[Number(u)].intro = lineas.map((l) => l.text).join(" ");
    }
    D.pages[0].team = true; // Welcome: el equipo se presenta al empezar
    D.pages[4].team = true; // Unidad 1, primera página: antes de cualquier pregunta con personajes
    D.audio = inventarioDeAudio(D).map((a) => ({ texto: a.texto, who: a.who, tipo: a.tipo }));

    let codigo = bloques[iD].texto.slice(fin);
    // El glosario también rige el texto visible que vive en el código del libro.
    codigo = codigo.replace(/\bRooky\b/g, "Rocky");
    nuevos.set(iD, bloques[iD].texto.slice(0, ini) + JSON.stringify(D) + codigo);
  }

  // 2) La canción "The Noun Song" sale de la página 15.
  {
    const t = bloques[iVideos].texto;
    const { valor, ini, fin } = leerLiteral(t, "FINAL_LESSON_VIDEOS");
    nuevos.set(iVideos, t.slice(0, ini) + JSON.stringify(quitarCancion(valor)) + t.slice(fin));
  }

  // 3) Proyectos: se puede continuar mientras el guía revisa.
  nuevos.set(iProyectos, parchearProyectos(bloques[iProyectos].texto));

  // 4) Se reconstruye el documento con los bloques nuevos y la capa al final.
  let salida = "";
  let cursor = 0;
  bloques.forEach((b, i) => {
    salida += html.slice(cursor, b.ini) + (nuevos.has(i) ? nuevos.get(i) : b.texto);
    cursor = b.fin;
  });
  salida += html.slice(cursor);

  const capa = [leerCapa("contenido.js"), leerCapa("juegos.js"), leerCapa("proyectos.js")].join(
    "\n",
  );
  const marca = "</script>";
  const finProyectos =
    salida.indexOf(marca, salida.indexOf("LGS written projects v1")) + marca.length;
  salida =
    salida.slice(0, finProyectos) +
    `\n<style>${CAPA_PROYECTOS_ESTILO}</style>\n<script>\n/* LGS correcciones Rookie · ${new Date().toISOString().slice(0, 10)} */\n${capa}\n</script>` +
    salida.slice(finProyectos);

  return salida;
}

// Solo corre cuando se llama como programa.
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const origen = process.argv[2] ?? ORIGEN_POR_DEFECTO;
  const destino = process.argv[3] ?? origen.replace(/\.html$/, "_CORREGIDO.html");
  if (path.resolve(origen) === path.resolve(destino))
    throw new Error("El destino no puede ser el origen.");
  const html = fs.readFileSync(origen, "utf8");
  const salida = construir(html);
  const sintaxis = validarSintaxis(salida);
  const malos = sintaxis.filter((s) => !s.ok);
  if (malos.length > 0) throw new Error("Sintaxis inválida: " + JSON.stringify(malos));
  fs.writeFileSync(destino, salida);
  // Inventario de audio (qué frase, quién la dice, qué archivo): ninguna está generada ni escuchada.
  const D = leerLiteral(salida, "D").valor;
  const sql = fs.readFileSync(
    path.join(RAIZ, "prisma/migrations/20261028100000_voces_libro/migration.sql"),
    "utf8",
  );
  const csv = inventarioCsv(inventarioDeAudio(D), intervencionesSembradas(sql));
  const rutaCsv = path.join(RAIZ, "docs/operacion/rookie-audio-inventario.csv");
  fs.writeFileSync(rutaCsv, csv);
  console.log(
    `Inventario de audio: ${rutaCsv} (${csv.split(String.fromCharCode(10)).length - 2} filas)`,
  );
  console.log(
    `Libro corregido: ${destino} (${(salida.length / 1e6).toFixed(1)} MB, ${sintaxis.length} scripts válidos)`,
  );
}

// Para las pruebas.
export { reemplazarUno };
