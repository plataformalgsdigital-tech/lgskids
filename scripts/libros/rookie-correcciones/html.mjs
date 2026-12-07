// Utilidades para leer y reescribir el HTML del libro SIN transformarlo: se localizan
// los bloques <script>, el literal `const D=` (JSON puro) y se sustituyen por texto.
import { Script } from "node:vm";

/** Bloques <script> del documento: posición del contenido y su texto. */
export function bloquesScript(html) {
  const bloques = [];
  const re = /<script[^>]*>/g;
  let m;
  while ((m = re.exec(html)) !== null) {
    const ini = m.index + m[0].length;
    const fin = html.indexOf("</script>", ini);
    if (fin < 0) throw new Error("Hay un <script> sin cerrar.");
    bloques.push({ ini, fin, texto: html.slice(ini, fin) });
    re.lastIndex = fin;
  }
  return bloques;
}

/** Límites del literal JSON que empieza en `desde` (una llave), respetando las cadenas. */
export function finDeLiteral(texto, desde) {
  let profundidad = 0;
  let enCadena = false;
  let escape = false;
  for (let k = desde; k < texto.length; k++) {
    const c = texto[k];
    if (enCadena) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') enCadena = false;
      continue;
    }
    if (c === '"') enCadena = true;
    else if (c === "{" || c === "[") profundidad++;
    else if (c === "}" || c === "]") {
      profundidad--;
      if (profundidad === 0) return k + 1;
    }
  }
  throw new Error("Literal sin cerrar.");
}

/** Lee `const NOMBRE=<json>` dentro de un texto: devuelve el objeto y sus posiciones. */
export function leerLiteral(texto, nombre) {
  const marca = `const ${nombre}=`;
  const i = texto.indexOf(marca);
  if (i < 0) throw new Error(`No encontré «${marca}».`);
  const ini = i + marca.length;
  const fin = finDeLiteral(texto, ini);
  return { valor: JSON.parse(texto.slice(ini, fin)), ini, fin };
}

/** Sustituye exactamente UNA vez; si el ancla no está (o está dos veces), falla a propósito. */
export function reemplazarUno(texto, ancla, nuevo, etiqueta = ancla.slice(0, 60)) {
  const primera = texto.indexOf(ancla);
  if (primera < 0) throw new Error(`Parche sin ancla: «${etiqueta}»`);
  if (texto.indexOf(ancla, primera + 1) >= 0) throw new Error(`Ancla repetida: «${etiqueta}»`);
  return texto.slice(0, primera) + nuevo + texto.slice(primera + ancla.length);
}

/** Comprueba que cada <script> es JavaScript válido (no ejecuta nada). */
export function validarSintaxis(html) {
  return bloquesScript(html).map((b, i) => {
    try {
      new Script(b.texto, { filename: `script${i}` });
      return { i, ok: true };
    } catch (e) {
      return { i, ok: false, error: String(e.message) };
    }
  });
}
