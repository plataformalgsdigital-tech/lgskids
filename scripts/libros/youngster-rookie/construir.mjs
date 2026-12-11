// Genera la versión de REVISIÓN del libro YOUNGSTER Rookie a partir del HTML que obedece al guía.
//
//   node scripts/libros/youngster-rookie/construir.mjs [origen.html] [destino.html]
//
// No edita el original. Conserva del origen: estilos, encabezado, imágenes (`A`), las 30
// microlecciones, los listening, las misiones, las 120 preguntas de los checkpoints, los juegos y
// las tarjetas del pasaporte. Las pantallas y reglas nuevas están en `capa/`.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { leerLiteral, validarSintaxis } from "../rookie-correcciones/html.mjs";
import { NOMBRE_LETRA } from "../rookie-correcciones/datos.mjs";
import { EVALUACIONES, PAISES, cardinal, clases } from "./contenido.mjs";
import { ESTILO } from "./estilo.mjs";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(aqui, "../../..");
export const ORIGEN = path.join(
  RAIZ,
  "Libros/Youngster/Rockie/Interactivo/LGS_YOUNGSTER_Rookie_Interactivo_Autorizacion.html",
);
const SALUDO = "Hello, explorers! Welcome to the Rookie adventure.";
const RUBRICA = [
  "Cumple la consigna",
  "Vocabulario y gramática de la unidad",
  "Organización y claridad",
  "Ortografía y puntuación",
];

/** La línea del script original que empieza así. Si no está (o hay otra cantidad), falla. */
function linea(lineas, inicio, cual = 0, total = 1) {
  const halladas = lineas.filter((l) => l.startsWith(inicio));
  if (halladas.length !== total)
    throw new Error(`Esperaba ${total} líneas «${inicio}» y hay ${halladas.length}.`);
  return halladas[cual];
}

function juegos(lineas) {
  const fuente = linea(lineas, "const GAMEPAIRS=")
    .slice("const GAMEPAIRS=".length)
    .replace(/;$/, "");
  const pares = Function(`"use strict";return (${fuente});`)();
  const consigna = {
    1: "Une país y nacionalidad.",
    2: "Une adjetivos opuestos.",
    3: "Une ordinal y palabra.",
    4: "Une cada situación con el accesorio más adecuado.",
  };
  return Object.fromEntries(
    Object.entries(pares).map(([u, p]) => [
      u,
      {
        prompt: `${consigna[u]} Elige una tarjeta a la izquierda y su pareja a la derecha.`,
        pairs: p,
      },
    ]),
  );
}

/** Las frases que el libro puede decir, con quién las dice. De aquí sale "Voces del libro". */
export function inventarioDeAudio(D) {
  const lista = new Map();
  const add = (texto, who = "guide", tipo = "teaching", donde = "") => {
    const t = String(texto ?? "")
      .replace(/\s*\/\s*/g, ", ") // igual que `decir`: la barra se lee como pausa
      .replace(/\s+/g, " ")
      .trim();
    if (t && !lista.has(t)) lista.set(t, { texto: t, who, tipo, donde });
  };
  const quien = (nombre) =>
    ({ emma: "guide", rocky: "rooky" })[nombre.toLowerCase()] ?? nombre.toLowerCase();
  // La evaluación va primero: si un texto se repite, queda marcado como evaluación (audio neutro).
  for (const [clave, e] of Object.entries(D.evals))
    e.versiones.forEach((v, i) =>
      v.forEach((p) => p.audio && add(p.audio, "guide", "assessment", `${clave} ${"ABC"[i]}`)),
    );
  for (const l of D.micro) {
    for (const v of l.vocab) add(v[0], "guide", "teaching", l.id);
    for (const d of l.dialog)
      add(d.split(": ").slice(1).join(": "), quien(d.split(": ")[0]), "teaching", l.id);
    add(l.reading, "guide", "teaching", l.id);
  }
  D.listening.forEach((x, u) => add(x.text, "guide", "practice", `listening ${u}`));
  for (const c of D.classes)
    for (const b of c.blocks) {
      if (b.t === "cards")
        b.items.forEach((x) => {
          add(x.en, "guide", "teaching", c.id);
          add(x.frase, "guide", "teaching", c.id);
        });
      if (b.t === "choose") b.items.forEach((x) => add(x.audio, "guide", "practice", c.id));
      if (b.t === "letras")
        b.items.forEach((x) => {
          add(D.tts[x.letra], "guide", "teaching", c.id);
          add(x.ejemplo.replace(/ \(.*\)/, ""), "guide", "teaching", c.id);
        });
      if (b.t === "ordinales") b.items.forEach((x) => add(x.palabra, "guide", "teaching", c.id));
      if (b.t === "mapa") b.preguntas.forEach((x) => add(x, "guide", "practice", c.id));
      if (b.t === "mapaclima")
        b.zonas.forEach(([, , w]) => add(`It's ${w}.`, "guide", "teaching", c.id));
      if (b.t === "numeros") D.numbers.forEach((w) => add(w, "guide", "teaching", c.id));
    }
  add(SALUDO, "guide", "teaching", "ajustes");
  return [...lista.values()];
}

export function datos(original, lineas) {
  const correspondencia = JSON.parse(
    fs.readFileSync(path.join(aqui, "correspondencia.json"), "utf8"),
  );
  const units = original.units.map((u) => ({ ...u }));
  units[0].goal =
    "Presentarte, entender comandos de clase, nombrar animales de granja y frutas, y usar colores, números y letras.";
  const D = {
    edition: "youngster-rookie-revision-2026-12",
    units,
    micro: original.lessons,
    classes: clases(),
    listening: original.listening,
    missions: original.missions,
    exams: original.exams,
    evals: EVALUACIONES,
    games: juegos(lineas),
    threshold: original.threshold,
    numbers: Array.from({ length: 100 }, (_, i) => cardinal(i + 1)),
    tts: Object.fromEntries(Object.entries(NOMBRE_LETRA).map(([L, v]) => [L, v.tts])),
    countries: PAISES.map(([n, , lat, lon]) => [n, lat, lon]),
    flags: JSON.parse(fs.readFileSync(path.join(aqui, "banderas.json"), "utf8")),
    map: JSON.parse(fs.readFileSync(path.join(aqui, "mapa.json"), "utf8")),
    rubric: RUBRICA,
    // Correspondencia con el catálogo. La identidad persistente es (curso, nivel, unidad, lección):
    // el UUID del CSV es de la base de donde se exportó y no coincide en otras.
    mapping: Object.fromEntries(
      correspondencia.items.map((i) => [
        `yr-c${String(i.teaching_class_proposed).padStart(2, "0")}`,
        {
          catalog_id: i.catalog_id,
          unidad: i.catalog_unit_original,
          leccion: i.catalog_lesson_original,
          orden: i.catalog_order,
          micro: i.existing_html_lesson_ids_reference,
        },
      ]),
    ),
  };
  D.audio = inventarioDeAudio(D).map(({ texto, who, tipo }) => ({ texto, who, tipo }));
  return D;
}

const literal = (x) => JSON.stringify(x).replace(/<\//g, "<\\/");

export function construir(html) {
  const ini = html.indexOf("<script>") + "<script>".length;
  const fin = html.lastIndexOf("</script>");
  const script = html.slice(ini, fin);
  const lineas = script.split("\n").map((l) => l.trim());
  const original = leerLiteral(script, "D").valor;
  const A = leerLiteral(script, "A");
  const D = datos(original, lineas);

  const pasaporte = [
    "let passportContext=null,printMode='report';",
    linea(lineas, "function setPlatformContext("),
    linea(lineas, "function printOfficialPassport("),
    linea(lineas, "window.addEventListener('beforeprint'"),
    linea(lineas, "window.addEventListener('afterprint'"),
    linea(lineas, "window.LGSKidsPassport="),
    linea(lineas, "const REWARD_NAMES="),
    linea(lineas, "function rewardEarned("),
    linea(lineas, "function rewardTiles("),
    // Las dos se definen dos veces en el original: rige la SEGUNDA.
    linea(lineas, "function passportCard(", 1, 2),
    linea(lineas, "function officialPassport(", 1, 2),
  ].join("\n");

  const capa = (n) => fs.readFileSync(path.join(aqui, "capa", n), "utf8");
  const codigo = [
    `const D=${literal(D)};`,
    `const A=${script.slice(A.ini, A.fin)};`,
    capa("nucleo.js"),
    capa("motor.js"),
    pasaporte,
    "arrancar();",
  ].join("\n");

  const cabeza = html.slice(0, ini).replace("</style>", () => ESTILO + "</style>");
  return cabeza + "\n" + codigo + "\n" + html.slice(fin);
}

if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const origen = process.argv[2] ?? ORIGEN;
  const destino =
    process.argv[3] ?? origen.replace(/_Autorizacion\.html$|\.html$/, "_REVISION.html");
  if (path.resolve(origen) === path.resolve(destino))
    throw new Error("El destino no puede ser el origen.");
  const salida = construir(fs.readFileSync(origen, "utf8"));
  const malos = validarSintaxis(salida).filter((s) => !s.ok);
  if (malos.length) throw new Error("Sintaxis inválida: " + JSON.stringify(malos));
  fs.writeFileSync(destino, salida);

  // Inventario de audio para revisar y escuchar. Ninguna frase está generada ni escuchada.
  const D = leerLiteral(salida, "D").valor;
  const campo = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const filas = inventarioDeAudio(D).map((a) =>
    [a.donde, a.tipo, a.who, a.texto, "pendiente"].map(campo).join(";"),
  );
  const csv = path.join(RAIZ, "docs/operacion/youngster-rookie-audio.csv");
  fs.writeFileSync(
    csv,
    String.fromCharCode(0xfeff) + ["donde;modo;quien;texto;estado", ...filas].join("\r\n") + "\r\n",
  );
  const caracteres = D.audio.reduce((n, a) => n + a.texto.length, 0);
  console.log(`Libro: ${destino} (${(salida.length / 1e6).toFixed(1)} MB)`);
  console.log(`Audio: ${D.audio.length} frases, ${caracteres} caracteres → ${csv}`);
}
