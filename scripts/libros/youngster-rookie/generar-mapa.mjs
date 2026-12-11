// Genera mapa.json (contornos de países) desde Natural Earth, 1:50m, dominio público:
// https://github.com/nvkelso/natural-earth-vector → geojson/ne_50m_admin_0_countries.geojson
// Uso: node generar-mapa.mjs <ruta del geojson>
// Cada entrada es [país del ejercicio o "", path SVG] en coordenadas x = longitud, y = -latitud.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { PAISES } from "./contenido.mjs";

const origen = process.argv[2];
if (!origen) throw new Error("Falta la ruta del geojson de Natural Earth.");
const ALIAS = { "United States of America": "United States" };
const delEjercicio = new Set(PAISES.map(([n]) => n));

// Douglas-Peucker.
function simplificar(puntos, tol) {
  if (puntos.length < 3) return puntos;
  const [ax, ay] = puntos[0];
  const [bx, by] = puntos[puntos.length - 1];
  const dx = bx - ax,
    dy = by - ay,
    largo = dx * dx + dy * dy;
  let max = 0,
    corte = 0;
  for (let i = 1; i < puntos.length - 1; i++) {
    const [px, py] = puntos[i];
    const t = largo ? Math.max(0, Math.min(1, ((px - ax) * dx + (py - ay) * dy) / largo)) : 0;
    const d = Math.hypot(px - ax - t * dx, py - ay - t * dy);
    if (d > max) [max, corte] = [d, i];
  }
  if (max <= tol) return [puntos[0], puntos[puntos.length - 1]];
  return [
    ...simplificar(puntos.slice(0, corte + 1), tol).slice(0, -1),
    ...simplificar(puntos.slice(corte), tol),
  ];
}

const area = (a) =>
  Math.abs(
    a.reduce((s, [x, y], i) => s + x * a[(i + 1) % a.length][1] - a[(i + 1) % a.length][0] * y, 0),
  ) / 2;

// Las vistas con acercamiento (América y Europa) llevan más detalle que el resto del mundo.
const cercano = ([x, y]) => (x > -135 && x < -30) || (x > -15 && x < 30 && y > 33 && y < 62);

const n = (v) => String(Math.round(v * 10) / 10);

function trazo(anillo) {
  const tol = cercano(anillo[0]) ? 0.12 : 0.35;
  // Un anillo cerrado se parte en dos para que Douglas-Peucker tenga una base.
  const mitad = Math.floor(anillo.length / 2);
  const s = [
    ...simplificar(anillo.slice(0, mitad + 1), tol).slice(0, -1),
    ...simplificar(anillo.slice(mitad), tol),
  ];
  const puntos = [...new Set(s.map(([x, y]) => `${n(x)} ${n(-y)}`))];
  return puntos.length < 3 ? "" : `M${puntos.join("L")}Z`;
}

const salida = [];
const vistos = new Set();
for (const f of JSON.parse(fs.readFileSync(origen, "utf8")).features) {
  const admin = f.properties.ADMIN;
  if (admin === "Antarctica") continue;
  const nombre = ALIAS[admin] ?? admin;
  const propio = delEjercicio.has(nombre);
  const g = f.geometry;
  const anillos = (g.type === "Polygon" ? [g.coordinates] : g.coordinates).map((p) => p[0]);
  const mayor = Math.max(...anillos.map(area));
  const grupos = { [propio ? nombre : ""]: "" };
  for (const a of anillos) {
    if (area(a) < 0.3 && area(a) !== mayor) continue;
    // La Guayana Francesa viene dentro de France: se dibuja, pero sin marcarla.
    const clave = !propio || (nombre === "France" && a[0][0] < -30) ? "" : nombre;
    grupos[clave] = (grupos[clave] ?? "") + trazo(a);
  }
  for (const [clave, d] of Object.entries(grupos)) if (d) salida.push([clave, d]);
  if (propio) vistos.add(nombre);
}

const faltan = [...delEjercicio].filter((p) => !vistos.has(p));
if (faltan.length) throw new Error("Países sin contorno: " + faltan.join(", "));
const destino = path.join(path.dirname(fileURLToPath(import.meta.url)), "mapa.json");
fs.writeFileSync(destino, JSON.stringify(salida));
console.log(`${salida.length} trazos, ${Math.round(fs.statSync(destino).size / 1024)} KB`);
