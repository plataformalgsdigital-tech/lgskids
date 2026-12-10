/* eslint-disable */
/*
 * MOTOR · YOUNGSTER Rookie (pantallas). Datos en `D`, imágenes en `A`, reglas en `LGSNucleo`.
 * Todo se identifica por ids estables (clase "yr-c05", microlección "1.2", ítem "c05.sit.3").
 */
const N = LGSNucleo;
const MICRO = Object.fromEntries(D.micro.map((l) => [l.id, l]));
const CLASE = Object.fromEntries(D.classes.map((c) => [c.id, c]));
const app = document.getElementById("app");
let S,
  view = "home",
  examState = null,
  gameState = null,
  selectedMatch = null,
  audioCtx,
  turno = 0;
let storageOK = true;
const vol = {}; // estado volátil de las actividades (selecciones sin enviar)

function esc(x) {
  return String(x ?? "").replace(
    /[&<>"']/g,
    (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" })[c],
  );
}
function leer(clave) {
  try {
    return JSON.parse(localStorage.getItem(clave));
  } catch (e) {
    return null;
  }
}
function contexto() {
  const c = leer("lgs-student-context");
  return c && c.course === "YOUNGSTER" && c.level === "Rookie" && c.student && c.student.id
    ? c.student
    : null;
}
const ALUMNO = contexto();
const K = N.claves(!!ALUMNO);

function cargar() {
  const owner = ALUMNO ? ALUMNO.id : "";
  let s = N.leerEstado(leer(K.estado));
  if (s && s.owner && owner && s.owner !== owner) {
    try {
      localStorage.setItem(K.estado + ":" + s.owner, JSON.stringify(s));
    } catch (e) {}
    s = null;
  }
  if (!s)
    s =
      N.migrarV1(
        leer(N.CLAVE_VIEJA),
        D.micro.map((l) => l.id),
        owner,
      ) || N.vacio(owner);
  if (owner) s.owner = owner;
  const remoto = leer(K.evaluaciones);
  if (remoto && remoto.attempts) s.evals = N.unirIntentos(s.evals, remoto.attempts);
  return s;
}
function guardar() {
  try {
    localStorage.setItem(K.estado, JSON.stringify(S));
    const espejo = N.espejo(S),
      previo = leer(K.evaluaciones);
    if (previo && previo.grants) espejo.grants = previo.grants;
    localStorage.setItem(K.evaluaciones, JSON.stringify(espejo));
  } catch (e) {
    storageOK = false;
    warn();
  }
}
function permisosEval() {
  const r = leer(K.evaluaciones);
  return (r && r.grants) || {};
}
function proyectos() {
  const p = leer(K.proyectos);
  if (p && p.v === 1 && p.course === "YOUNGSTER" && ALUMNO && p.student_id === ALUMNO.id) return p;
  return {
    v: 1,
    course: "YOUNGSTER",
    level: "Rookie",
    student_id: ALUMNO ? ALUMNO.id : "",
    drafts: {},
    submissions: [],
  };
}
function revisiones() {
  const r = leer(K.revisiones);
  return r && r.v === 1 && ALUMNO && r.student_id === ALUMNO.id ? r : { reviews: [], grants: [] };
}
function auth() {
  try {
    const raw = localStorage.getItem("lgs-autorizaciones");
    if (raw === null) return null;
    const a = JSON.parse(raw);
    return a &&
      a.v === 1 &&
      Array.isArray(a.unidades) &&
      a.unidades.every((n) => Number.isInteger(n) && n >= 0 && n <= 4)
      ? a.unidades
      : null;
  } catch (e) {
    return null;
  }
}
const clasesDe = (u) => D.classes.filter((c) => c.unit === u);
const avance = (c) => N.avanceClase(c, S, MICRO);
const claseHecha = (c) =>
  c.evaluacion === "levelup" ? N.intentos(S, "levelup").length > 0 : avance(c).completa;
const practiceDone = (u) => clasesDe(u).every(claseHecha);
function ctx() {
  return {
    autorizacion: auth(),
    estado: S,
    conIdentidad: !!ALUMNO,
    proyectos: proyectos(),
    revisiones: revisiones(),
    umbral: D.threshold,
    practicaHecha: practiceDone,
  };
}
function allowed(u) {
  return N.permitido(u, ctx());
}
const unidadDe = (c) => (c.unit === null ? c.after : c.unit);
const claseAbierta = (c) => allowed(unidadDe(c));
const examPassed = (u) => N.aprobo(S, String(u), D.threshold);
const complete = (u) => !!S.awards[u];
function percent() {
  const lista = D.classes.filter((c) => c.blocks.length);
  return Math.round((100 * lista.filter(claseHecha).length) / lista.length);
}
const nombreUnidad = (u) => (u ? "Unit " + u : "Welcome");
const bloqueado = () =>
  auth() !== null
    ? "Tu guía abrirá este destino en clase."
    : "Completa lo que falta en la unidad anterior.";

// ── Mensajes y audio ──────────────────────────────────────────────────────
function warn() {
  const w = document.getElementById("storageWarning");
  w.textContent =
    "El navegador no permite guardar el avance. Descarga tus resultados antes de cerrar.";
  w.classList.remove("hidden");
}
function toast(t) {
  const el = document.getElementById("toast");
  el.textContent = t;
  el.classList.remove("hidden");
  clearTimeout(toast.timer);
  toast.timer = setTimeout(() => el.classList.add("hidden"), 4500);
}
function stopAudio() {
  turno++;
  if ("speechSynthesis" in window) speechSynthesis.cancel();
}
function voz() {
  if (!("speechSynthesis" in window)) return null;
  const v = speechSynthesis.getVoices();
  return (
    v.find((x) => /^Microsoft\s+Zira\b/i.test(x.name)) ||
    v.find((x) => /^en[-_]US/i.test(x.lang)) ||
    v.find((x) => /^en/i.test(x.lang)) ||
    null
  );
}
/** Dice una frase. En la plataforma el puente la cambia por su MP3 con la voz del personaje. */
function decir(texto, opciones) {
  const o = opciones || {};
  if (!o.encadenado) stopAudio();
  const mio = turno;
  const fallo = () => {
    if (mio !== turno) return;
    toast(
      "El audio no sonó. Vuelve a tocar “Escuchar”; no se cuenta como error ni gasta intentos.",
    );
    if (o.onfallo) o.onfallo();
  };
  if (!("speechSynthesis" in window)) return fallo();
  try {
    const u = new SpeechSynthesisUtterance(String(texto).replace(/\s*\/\s*/g, ", "));
    const v = voz();
    if (v) {
      u.voice = v;
      u.lang = v.lang;
    } else u.lang = "en-US";
    u.rate = o.lento ? 0.75 : Math.min(1.05, Math.max(0.8, Number(S.rate) || 0.95));
    u.onend = () => {
      if (mio === turno && o.onfin) o.onfin();
    };
    u.onerror = (ev) => {
      if (!ev || (ev.error !== "interrupted" && ev.error !== "canceled")) fallo();
    };
    speechSynthesis.speak(u);
  } catch (e) {
    fallo();
  }
}
/** Un diálogo, línea por línea; el nombre de quien habla no se lee. */
function dialogo(ref) {
  const lineas = MICRO[ref].dialog.map((t) => t.split(": ").slice(1).join(": "));
  stopAudio();
  const seguir = (i) => {
    if (i < lineas.length) decir(lineas[i], { encadenado: true, onfin: () => seguir(i + 1) });
  };
  seguir(0);
}
function sound(ok) {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    audioCtx.resume();
    const o = audioCtx.createOscillator(),
      g = audioCtx.createGain();
    o.connect(g);
    g.connect(audioCtx.destination);
    o.frequency.value = ok ? 660 : 280;
    g.gain.setValueAtTime(0.06, audioCtx.currentTime);
    g.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + 0.2);
    o.start();
    o.stop(audioCtx.currentTime + 0.2);
  } catch (e) {}
}
const js = (x) => esc(JSON.stringify(x));
const boton = (texto, opciones) =>
  `<button type="button" class="light" onclick="decir(${js(texto)}${opciones ? "," + js(opciones) : ""})">`;

// ── Navegación ────────────────────────────────────────────────────────────
function begin(v) {
  stopAudio();
  view = v;
  app.innerHTML = "";
  window.scrollTo(0, 0);
}
function title(k, t) {
  return `<div class="kicker">${esc(k)}</div><h2>${esc(t)}</h2>`;
}

function home() {
  begin("home");
  const repasos = D.classes.filter((c) => c.unit === null);
  app.innerHTML = `<section class="hero"><img src="${A.scene0}" alt="Emma recibe al equipo en el muelle de Welcome"><div class="copy"><div class="kicker">YOUNGSTER · ROOKIE · 10–14 AÑOS</div><h1>Your team.<br>Your adventure.</h1><p>Cinco destinos, 18 clases y un equipo. Tu próxima aventura comienza aquí.</p><div class="row"><button class="gold" onclick="unitIntro(0)">Comenzar en Welcome</button><button class="light" onclick="contents()">Ver índice</button></div></div></section><section class="panel"><div class="row between"><h3>Tu ruta Rookie</h3><span class="badge">${percent()}% de clases completadas</span></div><div class="progress" aria-label="Progreso ${percent()}%"><span style="width:${percent()}%"></span></div>${ALUMNO ? `<p>Explorador: <b>${esc(ALUMNO.name)}</b></p>` : `<p class="muted">Vista sin plataforma: el avance se guarda solo en este navegador y los proyectos no se pueden entregar.</p>`}</section><div class="section-head"><span class="kicker">El archipiélago Rookie</span><h2>Explora el mapa</h2></div><div class="map-stage"><img src="${A.map}" alt="Mapa de YOUNGSTER: cinco destinos y premio final">${[
    [0, 29, 81],
    [1, 31, 53],
    [2, 60, 61],
    [3, 35, 29],
    [4, 79, 36],
  ]
    .map(
      ([u, x, y]) =>
        `<button class="map-hotspot" style="left:${x}%;top:${y}%" ${allowed(u) ? "" : "disabled"} onclick="unitIntro(${u})" aria-label="${nombreUnidad(u)} · ${esc(D.units[u].es)}">${u}</button>`,
    )
    .join(
      "",
    )}<button class="map-hotspot" style="left:85%;top:75%" onclick="passport()" aria-label="Premios y pasaporte">★</button></div><div class="section-head"><span class="kicker">Welcome + cuatro unidades</span><h2>Elige tu estación</h2></div><div class="station-grid">${D.units
    .map(
      (u, i) =>
        `<article class="station-card"><img src="${A["scene" + i]}" alt="${esc(u.es)}"><div class="copy"><span class="badge">${nombreUnidad(i).toUpperCase()} · ${i && complete(i) ? "Completada" : allowed(i) ? "Disponible" : "Por desbloquear"}</span><h3>${esc(u.title)}</h3><b>${esc(u.es)}</b><p>${esc(u.goal)}</p><p class="muted">Clases ${clasesDe(
          i,
        )
          .map((c) => c.n)
          .join(
            ", ",
          )}</p><button ${allowed(i) ? "" : "disabled"} onclick="unitIntro(${i})">${allowed(i) ? "Explorar estación" : "Por desbloquear"}</button></div></article>`,
    )
    .join(
      "",
    )}</div><div class="section-head"><span class="kicker">Repasos y evaluaciones</span><h2>Para prepararte</h2></div><div class="grid">${repasos.map((c) => `<section class="panel"><span class="badge">CLASE ${c.n}</span><h3>${esc(c.title)}</h3><p>${esc(c.goal)}</p><button class="light" ${claseAbierta(c) ? "" : "disabled"} onclick="openClass('${c.id}')">Abrir</button></section>`).join("")}</div><div class="section-head"><span class="kicker">Colección del viaje</span><h2>Tus premios Rookie</h2></div>${rewardTiles()}<section class="destination"><div><h3>Próximo destino: Champion</h3><p>Consulta tus logros y tu pasaporte.</p></div><button class="gold" onclick="passport()">Ver mi colección y pasaporte →</button></section>`;
}

function listaClases(lista) {
  return `<div class="lesson-list">${lista.map((c) => `<button ${claseAbierta(c) ? "" : "disabled"} onclick="openClass('${c.id}')">Clase ${c.n} · ${esc(c.title)} ${claseHecha(c) ? "✓" : ""}</button>`).join("")}</div>`;
}
function unitIntro(u) {
  if (!allowed(u)) return toast(bloqueado());
  begin("unit");
  const x = D.units[u];
  app.innerHTML = `<div class="row between"><span class="kicker">${nombreUnidad(u).toUpperCase()} · ${esc(x.es)}</span><button class="light" onclick="home()">Volver al mapa</button></div><h1 style="font-size:36px">${esc(x.title)}</h1><figure class="unit-banner" style="margin:0 0 22px"><img src="${A["scene" + u]}" alt="${esc(x.es)}"></figure><div class="unit-brief"><section class="panel"><span class="kicker">La historia de tu estación</span><h2>${esc(x.es)}</h2><p>${esc(x.story)}</p><div class="notice">${esc(x.goal)}</div><div class="row" style="margin-top:14px"><button class="gold" onclick="openClass('${clasesDe(u)[0].id}')">Empezar la unidad</button><button class="light" onclick="listening(${u})">Listening lab (práctica)</button>${u ? `<button class="light" onclick="game(${u})">Juego</button><button class="light" onclick="examIntro('${u}')">Evaluación</button><button class="light" onclick="project(${u})">Proyecto</button>` : ""}<button class="light" onclick="closing(${u})">Misión y cierre</button></div></section><section class="panel"><h3>Tus clases</h3>${listaClases(clasesDe(u))}</section></div>`;
}
function contents() {
  begin("contents");
  const bloque = (t, lista) =>
    `<section class="panel"><h3>${esc(t)}</h3>${listaClases(lista)}</section>`;
  app.innerHTML =
    title("Field guide", "Índice de la expedición") +
    bloque("Welcome", clasesDe(0)) +
    bloque("Unit 1", clasesDe(1)) +
    bloque("Unit 2", clasesDe(2)) +
    bloque("Repaso 0–2 y Pop Quiz", [CLASE["yr-c12"]]) +
    bloque("Unit 3", clasesDe(3)) +
    bloque("Unit 4", clasesDe(4)) +
    bloque("Repaso general y Level Up", [CLASE["yr-c17"], CLASE["yr-c18"]]);
}

/** A dónde sigue una clase: la siguiente de su unidad, o el cierre. */
function destinoSiguiente(c) {
  if (c.id === "yr-c12") return { texto: "Continuar a Unit 3", ir: "unitIntro(3)" };
  if (c.id === "yr-c17") return { texto: "Ir al Level Up", ir: "openClass('yr-c18')" };
  if (c.id === "yr-c18") return { texto: "Ver mi colección", ir: "passport()" };
  const lista = clasesDe(c.unit),
    i = lista.indexOf(c);
  return i < lista.length - 1
    ? { texto: "Siguiente clase", ir: `openClass('${lista[i + 1].id}')` }
    : { texto: "Misión y cierre", ir: `closing(${c.unit})` };
}

function openClass(id) {
  const c = CLASE[id];
  if (!c || !claseAbierta(c)) return toast(bloqueado());
  begin("class");
  view = "class:" + id;
  const u = unidadDe(c),
    sig = destinoSiguiente(c),
    todas = D.classes.filter((x) => (c.unit === null ? x.unit === null : x.unit === c.unit));
  const previa = D.classes[D.classes.indexOf(c) - 1];
  app.innerHTML = `<div class="row between"><span class="badge">CLASE ${c.n} DE 18</span><span id="classBadge" class="badge"></span></div><h1 style="font-size:36px">${esc(c.title)}</h1><p>${esc(c.goal)}</p><div class="lesson-layout"><aside class="sidebar"><img class="station-side" src="${A["scene" + u]}" alt="${esc(D.units[u].es)}"><div class="kicker">${c.unit === null ? "REPASO" : nombreUnidad(u).toUpperCase()}</div>${todas.map((x) => `<button class="${x === c ? "active" : ""}" onclick="openClass('${x.id}')">Clase ${x.n} · ${esc(x.title)} ${claseHecha(x) ? "✓" : ""}</button>`).join("")}${c.unit === null ? "" : `<button onclick="closing(${u})">Misión y cierre</button>`}</aside><div>${c.blocks.map((b, i) => `<section class="panel" id="blq${i}">${bloqueHtml(b)}</section>`).join("")}${c.evaluacion ? `<section class="panel">${evalCaja(c.evaluacion)}</section>` : ""}<section class="panel"><div class="row between">${previa && claseAbierta(previa) ? `<button class="light" onclick="openClass('${previa.id}')">Clase anterior</button>` : `<button class="light" onclick="home()">Mapa</button>`}<button class="gold" onclick="${sig.ir}">${sig.texto} →</button></div></section></div></div>`;
  c.blocks.forEach((b) => despues(b));
  estadoClase();
}
function estadoClase() {
  if (!view.startsWith("class:")) return;
  const c = CLASE[view.slice(6)],
    el = document.getElementById("classBadge");
  if (!el || !c.blocks.length) return;
  const a = avance(c);
  el.textContent = a.completa ? "Completada ✓" : `${a.hechos} de ${a.total} actividades`;
  el.className = "badge " + (a.completa ? "done" : "");
}
function logrado(ids) {
  [].concat(ids).forEach((i) => (S.items[i] = true));
  guardar();
  estadoClase();
}

// ── Bloques de una clase ─────────────────────────────────────────────────
const BLOQUE = Object.fromEntries(
  D.classes.flatMap((c) => c.blocks.filter((b) => b.id).map((b) => [b.id, b])),
);
const feedback = (id, hecho, texto) =>
  `<div class="feedback ${hecho ? "success" : ""}" role="status" id="fb-${id}">${hecho ? esc(texto || "✓ Correcto.") : ""}</div>`;
function marcar(id, ok, texto) {
  const el = document.getElementById("fb-" + id);
  if (el) {
    el.textContent = ok ? texto || "✓ Correcto." : texto || "Aún no. Vuelve a intentarlo.";
    el.className = "feedback " + (ok ? "success" : "retry");
  }
  sound(ok);
}
const color = (v) =>
  /^#/.test(v)
    ? `<span class="muestra" style="background:${esc(v)}" aria-hidden="true"></span>`
    : `<span class="visual" aria-hidden="true">${esc(v)}</span>`;
const escuchaDoble = (t) =>
  `<span class="audio-par">${boton(t)}🔊</button>${boton(t, { lento: true })}🐢<span class="sr">lento</span></button></span>`;

function bloqueHtml(b) {
  if (b.t === "micro") return microHtml(b.ref);
  if (b.t === "info") return `<p class="notice">${esc(b.texto)}</p>`;
  const cab = `<h3>${esc(b.titulo)}</h3>${b.ayuda ? `<p class="muted">${esc(b.ayuda)}</p>` : ""}${b.visual ? `<p class="escena">${esc(b.visual)}</p>` : ""}`;
  if (b.t === "cards")
    return (
      cab +
      `<div class="tarjetas">${b.items.map((x) => `<div class="tarjeta">${x.visual ? color(x.visual) : ""}<b>${esc(x.en)}</b>${x.es ? `<small>${esc(x.es)}</small>` : ""}${escuchaDoble(x.en)}${x.frase ? `<p>${esc(x.frase)}</p>${boton(x.frase)}🔊 Frase</button>` : ""}</div>`).join("")}</div>`
    );
  if (b.t === "numeros")
    return (
      cab +
      `<p class="muted">Toca un número para oírlo.</p><div class="numeros">${D.numbers.map((w, i) => `<button type="button" class="light" onclick="decir(${js(w)});document.getElementById('num-${b.id}').textContent=${js(i + 1 + " · " + w)}">${i + 1}</button>`).join("")}</div><p id="num-${b.id}" class="bignum" role="status">1 · one</p>`
    );
  if (b.t === "letras")
    return (
      cab +
      `<div class="tarjetas letras">${b.items.map((x) => `<div class="tarjeta">${boton(D.tts[x.letra])}<b class="letra">${x.letra}</b></button>${boton(x.ejemplo.replace(/ \(.*\)/, ""))}🔊 ${esc(x.ejemplo)}</button></div>`).join("")}</div>`
    );
  if (b.t === "ordinales")
    return (
      cab +
      `<div class="vocab">${b.items.map((x) => `<button type="button" onclick="decir(${js(x.palabra)})"><b>${x.corto}</b><small>${x.palabra} · Escuchar</small></button>`).join("")}</div>`
    );
  if (b.t === "choose")
    return (
      cab +
      b.items
        .map(
          (q, j) =>
            `<div class="question"><p>${j + 1}. ${esc(q.prompt)}</p>${q.visual ? `<p class="escena" role="img" aria-label="${esc(q.descripcion || q.visual)}">${esc(q.visual)}</p>` : ""}${q.audio ? `<p>${boton(q.audio)}🔊 Escuchar</button></p>` : ""}<div class="options">${q.opts.map((o, k) => `<button type="button" class="option ${S.items[q.id] && k === q.answer ? "correct" : ""}" onclick="elegir('${b.id}',${j},${k},this)">${esc(o)}</button>`).join("")}</div>${feedback(q.id, S.items[q.id])}</div>`,
        )
        .join("")
    );
  if (b.t === "write")
    return (
      cab +
      b.items
        .map(
          (q) =>
            `<div class="question">${q.visual ? `<p class="escena" aria-hidden="true">${esc(q.visual)}</p>` : ""}<label for="in-${q.id}">${esc(q.prompt)}</label><div class="row"><input type="text" id="in-${q.id}" autocomplete="off" style="flex:1" value="${S.items[q.id] ? esc(q.answers[0]) : ""}"><button onclick="escribir('${b.id}','${q.id}')">Comprobar</button></div>${feedback(q.id, S.items[q.id])}</div>`,
        )
        .join("")
    );
  if (b.t === "unscramble")
    return (
      cab +
      b.items
        .map(
          (q) =>
            `<div class="question">${q.visual ? `<span class="visual" aria-hidden="true">${q.visual}</span>` : ""}<p class="revueltas">${esc(revolver(q.word))}</p><div class="row"><input type="text" id="in-${q.id}" aria-label="Palabra ordenada" autocomplete="off" style="flex:1" value="${S.items[q.id] ? esc(q.word) : ""}"><button onclick="desordenada('${b.id}','${q.id}')">Comprobar</button></div>${feedback(q.id, S.items[q.id])}</div>`,
        )
        .join("")
    );
  if (b.t === "order")
    return (
      cab +
      b.items
        .map(
          (q) =>
            `<div class="question"><div id="bank-${q.id}" class="wordbank"></div><div id="sent-${q.id}" class="wordbank slot" style="margin-top:8px" aria-label="Tu oración"></div><p><button onclick="revisarOrden('${b.id}','${q.id}')">Comprobar</button></p>${feedback(q.id, S.items[q.id])}</div>`,
        )
        .join("")
    );
  if (b.t === "match")
    return (
      cab +
      `<p class="muted">Toca una tarjeta de la izquierda y luego su pareja.</p><div class="match"><div>${b.pairs.map(([a], j) => `<button id="l-${b.id}-${j}" onclick="tomar('${b.id}',${j})">${esc(a)}</button>`).join("")}</div><div>${b.pairs
        .map((_, j) => b.pairs.length - 1 - j)
        .map(
          (j) =>
            `<button id="r-${b.id}-${j}" onclick="unir('${b.id}',${j})">${esc(b.pairs[j][1])}</button>`,
        )
        .join("")}</div></div>${feedback(b.id, S.items[b.id], "✓ Todas las parejas.")}`
    );
  if (b.t === "sort")
    return (
      cab +
      b.items
        .map(
          (q) =>
            `<div class="question"><p>${esc(q.text)}</p><div class="options">${b.categorias.map((cat, k) => `<button type="button" class="option" onclick="clasificar('${b.id}','${q.id}',${k},this)">${esc(cat)}</button>`).join("")}</div>${feedback(q.id, S.items[q.id])}</div>`,
        )
        .join("")
    );
  if (b.t === "note")
    return (
      cab +
      `<p>${esc(b.prompt)}</p><textarea aria-label="${esc(b.titulo)}" oninput="S.notes['${b.id}']=this.value;guardar()">${esc(S.notes[b.id] || "")}</textarea><p class="muted">Es tu práctica escrita: no se califica sola ni se envía como proyecto.</p>`
    );
  if (b.t === "mapa")
    return (
      cab +
      `<div id="mapa-${b.id}"></div>${feedback(b.id, S.items[b.id], "✓ Encontraste todos los países.")}`
    );
  if (b.t === "mapaclima")
    return (
      cab +
      `<div class="grid">${b.zonas.map(([z, i, w]) => `<button type="button" class="light zona" onclick="decir(${js("It's " + w + ".")});this.querySelector('b').textContent=${js("It's " + w + ".")}"><span class="visual">${i}</span><span>${esc(z)}</span><b>What’s the weather?</b></button>`).join("")}</div>`
    );
  if (b.t === "termometro")
    return (
      cab +
      `<p class="muted">En esta actividad: 10 °C o menos = cold · de 11 a 24 °C = mild (templado) · 25 °C o más = hot. Lo que se siente frío o calor cambia según el lugar.</p><input type="range" min="-10" max="40" value="18" aria-label="Temperatura en grados Celsius" style="width:100%" oninput="termo(this.value,'${b.id}')"><p class="bignum" id="grados-${b.id}" role="status">18 °C · mild</p>${b.retos.map(([t], i) => `<p>${esc(t)} <button class="light" onclick="retoTermo('${b.id}',${i})">Comprobar</button></p>${feedback(b.id + "." + i, S.items[b.id + "." + i])}`).join("")}`
    );
  if (b.t === "decorar")
    return (
      cab +
      `<div id="sala-${b.id}" class="sala" aria-live="polite"></div><div class="options">${b.piezas.map(([i, n], k) => `<button type="button" class="option" aria-pressed="false" onclick="decorar('${b.id}',${k},this)">${i} ${esc(n)}</button>`).join("")}</div>${feedback(b.id, S.items[b.id], "✓ ¡Fiesta lista!")}`
    );
  if (b.t === "vestir")
    return (
      cab +
      b.escenarios
        .map(
          (e) =>
            `<fieldset><legend>${esc(e.texto)}</legend><div class="options">${b.prendas.map((p) => `<button type="button" class="option" aria-pressed="false" onclick="prenda('${b.id}.${e.id}',${js(p)},this)">${esc(p)}</button>`).join("")}</div><p><button onclick="revisarRopa('${b.id}','${e.id}')">Revisar la ropa</button></p>${feedback(b.id + "." + e.id, S.items[b.id + "." + e.id], "✓ Buena elección.")}</fieldset>`,
        )
        .join("")
    );
  return "";
}
function despues(b) {
  if (b.t === "order")
    b.items.forEach((q) => {
      vol[q.id] = [];
      pintarOrden(q.id, q.sentence);
    });
  if (b.t === "micro") {
    vol["micro:" + b.ref] = [];
    pintarOrden("micro:" + b.ref, MICRO[b.ref].order);
  }
  if (b.t === "match") vol[b.id] = { sel: null, hechas: [] };
  if (b.t === "sort" || b.t === "vestir")
    (b.items || b.escenarios).forEach((x) => delete vol[b.id + "." + x.id]);
  if (b.t === "mapa") {
    vol[b.id] = { paso: 0, zona: "world" };
    pintarMapa(b.id);
  }
  if (b.t === "decorar") vol[b.id] = [];
}

function elegir(bid, j, k, btn) {
  const q = BLOQUE[bid].items[j],
    ok = k === q.answer;
  [...btn.parentNode.children].forEach((x) => x.classList.remove("incorrect"));
  btn.classList.add(ok ? "correct" : "incorrect");
  if (ok) logrado(q.id);
  marcar(q.id, ok);
}
function escribir(bid, qid) {
  const q = BLOQUE[bid].items.find((x) => x.id === qid),
    v = N.norm(document.getElementById("in-" + qid).value);
  const ok = q.answers.some((a) => N.norm(a) === v);
  if (ok) logrado(qid);
  marcar(qid, ok);
}
/** Mezcla fija (siempre igual) con exactamente las letras de la solución. */
function revolver(w) {
  const l = w.split("");
  const m = l.filter((_, i) => i % 2 === 1).concat(l.filter((_, i) => i % 2 === 0).reverse());
  return (m.join("") === w ? l.reverse() : m).join(" ").toUpperCase();
}
function desordenada(bid, qid) {
  const q = BLOQUE[bid].items.find((x) => x.id === qid),
    ok = N.norm(document.getElementById("in-" + qid).value) === N.norm(q.word);
  if (ok) logrado(qid);
  marcar(qid, ok);
}
function fichas(frase) {
  const t = frase.split(" ").map((w, j) => ({ w, j }));
  return t.slice(2).concat(t.slice(0, 2)).reverse();
}
function pintarOrden(id, frase) {
  const banco = document.getElementById("bank-" + id),
    dest = document.getElementById("sent-" + id);
  if (!banco) return;
  const sel = vol[id],
    t = fichas(frase);
  banco.innerHTML = t
    .filter((x) => !sel.includes(x.j))
    .map(
      (x) =>
        `<button class="light" onclick="vol[${js(id)}].push(${x.j});pintarOrden(${js(id)},${js(frase)})">${esc(x.w)}</button>`,
    )
    .join("");
  dest.innerHTML = sel
    .map(
      (j) =>
        `<button class="light" onclick="vol[${js(id)}]=vol[${js(id)}].filter(x=>x!==${j});pintarOrden(${js(id)},${js(frase)})">${esc(t.find((x) => x.j === j).w)}</button>`,
    )
    .join("");
}
const armada = (id, frase) => vol[id].map((j) => frase.split(" ")[j]).join(" ");
function revisarOrden(bid, qid) {
  const q = BLOQUE[bid].items.find((x) => x.id === qid),
    ok = N.norm(armada(qid, q.sentence)) === N.norm(q.sentence);
  if (ok) logrado(qid);
  marcar(qid, ok);
}
function tomar(bid, j) {
  const v = vol[bid];
  if (v.hechas.includes(j)) return;
  v.sel = j;
  document.querySelectorAll(`[id^="l-${bid}-"]`).forEach((x) => x.classList.remove("selected"));
  document.getElementById(`l-${bid}-${j}`).classList.add("selected");
}
function unir(bid, j) {
  const v = vol[bid],
    b = BLOQUE[bid];
  if (v.sel === null) return toast("Elige primero una tarjeta de la izquierda.");
  if (v.sel !== j) return sound(false);
  v.hechas.push(j);
  for (const k of ["l", "r"]) {
    const e = document.getElementById(`${k}-${bid}-${j}`);
    e.disabled = true;
    e.classList.add("matched");
    e.classList.remove("selected");
  }
  v.sel = null;
  sound(true);
  if (v.hechas.length === b.pairs.length) {
    logrado(bid);
    marcar(bid, true, "✓ Todas las parejas.");
  }
}
function clasificar(bid, qid, k, btn) {
  const q = BLOQUE[bid].items.find((x) => x.id === qid),
    ok = q.ok.includes(k);
  [...btn.parentNode.children].forEach((x) => x.classList.remove("incorrect", "correct"));
  btn.classList.add(ok ? "correct" : "incorrect");
  if (ok) logrado(qid);
  marcar(qid, ok);
}

// Mapa esquemático: costas simplificadas y países ubicados por latitud y longitud.
const TIERRA = [
  [
    [-168, 66],
    [-140, 70],
    [-95, 72],
    [-62, 60],
    [-53, 47],
    [-70, 43],
    [-81, 31],
    [-80, 25],
    [-97, 26],
    [-95, 18],
    [-87, 21],
    [-83, 10],
    [-78, 8],
    [-95, 16],
    [-110, 23],
    [-124, 40],
    [-125, 49],
    [-150, 60],
  ],
  [
    [-78, 8],
    [-62, 11],
    [-50, 0],
    [-35, -6],
    [-40, -22],
    [-48, -28],
    [-58, -38],
    [-65, -42],
    [-69, -55],
    [-75, -50],
    [-71, -30],
    [-70, -18],
    [-81, -5],
    [-80, 1],
  ],
  [
    [-9, 37],
    [-9, 43],
    [-2, 44],
    [-5, 48],
    [8, 55],
    [10, 58],
    [28, 60],
    [40, 56],
    [40, 42],
    [28, 41],
    [23, 36],
    [19, 42],
    [13, 45],
    [18, 40],
    [15, 38],
    [8, 44],
    [0, 39],
    [-5, 36],
  ],
  [
    [-17, 21],
    [-6, 36],
    [11, 37],
    [32, 31],
    [43, 12],
    [51, 12],
    [40, -3],
    [36, -24],
    [20, -35],
    [12, -17],
    [9, 4],
    [-8, 5],
    [-17, 14],
  ],
  [
    [40, 56],
    [60, 70],
    [140, 72],
    [170, 65],
    [140, 45],
    [121, 30],
    [105, 10],
    [80, 8],
    [67, 25],
    [50, 28],
    [40, 42],
  ],
  [
    [-82, 23],
    [-80, 23],
    [-74, 20],
    [-78, 20],
  ],
  [
    [113, -22],
    [130, -12],
    [145, -15],
    [153, -28],
    [140, -38],
    [115, -34],
  ],
];
const ZONAS = {
  world: [-180, -60, 360, 140, "Mundo"],
  america: [-130, -58, 100, 135, "América"],
  europe: [-12, 34, 34, 26, "Europa"],
};
const PAISES_MAPA = D.countries;
function pintarMapa(bid) {
  const cont = document.getElementById("mapa-" + bid);
  if (!cont) return;
  const b = BLOQUE[bid],
    v = vol[bid],
    [lon0, lat0, w, h] = ZONAS[v.zona];
  const x = (lon) => lon - lon0,
    y = (lat) => lat0 + h - lat;
  const dentro = PAISES_MAPA.map((p, i) => [p, i]).filter(
    ([p]) => p[2] >= lon0 && p[2] <= lon0 + w && p[1] >= lat0 && p[1] <= lat0 + h,
  );
  const buscado = b.preguntas[v.paso];
  cont.innerHTML = `<p class="notice" role="status">${buscado ? `Find <b>${esc(buscado)}</b> (${v.paso + 1} / ${b.preguntas.length})` : "✓ ¡Terminaste el mapa!"}</p><div class="row">${Object.entries(
    ZONAS,
  )
    .map(
      ([k, z]) =>
        `<button class="${k === v.zona ? "gold" : "light"}" onclick="vol['${bid}'].zona='${k}';pintarMapa('${bid}')">${z[4]}</button>`,
    )
    .join(
      "",
    )}</div><div class="mapa-paises" style="max-width:${v.zona === "america" ? 460 : 900}px"><svg viewBox="0 0 ${w} ${h}" aria-hidden="true">${TIERRA.map((poli) => `<polygon points="${poli.map(([lo, la]) => x(lo) + "," + y(la)).join(" ")}"/>`).join("")}</svg>${dentro.map(([p, i]) => `<button type="button" class="punto" style="left:${(100 * x(p[2])) / w}%;top:${(100 * y(p[1])) / h}%" onclick="punto('${bid}',${i})" aria-label="Marcador ${i + 1}, latitud ${p[1]}, longitud ${p[2]}">${i + 1}</button>`).join("")}</div><p class="muted">Mapa esquemático. Usa Tab y Enter para elegir un marcador; cambia de zona para acercarte.</p>`;
}
function punto(bid, i) {
  const b = BLOQUE[bid],
    v = vol[bid],
    buscado = b.preguntas[v.paso];
  if (!buscado) return;
  if (PAISES_MAPA[i][0] !== buscado) {
    sound(false);
    return toast("Ese marcador es " + PAISES_MAPA[i][0] + ". Sigue buscando.");
  }
  sound(true);
  decir(buscado);
  v.paso++;
  if (v.paso === b.preguntas.length) {
    logrado(bid);
    marcar(bid, true, "✓ Encontraste todos los países.");
  }
  pintarMapa(bid);
}

const banda = (g) => (g <= 10 ? "cold" : g >= 25 ? "hot" : "mild");
function termo(g, bid) {
  vol[bid] = Number(g);
  document.getElementById("grados-" + bid).textContent = `${g} °C · ${banda(Number(g))}`;
}
function retoTermo(bid, i) {
  const ok = banda(vol[bid] ?? 18) === BLOQUE[bid].retos[i][1];
  if (ok) logrado(bid + "." + i);
  marcar(bid + "." + i, ok);
}
function decorar(bid, k, btn) {
  const b = BLOQUE[bid],
    v = vol[bid],
    i = v.indexOf(k);
  if (i < 0) v.push(k);
  else v.splice(i, 1);
  btn.setAttribute("aria-pressed", i < 0 ? "true" : "false");
  btn.classList.toggle("correct", i < 0);
  document.getElementById("sala-" + bid).textContent = v.map((x) => b.piezas[x][0]).join("  ");
  if (v.length >= b.minimo) {
    logrado(bid);
    marcar(bid, true, "✓ ¡Fiesta lista!");
  }
}
function prenda(clave, p, btn) {
  const v = (vol[clave] = vol[clave] || []),
    i = v.indexOf(p);
  if (i < 0) v.push(p);
  else v.splice(i, 1);
  btn.setAttribute("aria-pressed", i < 0 ? "true" : "false");
  btn.classList.toggle("correct", i < 0);
}
function revisarRopa(bid, eid) {
  const e = BLOQUE[bid].escenarios.find((x) => x.id === eid),
    ok = N.vestidoValido(e, vol[bid + "." + eid] || []);
  if (ok) logrado(bid + "." + eid);
  marcar(
    bid + "." + eid,
    ok,
    ok ? "✓ Buena elección." : "Revisa: ¿te falta algo para ese clima o sobra alguna prenda?",
  );
}

// ── Microlecciones del libro original ────────────────────────────────────
function microEstado(id) {
  return S.micro[id] || (S.micro[id] = { quiz: {}, gaps: {}, order: false });
}
function microHtml(id) {
  const l = MICRO[id],
    s = S.micro[id] || { quiz: {}, gaps: {} },
    clave = "micro:" + id;
  return `<details ${N.microHecha(l, S) ? "" : "open"}><summary>${id} · ${esc(l.title)} ${N.microHecha(l, S) ? "✓" : ""}</summary><p>${esc(l.goal)}</p><p>${esc(l.explain)}</p><div class="vocab">${l.vocab.map((v) => `<button type="button" onclick="decir(${js(v[0])})"><b>${esc(v[0])}</b><small>${esc(v[1])} · Escuchar</small></button>`).join("")}</div><h3>Team conversation</h3><div class="dialogue">${l.dialog.map((t) => `<p>${esc(t)}</p>`).join("")}</div><p><button class="light" onclick="dialogo('${id}')">🔊 Escuchar diálogo</button></p><h3>Read & decide</h3><p class="reading">${esc(l.reading)}</p>${boton(l.reading)}🔊 Escuchar lectura</button>${l.qs.map((q, j) => `<div class="question"><p>${j + 1}. ${esc(q.prompt)}</p><div class="options">${q.opts.map((o, k) => `<button type="button" class="option ${s.quiz[j] && k === q.answer ? "correct" : ""}" onclick="microResponder('${id}',${j},${k},this)">${esc(o)}</button>`).join("")}</div>${feedback(`${id}-q${j}`, s.quiz[j], "✓ Correcto. " + q.tip)}</div>`).join("")}<h3>Complete the message</h3>${l.gap.map((g, j) => `<label for="gap-${id}-${j}">${esc(g[0])}</label><div class="row"><input style="flex:1" type="text" id="gap-${id}-${j}" autocomplete="off" value="${s.gaps[j] ? esc(g[1]) : ""}"><button onclick="microHueco('${id}',${j})">Comprobar</button></div>${feedback(`${id}-g${j}`, s.gaps[j])}`).join("")}<h3>Put the sentence in order</h3><div id="bank-${clave}" class="wordbank"></div><div id="sent-${clave}" class="wordbank slot" style="margin-top:8px" aria-label="Tu oración"></div><p><button onclick="microOrden('${id}')">Comprobar orden</button></p>${feedback(`${id}-o`, s.order, "✓ Mensaje descifrado.")}<h3>Your field notes</h3><p>${esc(l.write)}</p><textarea aria-label="Tu respuesta" oninput="S.notes['${clave}']=this.value;guardar()">${esc(S.notes[clave] || "")}</textarea></details>`;
}
function microResponder(id, j, k, btn) {
  const q = MICRO[id].qs[j],
    ok = k === q.answer;
  [...btn.parentNode.children].forEach((x) => x.classList.remove("incorrect"));
  btn.classList.add(ok ? "correct" : "incorrect");
  if (ok) microEstado(id).quiz[j] = true;
  guardar();
  estadoClase();
  marcar(`${id}-q${j}`, ok, (ok ? "✓ Correcto. " : "Vuelve a intentarlo. ") + q.tip);
}
function microHueco(id, j) {
  const ok =
    N.norm(document.getElementById(`gap-${id}-${j}`).value) === N.norm(MICRO[id].gap[j][1]);
  if (ok) microEstado(id).gaps[j] = true;
  guardar();
  estadoClase();
  marcar(`${id}-g${j}`, ok);
}
function microOrden(id) {
  const f = MICRO[id].order,
    ok = N.norm(armada("micro:" + id, f)) === N.norm(f);
  if (ok) microEstado(id).order = true;
  guardar();
  estadoClase();
  marcar(`${id}-o`, ok, ok ? "✓ Mensaje descifrado." : "Aún no. Revisa el orden.");
}

// ── Listening lab (PRÁCTICA, con transcripción) y juego ──────────────────
function listening(u) {
  if (!allowed(u)) return toast(bloqueado());
  begin("listening");
  const x = D.listening[u];
  app.innerHTML = `${title(nombreUnidad(u).toUpperCase() + " · PRÁCTICA", "Listening lab")}<section class="panel"><p>Escucha las veces que quieras. Es práctica: no es una evaluación.</p><p>${boton(x.text)}🔊 Escuchar el mensaje</button> ${boton(x.text, { lento: true })}🐢 Lento</button></p>${x.questions.map(([q], j) => `<label style="margin-top:18px" for="listen${j}">${esc(q)}</label><input type="text" id="listen${j}" value="${esc(S.listen[u + "-" + j] || "")}" oninput="S.listen['${u}-${j}']=this.value;guardar()">`).join("")}<p><button onclick="checkListening(${u})">Comprobar</button></p><div id="listenFeedback" role="status"></div><details><summary>Transcripción y respuestas (apoyo de práctica)</summary><p>${esc(x.text)}</p>${x.questions.map(([q, a]) => `<p>${esc(q)}: ${esc(a)}</p>`).join("")}</details><button class="light" onclick="unitIntro(${u})">Volver a la unidad</button></section>`;
}
function checkListening(u) {
  const x = D.listening[u];
  let n = 0;
  const cifras = { six: "6", twelve: "12", fourteen: "14" };
  document.getElementById("listenFeedback").innerHTML = x.questions
    .map(([q, a], j) => {
      const v = N.norm(document.getElementById("listen" + j).value),
        ok = v === N.norm(a) || v === cifras[a];
      if (ok) n++;
      return `<p>${ok ? "✓" : "Revisa"} ${esc(q)}</p>`;
    })
    .join("");
  sound(n === x.questions.length);
}
function game(u) {
  if (!allowed(u)) return toast(bloqueado());
  begin("game");
  selectedMatch = null;
  gameState = { u, matched: [] };
  const pares = D.games[u].pairs;
  app.innerHTML = `${title("TEAM CHALLENGE · UNIT " + u, "Make the connections")}<section class="panel"><p>${esc(D.games[u].prompt)}</p><div class="match"><div>${pares.map(([a], j) => `<button id="left${j}" onclick="pickMatch(${j},this)">${esc(a)}</button>`).join("")}</div><div>${pares
    .map((_, j) => pares.length - 1 - j)
    .map((j) => `<button id="right${j}" onclick="finishMatch(${j})">${esc(pares[j][1])}</button>`)
    .join(
      "",
    )}</div></div><p id="gameFeedback" role="status">${S.games[u] ? "✓ Ya completaste este juego." : "0 / 6 conexiones"}</p><div class="row"><button class="light" onclick="unitIntro(${u})">Volver a la unidad</button><button class="light" onclick="closing(${u})">Misión y cierre</button></div></section>`;
}
function pickMatch(j, b) {
  if (gameState.matched.includes(j)) return;
  selectedMatch = j;
  document.querySelectorAll(".match button").forEach((x) => x.classList.remove("selected"));
  b.classList.add("selected");
}
function finishMatch(j) {
  if (selectedMatch === null) return toast("Elige primero una tarjeta de la izquierda.");
  const ok = j === selectedMatch;
  if (ok) {
    gameState.matched.push(j);
    for (const k of ["left", "right"]) {
      const b = document.getElementById(k + j);
      b.disabled = true;
      b.classList.add("matched");
      b.classList.remove("selected");
    }
    selectedMatch = null;
    if (gameState.matched.length === 6) {
      S.games[gameState.u] = true;
      guardar();
    }
  }
  document.getElementById("gameFeedback").textContent = ok
    ? gameState.matched.length === 6
      ? "✓ Reto completado."
      : gameState.matched.length + " / 6 conexiones"
    : "Todavía no.";
  sound(ok);
}

// ── Evaluaciones (modo assessment: sin traducción, pistas ni transcripción) ──
function defEval(clave) {
  if (D.evals[clave])
    return {
      clave,
      titulo: D.evals[clave].titulo,
      versiones: D.evals[clave].versiones,
      propuesta: true,
      unidad: clave === "pop" ? 2 : 4,
      umbral: null,
    };
  const u = Number(clave);
  return {
    clave,
    titulo: "Checkpoint · Unit " + u,
    versiones: D.exams[u],
    unidad: u,
    umbral: D.threshold,
  };
}
function listoPara(def) {
  if (!allowed(def.unidad)) return false;
  return def.propuesta ? true : practiceDone(def.unidad) && !!S.games[def.unidad];
}
function evalCaja(clave) {
  const def = defEval(clave),
    hechos = N.intentos(S, clave),
    limite = N.limiteIntentos(permisosEval(), clave),
    quedan = limite - hechos.length;
  return `<h3>${esc(def.titulo)}</h3>${def.propuesta ? `<p class="notice">Banco de preguntas PROPUESTO, pendiente de aprobación académica. El resultado no aprueba ni bloquea nada.</p>` : `<p>Diez preguntas. Apruebas con ${def.umbral}% o más.</p><p>${practiceDone(def.unidad) ? "✓" : "Pendiente:"} actividades de todas las clases · ${S.games[def.unidad] ? "✓" : "Pendiente:"} juego.</p>`}<p>Intentos usados: <b>${hechos.length} de ${limite}</b>. Escuchar un audio no gasta intentos; solo cuenta al enviar.</p>${hechos.map((a) => `<p class="muted">Intento ${a.attempt} · versión ${esc(a.version)} · ${a.score_percent}%</p>`).join("")}${quedan > 0 ? `<button class="gold" ${listoPara(def) ? "" : "disabled"} onclick="startExam('${clave}')">Iniciar intento ${hechos.length + 1}</button>` : `<p class="notice">Ya usaste tus ${limite} intentos. Habla con tu advisor.</p>`}`;
}
function examIntro(clave) {
  clave = String(clave);
  const def = defEval(clave);
  if (!allowed(def.unidad)) return toast(bloqueado());
  begin("examIntro");
  app.innerHTML = `<section class="panel">${evalCaja(clave)}<div class="row" style="margin-top:14px"><button class="light" onclick="${def.propuesta ? `openClass('${clave === "pop" ? "yr-c12" : "yr-c18"}')` : `unitIntro(${def.unidad})`}">Volver</button>${!def.propuesta && examPassed(def.unidad) ? `<button onclick="closing(${def.unidad})">Ir al cierre</button>` : ""}</div></section>`;
}
function startExam(clave) {
  const def = defEval(String(clave));
  if (!listoPara(def)) return toast("Aún faltan requisitos para esta evaluación.");
  if (!N.puedeIntentar(S, def.clave, permisosEval()))
    return toast("No te quedan intentos. Habla con tu advisor.");
  const v = N.intentos(S, def.clave).length % def.versiones.length;
  examState = { clave: def.clave, v, answers: {}, mudos: {} };
  begin("exam");
  app.innerHTML = `${title(def.titulo + " · VERSION " + "ABC"[v], "Assessment")}<p>Choose one answer for each question.</p><form id="examForm" onsubmit="event.preventDefault();submitExam()">${def.versiones[v].map((p, j) => `<fieldset><legend>${j + 1}. ${esc(p.prompt)}</legend>${p.context ? `<p>${esc(p.context)}</p>` : ""}${p.parcial ? `<p class="parcial" role="img" aria-label="Partially hidden animal"><span>${p.parcial}</span></p>` : ""}${p.audio ? `<p><button type="button" class="light" onclick="oirExamen(${j})">🔊 Play audio</button></p>` : ""}${p.opts.map((o, k) => `<label class="answerlabel"><input type="radio" required name="q${j}" value="${k}" onchange="examState.answers[${j}]=${k}">${esc(o)}</label>`).join("")}</fieldset>`).join("")}${def.clave === "pop" ? `<fieldset><legend>Describe the Monster (not graded automatically)</legend><p>${esc(D.evals.pop.produccion)}</p><textarea aria-label="Describe the Monster" oninput="S.notes['pop.monster']=this.value;guardar()">${esc(S.notes["pop.monster"] || "")}</textarea></fieldset>` : ""}<button class="gold" type="submit">Submit</button> <button class="light" type="button" onclick="examIntro('${def.clave}')">Leave without using an attempt</button></form>`;
}
function oirExamen(j) {
  const e = examState,
    p = defEval(e.clave).versiones[e.v][j];
  delete e.mudos[j];
  decir(p.audio, {
    onfallo: () => {
      e.mudos[j] = true;
    },
  });
}
function submitExam() {
  const e = examState;
  if (!e) return;
  const def = defEval(e.clave),
    preguntas = def.versiones[e.v];
  if (Object.keys(e.answers).length !== preguntas.length)
    return toast("Responde todas las preguntas.");
  if (Object.keys(e.mudos).length)
    return toast(
      "Hubo audios que no sonaron. Vuelve a reproducirlos: tu intento no se ha gastado.",
    );
  const aciertos = preguntas.filter((p, j) => p.answer === e.answers[j]).length;
  const score = Math.round((100 * aciertos) / preguntas.length);
  const intento = N.registrarIntento(
    S,
    def.clave,
    { version: "ABC"[e.v], score, passed: def.umbral !== null && score >= def.umbral },
    permisosEval(),
    new Date().toISOString(),
  );
  examState = null;
  if (!intento) return examIntro(def.clave);
  guardar();
  begin("result");
  const aprobado = def.umbral !== null && score >= def.umbral;
  app.innerHTML = `${title(def.titulo, "Tu resultado")}<section class="panel"><div class="bigscore">${score}%</div><p>${aciertos} de ${preguntas.length}. ${def.umbral === null ? "Tu advisor revisa este resultado contigo." : aprobado ? "✓ Evaluación aprobada." : "Repasa las pistas antes de otro intento."}</p><div class="row"><button class="light" onclick="examIntro('${def.clave}')">Ver mis intentos</button>${def.propuesta ? `<button class="gold" onclick="openClass('${def.clave === "pop" ? "yr-c12" : "yr-c18"}')">Volver</button>` : `<button class="gold" onclick="closing(${def.unidad})">Continuar →</button>`}</div></section><section class="panel"><h3>Revisión</h3>${preguntas.map((p, j) => `<p><b>${p.answer === e.answers[j] ? "✓" : "Revisa"} ${esc(p.prompt)}</b><br>Tu respuesta: ${esc(p.opts[e.answers[j]])}${p.tip ? `<br><span class="muted">${esc(p.tip)}</span>` : ""}</p>`).join("")}</section>`;
  sound(aprobado || def.umbral === null);
}

// ── Proyecto de la unidad (lo revisa el advisor en la plataforma) ────────
const ESTADO_PROYECTO = {
  sin_entrega: "Por entregar",
  enviando: "Enviando… esperando la confirmación de la plataforma",
  en_revision: "Enviado · tu advisor lo revisará",
  cambios: "Tu advisor pidió cambios",
  aprobado: "✓ Aprobado por tu advisor",
};
// El panel no dispara ningún evento cuando confirma una entrega: hay que preguntar.
const ESPERA_ENVIO_MS = 25000;
let sondeo = null;
function vigilarEnvio(u, desde) {
  clearTimeout(sondeo);
  sondeo = setTimeout(() => {
    if (view !== "project:" + u) return;
    if (N.estadoProyecto(proyectos(), revisiones(), u) !== "enviando") return project(u);
    if (Date.now() - desde < ESPERA_ENVIO_MS) return vigilarEnvio(u, desde);
    const aviso = document.getElementById("sinConfirmar");
    if (aviso) aviso.classList.remove("hidden");
  }, 1000);
}
function project(u) {
  if (!allowed(u)) return toast(bloqueado());
  begin("project:" + u);
  view = "project:" + u;
  const p = proyectos(),
    r = revisiones(),
    estado = N.estadoProyecto(p, r, u),
    hechas = N.entradas(p, u);
  const rechazo = (p.rejected || []).filter((x) => x.unit === u).slice(-1)[0];
  const puede = !!ALUMNO && N.puedeEntregar(p, r, u);
  app.innerHTML = `${title("PROYECTO · UNIT " + u, D.missions[u][0])}<section class="panel"><p>${esc(D.missions[u][1])}</p><p class="badge">${ESTADO_PROYECTO[estado]}</p>${estado === "en_revision" ? `<p class="notice" role="status">¡Proyecto enviado! Tu advisor lo revisará. Mientras tanto, puedes continuar con la siguiente unidad.</p>` : ""}${estado === "enviando" ? `<div id="sinConfirmar" class="notice hidden" role="alert"><p>Todavía no recibimos la confirmación. Tu proyecto quedó guardado en este equipo, pero aún no sabemos si llegó a tu advisor. Mantén abierta la ventana de la plataforma.</p><button class="light" onclick="project(${u})">Actualizar revisión</button></div>` : ""}${rechazo && estado === "sin_entrega" ? `<p class="notice" role="alert">No pudimos registrar tu entrega: ${esc(rechazo.reason)} Tu texto sigue aquí.</p>` : ""}${ALUMNO ? "" : `<p class="notice">Abre el libro desde tu plataforma LGS para entregarlo. Aquí solo puedes escribir un borrador.</p>`}<label for="projectText">Tu proyecto (máximo 8000 caracteres)</label><textarea id="projectText" maxlength="8000" ${estado === "enviando" || estado === "en_revision" || estado === "aprobado" ? "readonly" : ""} oninput="borrador(${u},this.value)">${esc(estado === "enviando" || estado === "en_revision" || estado === "aprobado" ? hechas.slice(-1)[0].text : p.drafts[u] || S.drafts[u] || "")}</textarea><p class="muted">Entregas usadas: ${hechas.length} de ${N.limiteEntregas(r, u)}.</p><div class="row"><button class="gold" ${puede ? "" : "disabled"} onclick="entregar(${u})">Entregar a mi advisor</button><button class="light" onclick="closing(${u})">Misión y cierre</button></div></section>${hechas
    .slice()
    .reverse()
    .map((e) => {
      const rv = N.ultimaRevision(r, e.submission_id);
      return `<section class="panel"><h3>Entrega ${e.attempt}</h3><p style="white-space:pre-wrap">${esc(e.text)}</p>${rv ? `<p class="notice">${rv.decision === "approved" ? "Aprobado" : "Pide cambios"} · ${rv.scores.map((n, i) => esc(D.rubric[i]) + ": " + n + "/2").join(" · ")}${rv.feedback ? "<br>" + esc(rv.feedback) : ""}</p>` : `<p class="muted">Sin revisión todavía.</p>`}</section>`;
    })
    .join("")}`;
  if (estado === "enviando") vigilarEnvio(u, Date.now());
}
function borrador(u, texto) {
  S.drafts[u] = texto;
  guardar();
  if (!ALUMNO) return;
  const p = proyectos();
  p.drafts[u] = texto;
  localStorage.setItem(K.proyectos, JSON.stringify(p));
}
function entregar(u) {
  const p = proyectos(),
    r = revisiones();
  if (!ALUMNO || !allowed(u) || !N.puedeEntregar(p, r, u)) return;
  const texto = document.getElementById("projectText").value.trim();
  if (!texto) return toast("Escribe tu proyecto antes de entregarlo.");
  const n = N.entradas(p, u).length + 1;
  p.submissions.push({
    submission_id: `yr-${u}-${n}-${Date.now().toString(36)}`,
    unit: u,
    attempt: n,
    text: texto,
    submitted_at: new Date().toISOString(),
  });
  p.drafts[u] = "";
  S.drafts[u] = "";
  delete p.rejected;
  localStorage.setItem(K.proyectos, JSON.stringify(p));
  guardar();
  project(u);
}

// ── Misión y cierre ──────────────────────────────────────────────────────
function closing(u) {
  if (!allowed(u)) return toast(bloqueado());
  begin("closing:" + u);
  view = "closing:" + u;
  const fila = (ok, texto, accion) =>
    `<li class="${ok ? "hecho" : ""}"><span aria-hidden="true">${ok ? "✓" : "○"}</span> <span>${texto}</span>${ok || !accion ? "" : ` <button class="light" onclick="${accion}">Ir</button>`}</li>`;
  const faltaClase = clasesDe(u).find((c) => !claseHecha(c));
  const clasesFila = fila(
    !faltaClase,
    `Clases completas: ${clasesDe(u).filter(claseHecha).length} de ${clasesDe(u).length}`,
    faltaClase ? `openClass('${faltaClase.id}')` : "",
  );
  if (u === 0) {
    app.innerHTML = `${title("WELCOME · CIERRE", D.units[0].reward)}<section class="panel"><p>${esc(D.missions[0][1])}</p><ul class="requisitos">${clasesFila}</ul><p class="muted">Welcome es preparación: no tiene evaluación ni souvenir y no bloquea la Unidad 1.</p><div class="row"><button class="gold" ${allowed(1) ? "" : "disabled"} onclick="unitIntro(1)">Ir a Unit 1 →</button>${allowed(1) ? "" : `<span class="muted">${bloqueado()}</span>`}<button class="light" onclick="home()">Mapa</button></div></section>`;
    return;
  }
  const c = ctx(),
    faltan = N.faltantes(u, c),
    estado = N.estadoProyecto(c.proyectos, c.revisiones, u);
  const sigAbierta = u < 4 ? allowed(u + 1) : allowed(4);
  const NOMBRE = {
    practica: "completar las clases",
    juego: "completar el juego",
    evaluacion: "aprobar la evaluación",
    proyecto: "entregar el proyecto",
  };
  const destino = u < 4 ? `unitIntro(${u + 1})` : "openClass('yr-c17')";
  app.innerHTML = `${title("UNIT " + u + " · MISIÓN Y CIERRE", D.units[u].title)}<section class="panel"><ul class="requisitos">${clasesFila}${fila(!!S.games[u], "Juego de conexiones", `game(${u})`)}${fila(examPassed(u), `Evaluación aprobada (${D.threshold}%)`, `examIntro('${u}')`)}${fila(estado === "en_revision" || estado === "aprobado" || estado === "cambios", "Proyecto enviado · " + ESTADO_PROYECTO[estado], `project(${u})`)}${fila(estado === "aprobado", "Proyecto aprobado por tu advisor", "")}${fila(complete(u), "Souvenir: " + esc(REWARD_NAMES[u]), N.puedeReclamar(u, c) ? `claim(${u})` : "")}</ul>${estado === "en_revision" ? `<p class="notice" role="status">¡Proyecto enviado! Tu advisor lo revisará. Mientras tanto, puedes continuar con la siguiente unidad.</p>` : ""}</section><section class="panel"><h3>${u < 4 ? "Siguiente destino: Unit " + (u + 1) : "Siguiente destino: repaso general y Level Up"}</h3>${sigAbierta && (u < 4 || faltan.length === 0 || auth() !== null) ? `<button class="gold" onclick="${destino}">Continuar →</button>` : `<p class="muted" role="status">${auth() !== null ? "Tu guía abrirá la siguiente unidad en clase." : "Para continuar falta: " + faltan.map((f) => NOMBRE[f]).join(", ") + "."}</p>`}${u === 2 && allowed(2) ? ` <button class="light" onclick="openClass('yr-c12')">Repaso 0–2 y Pop Quiz</button>` : ""} <button class="light" onclick="home()">Mapa</button></section>`;
}
function claim(u) {
  if (!allowed(u) || !N.puedeReclamar(u, ctx()))
    return toast(
      "El souvenir se entrega cuando tu advisor apruebe tu proyecto y completes lo demás.",
    );
  S.awards[u] = true;
  guardar();
  begin("award");
  app.innerHTML = `${title("MISSION COMPLETE", "You did it!")}<section class="panel" style="text-align:center"><img class="reward" src="${A["reward" + u]}" alt="${esc(REWARD_NAMES[u])}"><h2>${esc(REWARD_NAMES[u])}</h2><button class="gold" onclick="closing(${u})">Continuar</button></section>`;
}

// ── Pasaporte (las tarjetas vienen del libro original) ───────────────────
function passportStatus() {
  const c = passportContext;
  const units = c
    ? c.units
    : [1, 2, 3, 4].map((u) => ({
        unit: u,
        score_percent: Math.max(0, ...N.intentos(S, String(u)).map((x) => x.score_percent)),
        evaluation_passed: examPassed(u),
        game_completed: !!S.games[u],
        reward_delivered: complete(u),
      }));
  const completed = units.every(
    (x) =>
      x.evaluation_passed &&
      x.score_percent >= 80 &&
      x.score_percent <= 100 &&
      x.game_completed &&
      x.reward_delivered,
  );
  return {
    completed,
    eligible: !!(c && c.verified && c.award_id === "rookie_compass" && completed),
    student: c?.student || null,
    units,
    source: c ? "platform_context" : "browser_self_reported",
  };
}
function passport() {
  begin("passport");
  app.innerHTML = `${officialPassport()}<section class="panel"><h3>Estado de tus misiones</h3><div class="scroll"><table><thead><tr><th>Unidad</th><th>Clases</th><th>Juego</th><th>Evaluación</th><th>Proyecto</th><th>Premio</th></tr></thead><tbody>${[1, 2, 3, 4].map((u) => `<tr><td><button class="light" ${allowed(u) ? "" : "disabled"} onclick="closing(${u})">${u}</button></td><td>${practiceDone(u) ? "Listas" : "Pendiente"}</td><td>${S.games[u] ? "Listo" : "Pendiente"}</td><td>${examPassed(u) ? "Aprobada" : "Pendiente"} (${N.intentos(S, String(u)).length}/${N.limiteIntentos(permisosEval(), String(u))})</td><td>${ESTADO_PROYECTO[N.estadoProyecto(proyectos(), revisiones(), u)]}</td><td>${rewardEarned(u) ? "Obtenido" : "Por obtener"}</td></tr>`).join("")}</tbody></table></div><div class="row" style="margin-top:20px"><button onclick="download()">Descargar copia del avance</button><button class="light" onclick="home()">Volver al mapa</button></div></section>`;
}
function download() {
  const blob = new Blob(
    [
      JSON.stringify(
        {
          ...S,
          exported_at: new Date().toISOString(),
          validation: "browser_self_reported_not_official",
        },
        null,
        2,
      ),
    ],
    { type: "application/json" },
  );
  const a = document.createElement("a");
  a.href = URL.createObjectURL(blob);
  a.download = "YOUNGSTER_Rookie_Avance.json";
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}
function settings() {
  begin("settings");
  app.innerHTML = `${title("VOICE LAB", "Audio del libro")}<section class="panel"><p>En la plataforma LGS cada frase suena con la voz grabada para el libro. Si una frase todavía no tiene grabación, o abres el archivo suelto, se usa la voz en inglés de tu equipo.</p><label for="rate">Velocidad: <span id="rateText">${S.rate}</span></label><input type="range" id="rate" min="0.8" max="1.05" step="0.05" value="${S.rate}" oninput="S.rate=Number(this.value);document.getElementById('rateText').textContent=this.value;guardar()"><div class="row"><button onclick="decir('Hello, explorers! Welcome to the Rookie adventure.')">Probar el audio</button><button class="light" onclick="stopAudio()">Detener</button></div><p class="muted">No se graba tu micrófono ni se usa tu cámara.</p></section>`;
}
function help() {
  begin("help");
  app.innerHTML = `${title("EXPEDITION GUIDE", "Cómo usar este libro")}<section class="panel"><ol><li>Recorre las clases de cada unidad en orden: aprende, practica y crea.</li><li>Completa el juego y la evaluación (80% o más; tres intentos).</li><li>Escribe el proyecto y entrégalo. Puedes seguir mientras tu advisor lo revisa.</li><li>El souvenir llega cuando tu advisor aprueba el proyecto.</li></ol><h3>Para el advisor</h3><p>Rúbrica del proyecto: ${D.rubric.map(esc).join(" · ")} (0 a 2 cada uno; aprueba con 6 de 8 y sin ceros). El Pop Quiz y el Level Up usan un banco propuesto, pendiente de aprobación académica.</p></section>`;
}

// ── Avisos de la plataforma ──────────────────────────────────────────────
function repintar() {
  const [donde, arg] = view.split(":");
  if (donde === "project") return project(Number(arg));
  if (donde === "closing") return closing(Number(arg));
  if (donde === "home") return home();
  if (donde === "passport") return passport();
  if (donde === "contents") return contents();
}
function actualizar() {
  const remoto = leer(K.evaluaciones);
  if (remoto && remoto.attempts) S.evals = N.unirIntentos(S.evals, remoto.attempts);
  if (view !== "exam") repintar();
}
window.addEventListener("lgs:project-review-updated", actualizar);
window.addEventListener("storage", (e) => {
  if (e.key === "lgs-autorizaciones" && view !== "exam") {
    home();
    toast("Se actualizaron los permisos del guía.");
  } else if (e.key === K.proyectos || e.key === K.revisiones || e.key === K.evaluaciones)
    actualizar();
});
window.addEventListener("beforeunload", () => {
  guardar();
  stopAudio();
});

function arrancar() {
  S = cargar();
  guardar();
  if (window.LGS_KIDS_PASSPORT_CONTEXT) {
    try {
      setPlatformContext(window.LGS_KIDS_PASSPORT_CONTEXT);
    } catch (e) {}
  }
  if (!storageOK) warn();
  home();
}
