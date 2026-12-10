// Verificación local del libro YOUNGSTER Rookie (el libro está fuera de git: CI no lo ve).
//   node scripts/libros/youngster-rookie/verificar.mjs [libro_REVISION.html]
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";
import { leerLiteral, validarSintaxis } from "../rookie-correcciones/html.mjs";
import { ORIGEN, inventarioDeAudio } from "./construir.mjs";
import { cardinal, ordinal, sufijoOrdinal } from "./contenido.mjs";
import {
  claveVoz,
  frasesDelLibro,
  normalizarFrase,
} from "../../../src/modules/catalog/domain/voz-libro.ts";

const aqui = path.dirname(fileURLToPath(import.meta.url));
const ruta = process.argv[2] ?? ORIGEN.replace("_Autorizacion.html", "_REVISION.html");
const html = fs.readFileSync(ruta, "utf8");
const D = leerLiteral(html, "D").valor;
const O = leerLiteral(fs.readFileSync(ORIGEN, "utf8"), "D").valor;
const N = vm.runInNewContext(
  fs.readFileSync(path.join(aqui, "capa/nucleo.js"), "utf8") + ";LGSNucleo",
);
const plano = (x) => JSON.parse(JSON.stringify(x)); // los objetos de la vm son de otro "realm"

let pasaron = 0;
const fallos = [];
function prueba(nombre, fn) {
  try {
    fn();
    pasaron++;
  } catch (e) {
    fallos.push(`${nombre}: ${e.message.split("\n").slice(0, 4).join(" ")}`);
  }
}
const bloques = D.classes.flatMap((c) => c.blocks);
const items = bloques.flatMap((b) => (b.items ?? []).filter((i) => i.id));

prueba("sintaxis de los scripts", () =>
  assert.deepEqual(
    validarSintaxis(html).filter((s) => !s.ok),
    [],
  ),
);
prueba("18 clases y correspondencia con el catálogo", () => {
  assert.equal(D.classes.length, 18);
  const json = JSON.parse(fs.readFileSync(path.join(aqui, "correspondencia.json"), "utf8")).items;
  for (const [i, c] of D.classes.entries()) {
    assert.equal(c.n, i + 1);
    assert.equal(D.mapping[c.id].catalog_id, json[i].catalog_id);
    assert.equal(D.mapping[c.id].orden, i + 1);
    assert.equal(D.mapping[c.id].leccion, `Leccion ${i}`);
    const micro = c.blocks
      .filter((b) => b.t === "micro")
      .map((b) => b.ref)
      .sort();
    assert.deepEqual(
      micro,
      [...json[i].existing_html_lesson_ids_reference].sort(),
      `micro de ${c.id}`,
    );
  }
  assert.equal(new Set(Object.values(D.mapping).map((m) => m.catalog_id)).size, 18);
});
prueba("las 30 microlecciones, los exámenes y los listening quedan intactos", () => {
  assert.deepEqual(D.micro, O.lessons);
  assert.deepEqual(D.exams, O.exams);
  assert.deepEqual(D.listening, O.listening);
  assert.equal(
    new Set(D.classes.flatMap((c) => c.blocks.filter((b) => b.t === "micro").map((b) => b.ref)))
      .size,
    30,
  );
});
prueba("ids únicos de bloques e ítems", () => {
  const ids = [...bloques.filter((b) => b.id).map((b) => b.id), ...items.map((i) => i.id)];
  assert.equal(new Set(ids).size, ids.length);
});
prueba("respuestas en rango y sin opciones repetidas", () => {
  const preguntas = [
    ...items.filter((i) => i.opts),
    ...Object.values(D.evals).flatMap((e) => e.versiones.flat()),
  ];
  for (const q of preguntas) {
    assert.ok(Number.isInteger(q.answer) && q.answer >= 0 && q.answer < q.opts.length, q.prompt);
    assert.equal(new Set(q.opts).size, q.opts.length, q.prompt);
  }
});
prueba("las cantidades dibujadas coinciden con la respuesta", () => {
  const emoji = {
    ducks: "🦆",
    sheep: "🐑",
    pigs: "🐖",
    roosters: "🐓",
    apples: "🍎",
    bananas: "🍌",
    strawberries: "🍓",
    coconuts: "🥥",
  };
  let revisadas = 0;
  for (const bid of ["c03.count", "c04.count"])
    for (const q of bloques.find((b) => b.id === bid).items) {
      const clave = Object.keys(emoji).find((k) => q.prompt.includes(k));
      const hay = [...q.visual].filter((c) => c === emoji[clave]).length;
      assert.equal(q.opts[q.answer], cardinal(hay), `${q.prompt} muestra ${hay}`);
      revisadas++;
    }
  assert.equal(revisadas, 8);
});
prueba("letras revueltas: exactamente las de la solución", () => {
  const motor = fs.readFileSync(path.join(aqui, "capa/motor.js"), "utf8");
  const revolver = vm.runInNewContext(
    `(${/function revolver\(w\) \{[\s\S]*?\n\}/.exec(motor)[0]})`,
  );
  for (const i of bloques.filter((b) => b.t === "unscramble").flatMap((b) => b.items)) {
    const letras = revolver(i.word).split(" ");
    assert.equal([...letras].sort().join(""), [...i.word.toUpperCase()].sort().join(""));
    assert.notEqual(letras.join(""), i.word.toUpperCase());
  }
});
prueba("cardinales 1–100 y ordinales 1st–31st", () => {
  assert.equal(D.numbers.length, 100);
  assert.deepEqual(
    [cardinal(40), cardinal(14), cardinal(100)],
    ["forty", "fourteen", "one hundred"],
  );
  const esperado = {
    1: "first",
    2: "second",
    3: "third",
    5: "fifth",
    8: "eighth",
    9: "ninth",
    12: "twelfth",
    20: "twentieth",
    21: "twenty-first",
    25: "twenty-fifth",
    30: "thirtieth",
    31: "thirty-first",
  };
  for (const [n, p] of Object.entries(esperado)) assert.equal(ordinal(Number(n)), p);
  assert.deepEqual([1, 2, 3, 11, 12, 13, 21, 31].map(sufijoOrdinal), [
    "1st",
    "2nd",
    "3rd",
    "11th",
    "12th",
    "13th",
    "21st",
    "31st",
  ]);
  assert.equal(bloques.find((b) => b.id === "c13.ordinals").items.length, 31);
  assert.equal(bloques.find((b) => b.id === "c08.letters").items.length, 26);
  assert.equal(bloques.find((b) => b.id === "c14.months").items.length, 12);
});
prueba("listas completas pedidas por los docentes", () => {
  assert.equal(bloques.find((b) => b.id === "c03.words").items.length, 12);
  assert.equal(bloques.find((b) => b.id === "c04.words").items.length, 7);
  assert.equal(bloques.find((b) => b.id === "c06.words").items.length, 16);
  assert.equal(bloques.find((b) => b.id === "c07.colors").items.length, 11);
  assert.equal(bloques.find((b) => b.id === "c07.animals").items.length, 24);
  assert.equal(bloques.find((b) => b.id === "c16.words").items.length, 15);
  assert.doesNotMatch(JSON.stringify(D.classes), /Cocodril|Esquirrel|It’s rainbow\b(?!”)/);
});
prueba("cada escenario de ropa tiene solución", () => {
  const b = bloques.find((x) => x.t === "vestir");
  for (const e of b.escenarios) {
    const solucion = e.requeridos.map((g) => g[0]);
    assert.ok(solucion.every((p) => b.prendas.includes(p)));
    assert.ok(N.vestidoValido(e, solucion), e.id);
    assert.ok(!N.vestidoValido(e, [...solucion, e.evitar[0]]), e.id);
  }
});
prueba("evaluaciones propuestas: tres versiones equivalentes", () => {
  for (const e of Object.values(D.evals)) {
    assert.equal(e.estado, "propuesta");
    assert.equal(e.versiones.length, 3);
    const objetivos = e.versiones.map((v) => v.map((q) => q.objetivo).join("|"));
    assert.equal(new Set(objetivos).size, 1);
  }
});
prueba("Voces del libro recoge todo lo que el libro dice", () => {
  const recogidas = new Set(frasesDelLibro(html).map((f) => claveVoz(f.texto)));
  const faltan = inventarioDeAudio(D).filter(
    (a) => !recogidas.has(claveVoz(normalizarFrase(a.texto))),
  );
  assert.deepEqual(
    faltan.map((a) => a.texto),
    [],
  );
});

// ── Reglas ────────────────────────────────────────────────────────────────
const ahora = (i) => `2026-12-10T10:00:0${i}.000Z`;
prueba("el cuarto intento se rechaza; con permiso explícito entra", () => {
  const s = N.vacio("1");
  for (let i = 1; i <= 3; i++)
    assert.ok(N.registrarIntento(s, "1", { version: "A", score: 50, passed: false }, {}, ahora(i)));
  assert.equal(
    N.registrarIntento(s, "1", { version: "A", score: 100, passed: true }, {}, ahora(4)),
    null,
  );
  assert.equal(N.intentos(s, "1").length, 3);
  assert.ok(
    N.registrarIntento(s, "1", { version: "A", score: 100, passed: true }, { 1: 4 }, ahora(5)),
  );
  assert.ok(N.puedeIntentar(s, "2", {}), "los intentos no se suman entre evaluaciones");
});
prueba("unir historiales no duplica ni pierde intentos", () => {
  const a = { 1: [{ attempt_id: "x" }] },
    b = { 1: [{ attempt_id: "x" }, { attempt_id: "y" }], pop: [{ attempt_id: "p" }] };
  const r = plano(N.unirIntentos(a, b));
  assert.deepEqual(
    r["1"].map((i) => i.attempt_id),
    ["x", "y"],
  );
  assert.equal(r.pop.length, 1);
});
const viejo = {
  version: 1,
  course: "YOUNGSTER_ROOKIE",
  name: "Ana",
  lessons: {
    0: { quiz: { 0: true, 1: true, 2: true }, gaps: { 0: true, 1: true }, order: true },
    10: { quiz: { 0: true }, gaps: {}, order: false },
  },
  notes: { lesson1: "mi nota", "listen0-1": "green" },
  games: { 1: true },
  awards: {},
  attempts: { 1: [{ version: "A", score: 90, date: "2026-11-01" }] },
};
const idsViejos = O.lessons.map((l) => l.id);
prueba("migración por id: cada respuesta vuelve a SU lección", () => {
  const s = plano(N.migrarV1(viejo, idsViejos, "123"));
  assert.deepEqual(Object.keys(s.micro).sort(), ["0.1", idsViejos[10]].sort());
  assert.equal(s.notes["micro:0.2"], "mi nota");
  assert.equal(s.listen["0-1"], "green");
  assert.equal(s.evals["1"][0].score_percent, 90);
  assert.equal(s.owner, "123");
  assert.equal(N.migrarV1({ version: 9 }, idsViejos, ""), null);
});
prueba("lo nuevo NO queda completado por el avance anterior", () => {
  const s = N.migrarV1(viejo, idsViejos, "");
  const micros = Object.fromEntries(D.micro.map((l) => [l.id, l]));
  assert.equal(N.microHecha(micros["0.1"], s), true);
  const c1 = N.avanceClase(D.classes[0], s, micros);
  assert.ok(c1.hechos >= 1 && !c1.completa);
  assert.equal(N.avanceClase(D.classes[1], s, micros).hechos, 0);
});

const ctx = (cambios = {}) => ({
  autorizacion: null,
  estado: {
    ...N.vacio("1"),
    games: { 1: true },
    evals: { 1: [{ attempt_id: "a", score_percent: 90 }] },
    awards: {},
  },
  conIdentidad: true,
  umbral: 80,
  practicaHecha: () => true,
  proyectos: { submissions: [] },
  revisiones: { reviews: [], grants: [] },
  ...cambios,
});
const entrega = (extra = {}) => ({
  submissions: [{ submission_id: "s1", unit: 1, attempt: 1, text: "hola", ...extra }],
});
prueba("proyecto guardado solo en el navegador NO cuenta como enviado", () => {
  const c = ctx({ proyectos: entrega() });
  assert.equal(N.estadoProyecto(c.proyectos, c.revisiones, 1), "enviando");
  assert.equal(N.permitido(2, c), false);
  assert.equal(N.puedeEntregar(c.proyectos, c.revisiones, 1), false, "sin duplicar envíos");
});
prueba("proyecto confirmado y sin revisar: abre la unidad 2 pero no el premio", () => {
  const c = ctx({ proyectos: entrega({ received_at: "2026-12-10" }) });
  assert.equal(N.permitido(2, c), true);
  assert.equal(N.puedeReclamar(1, c), false);
});
prueba("aprobado: premio; pedir cambios no cierra lo ya avanzado", () => {
  const p = entrega({ received_at: "x" });
  const rev = (decision, scores) => ({
    reviews: [{ submission_id: "s1", decision, scores }],
    grants: [],
  });
  assert.equal(
    N.puedeReclamar(1, ctx({ proyectos: p, revisiones: rev("approved", [2, 2, 1, 1]) })),
    true,
  );
  assert.equal(
    N.puedeReclamar(1, ctx({ proyectos: p, revisiones: rev("approved", [2, 2, 2, 0]) })),
    false,
  );
  assert.equal(
    N.permitido(2, ctx({ proyectos: p, revisiones: rev("changes_requested", [1, 1, 1, 1]) })),
    true,
  );
});
prueba("tres entregas; la cuarta solo con autorización", () => {
  const p = {
    submissions: [1, 2, 3].map((n) => ({
      submission_id: "s" + n,
      unit: 1,
      attempt: n,
      received_at: "x",
    })),
  };
  const reviews = [1, 2, 3].map((n) => ({
    submission_id: "s" + n,
    decision: "changes_requested",
    scores: [1, 1, 0, 0],
  }));
  assert.equal(N.puedeEntregar(p, { reviews, grants: [] }, 1), false);
  assert.equal(N.puedeEntregar(p, { reviews, grants: [{ unit: 1, max_submissions: 4 }] }, 1), true);
});
prueba("la autorización del guía manda (permiso denegado)", () => {
  const c = ctx({ autorizacion: [], proyectos: entrega({ received_at: "x" }) });
  assert.equal(N.permitido(0, c), true);
  assert.equal(N.permitido(1, c), false);
  assert.equal(N.permitido(2, c), false);
});
prueba("claves separadas para la plataforma y el archivo suelto", () => {
  assert.equal(N.claves(true).estado, "lgs-rookie-v1");
  assert.equal(N.claves(false).estado, "lgs-youngster-rookie-v1");
});

console.log(`${pasaron} comprobaciones correctas, ${fallos.length} con fallo`);
for (const f of fallos) console.log(" ✗ " + f);
process.exit(fallos.length ? 1 : 0);
