// Verificación local del libro corregido (el libro real está fuera de git: CI no lo ve).
//   node --experimental-strip-types scripts/libros/rookie-correcciones/verificar.mjs <libro.html>
import fs from "node:fs";
import { leerLiteral } from "./html.mjs";
import { inventarioDeAudio } from "./audio.mjs";
import {
  claveVoz,
  frasesDelLibro,
  normalizarFrase,
} from "../../../src/modules/catalog/domain/voz-libro.ts";

const html = fs.readFileSync(process.argv[2], "utf8");
const D = leerLiteral(html, "D").valor;
const fallos = [];
const falla = (m) => fallos.push(m);

// 1) Todo lo que el libro dice lo recoge "Voces del libro" (mismo nombre de archivo).
const recogidas = new Set(frasesDelLibro(html).map((f) => claveVoz(f.texto)));
const inventario = inventarioDeAudio(D);
for (const a of inventario)
  if (!recogidas.has(claveVoz(normalizarFrase(a.texto))))
    falla(`Sin recoger por la plataforma: «${a.texto}»`);

// 2) Integridad de las evaluaciones.
for (const [u, versiones] of Object.entries(D.exams)) {
  versiones.forEach((ver, v) =>
    ver.forEach((q, j) => {
      const id = `U${u}${"ABC"[v]}${j + 1}`;
      if (!Number.isInteger(q.answer) || q.answer < 0 || q.answer >= q.opts.length)
        falla(`${id}: respuesta fuera de rango`);
      if (new Set(q.opts).size !== q.opts.length) falla(`${id}: opciones repetidas`);
      if (/\bRooky\b/.test(q.prompt + q.opts.join())) falla(`${id}: dice Rooky`);
    }),
  );
}
// 3) Nombres.
if (/\bRooky\b/.test(JSON.stringify({ ...D, assets: 0 }))) falla("Quedó «Rooky» en los datos");
console.log(`Frases de audio: ${inventario.length} · fallos: ${fallos.length}`);
for (const f of fallos) console.log(" ✗ " + f);
process.exit(fallos.length ? 1 : 0);
