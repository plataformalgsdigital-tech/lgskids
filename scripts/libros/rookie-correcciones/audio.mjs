// Inventario de AUDIO del libro: qué frase se dice, quién la dice y con qué archivo se guarda.
//
// El archivo lo nombra la plataforma a partir del texto (`claveVoz`), así que el inventario
// usa la MISMA función: lo que aquí se lista es exactamente lo que "Voces del libro" va a
// generar. Nada de esto está generado ni escuchado todavía: el estado lo dice.
import { claveVoz, normalizarFrase } from "../../../src/modules/catalog/domain/voz-libro.ts";
import { NOMBRE_LETRA } from "./datos.mjs";

const PERSONAJE = { guide: "GUIA", simba: "SIMBA", rooky: "ROOKY", dodo: "DODO" };
export const personajeDe = (who) => PERSONAJE[who] ?? "GUIA";

/**
 * Todas las frases que el libro puede decir, sin repetir.
 * @returns {{texto:string, who:string, tipo:string, visible:string|null, origen:string[], nota:string}[]}
 */
export function inventarioDeAudio(D) {
  const porClave = new Map();
  const sumar = (texto, who, tipo, origen, visible = null, nota = "") => {
    if (typeof texto !== "string" || texto.trim() === "") return;
    const t = normalizarFrase(texto);
    const k = claveVoz(t);
    const previa = porClave.get(k);
    if (previa) {
      if (!previa.origen.includes(origen)) previa.origen.push(origen);
      return;
    }
    porClave.set(k, { texto: t, who, tipo, visible, origen: [origen], nota });
  };

  // Lo que dicen los personajes en cada página, y el modelo "Say it!".
  D.pages.forEach((p, i) => {
    const n = `p${i + 1}`;
    sumar(p.lead, p.who, "frase", n);
    if (!p.sayLetters) sumar(p.say, "guide", "modelo-say-it", n);
  });

  // Nombres de las letras: audios propios, aparte de las palabras.
  for (const [L, v] of Object.entries(NOMBRE_LETRA)) {
    sumar(
      v.tts,
      "guide",
      "nombre-de-letra",
      "p12",
      L,
      `Nombre de la letra ${L} ${v.ipa}. Se escribe «${v.tts}» solo para el motor de voz.`,
    );
  }

  // Tarjetas: el texto de audio (4.º elemento) o, si no hay, el visible.
  D.pages.forEach((p, i) => {
    const n = `p${i + 1}`;
    for (const c of p.cards) {
      if (p.sayLetters && c[3] && NOMBRE_LETRA[c[1]]) continue; // ya está como nombre de letra
      const dicho = c[3] || c[1];
      const esLetraYPalabra = i === 3; // "ay, apple": la letra y la palabra, una tarjeta
      const tipo = esLetraYPalabra ? "palabra" : /\s/.test(dicho) ? "frase" : "palabra";
      const nota =
        i === 12 && c[1] === "Walk"
          ? "Revisar el final de «walk»: antes sonaba con una vocal de más. Si falla, probar «I can walk.» con otro modelo."
          : "";
      sumar(dicho, "guide", tipo, n, c[1], nota);
    }
  });

  // Preguntas con audio.
  D.pages.forEach((p, i) => {
    const n = `p${i + 1}`;
    for (const q of p.qs) {
      if (!q.speak) continue;
      const dicho = q.kind === "letter-name" ? (D.tts[q.speak] ?? q.speak) : q.speak;
      sumar(
        dicho,
        "guide",
        q.kind === "letter-name" ? "nombre-de-letra" : "palabra",
        n,
        q.kind === "initial" ? q.reveal : null,
      );
    }
  });

  // El equipo se presenta.
  for (const m of D.team) sumar(m.tts, m.who, "presentacion", "equipo", m.nombre);

  // Story Time y canto.
  D.units.forEach((u, n) => {
    for (const l of u.dialog ?? []) sumar(l.text, l.who, "dialogo", `unidad${n}`);
  });
  D.pages.forEach((p, i) => {
    for (const l of p.chant?.lines ?? []) sumar(l.text, l.who, "canto", `p${i + 1}`);
    for (const w of p.weatherwear ?? []) {
      sumar(w.frase, "guide", "frase", `p${i + 1}`, w.frase);
      for (const it of [...(w.items ?? []), ...(w.palabras ?? [])])
        sumar(it[3], "guide", "frase", `p${i + 1}`, it[1]);
    }
  });

  return [...porClave.values()];
}

/** Las intervenciones sembradas en la base (instrucciones y ánimo), leídas de su migración. */
export function intervencionesSembradas(sql) {
  const filas = [];
  const re =
    /\(gen_random_uuid\(\), 'JUNIOR', 'ROOKIE',\s*(\d+), '(\w+)',\s*'((?:[^']|'')*)',\s*\d+\)/g;
  let m;
  while ((m = re.exec(sql)) !== null) {
    filas.push({
      pagina: Number(m[1]),
      personaje: m[2],
      texto: m[3].replace(/''/g, "'").replace(/\bRooky\b/g, "Rocky"),
    });
  }
  return filas;
}

const COLUMNAS = [
  "id",
  "origen",
  "tipo",
  "personaje",
  "texto_visible",
  "texto_de_audio",
  "archivo",
  "estado_generacion",
  "estado_revision",
  "nota",
];
const celda = (v) => `"${String(v ?? "").replace(/"/g, '""')}"`;

/** CSV del inventario (separador `;` y BOM, como los demás de la plataforma). */
export function inventarioCsv(items, intervenciones = []) {
  const filas = items.map((a, n) => [
    `A${String(n + 1).padStart(3, "0")}`,
    a.origen.join(" "),
    a.tipo,
    personajeDe(a.who),
    a.visible ?? "",
    a.texto,
    `audios/${claveVoz(a.texto)}.mp3`,
    "PENDIENTE: generar en Voces del libro",
    "PENDIENTE: escuchar y revisar",
    a.nota,
  ]);
  intervenciones.forEach((it, n) => {
    filas.push([
      `I${String(n + 1).padStart(3, "0")}`,
      `p${it.pagina}`,
      "instruccion",
      it.personaje,
      "",
      it.texto,
      `audios/${claveVoz(normalizarFrase(it.texto))}.mp3`,
      it.cambio
        ? "PENDIENTE: regenerar (cambió «Rooky» por «Rocky»)"
        : "PENDIENTE: generar en Voces del libro",
      "PENDIENTE: escuchar y revisar",
      "Intervención de la base de datos: se edita en Voces del libro",
    ]);
  });
  const bom = String.fromCharCode(0xfeff);
  return bom + [COLUMNAS.join(";"), ...filas.map((f) => f.map(celda).join(";"))].join("\n") + "\n";
}
