// Genera banderas.json desde flag-icons (licencia MIT): https://github.com/lipis/flag-icons
// → flags/4x3/<código>.svg. Uso: node generar-banderas.mjs <carpeta con los SVG>
// Se pasan a PNG pequeño porque algunos SVG (España, Bolivia) pesan cerca de 100 KB.
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import sharp from "sharp";
import { PAISES } from "./contenido.mjs";

const CODIGO = {
  Chile: "cl",
  Colombia: "co",
  Ecuador: "ec",
  Peru: "pe",
  Brazil: "br",
  Spain: "es",
  Italy: "it",
  Paraguay: "py",
  Argentina: "ar",
  Cuba: "cu",
  "United States": "us",
  France: "fr",
  Canada: "ca",
  Germany: "de",
  Bolivia: "bo",
  Uruguay: "uy",
};
const carpeta = process.argv[2];
if (!carpeta) throw new Error("Falta la carpeta con los SVG de flag-icons.");

const salida = {};
for (const [pais] of PAISES) {
  if (!CODIGO[pais]) throw new Error("Falta el código de " + pais);
  const png = await sharp(path.join(carpeta, `${CODIGO[pais]}.svg`), { density: 150 })
    .resize(160, 120)
    .png({ palette: true, quality: 90 })
    .toBuffer();
  salida[pais] = "data:image/png;base64," + png.toString("base64");
}
const destino = path.join(path.dirname(fileURLToPath(import.meta.url)), "banderas.json");
fs.writeFileSync(destino, JSON.stringify(salida, null, 2) + "\n");
console.log(`${PAISES.length} banderas, ${Math.round(fs.statSync(destino).size / 1024)} KB`);
