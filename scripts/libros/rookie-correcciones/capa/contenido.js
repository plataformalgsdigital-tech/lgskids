/*
 * CAPA DE CORRECCIONES · JUNIOR Rookie (parte 1: audio, preguntas, historia, equipo).
 *
 * Se inyecta como un <script> clásico DESPUÉS de los del libro: envuelve funciones que ya
 * existen (`openPage`, `unitIntro`, `paintAnswer`, `stopAudio`…) sin reescribirlas, como ya
 * hacen las otras capas del libro (cierres, evaluaciones con escena, proyectos).
 */
(function () {
  "use strict";

  // —— Audio ——————————————————————————————————————————————————————————————————
  // Una sola reproducción a la vez, con estado visible (cargando / reproduciendo / error)
  // y botón de reintentar. El motor sigue siendo el de siempre: `speechSynthesis`, que en
  // la plataforma es el puente de voz (MP3 por frase; si falta, la voz del dispositivo).
  let corrida = 0; // cada reproducción en cadena anota la suya; detener la invalida
  let ultimaFrase = null;
  let pildora = null;
  let ocultar = null;

  function crearPildora() {
    if (pildora) return pildora;
    pildora = document.createElement("div");
    pildora.id = "audioEstado";
    pildora.setAttribute("role", "status");
    pildora.setAttribute("aria-live", "polite");
    pildora.hidden = true;
    document.body.appendChild(pildora);
    return pildora;
  }

  function estadoAudio(tipo, texto) {
    const p = crearPildora();
    clearTimeout(ocultar);
    if (tipo === "off") {
      p.hidden = true;
      p.innerHTML = "";
      return;
    }
    p.hidden = false;
    p.className = "audio-" + tipo;
    if (tipo === "cargando" || tipo === "sonando") {
      p.innerHTML = `<span>${tipo === "cargando" ? "⏳ Cargando audio…" : "🔊 Reproduciendo…"}</span> <button type="button" onclick="stopAudio()">■ Detener</button>`;
    } else if (tipo === "error") {
      p.innerHTML = `<span>⚠ No se pudo reproducir el audio. ${texto || ""}</span> <button type="button" onclick="LGSAudio.reintentar()">↻ Reintentar</button> <button type="button" onclick="LGSAudio.cerrar()">Cerrar</button>`;
    } else {
      p.innerHTML = `<span>✓ Listo</span>`;
      ocultar = setTimeout(() => estadoAudio("off"), 900);
    }
  }

  function engancharMotor() {
    const motor = window.speechSynthesis;
    if (!motor || motor.__lgsEnganchado) return;
    const base = motor.speak.bind(motor);
    motor.speak = function (u) {
      const alFinal = u.onend;
      const alError = u.onerror;
      const alInicio = u.onstart;
      document.querySelectorAll("video").forEach((v) => v.pause());
      estadoAudio("cargando");
      u.onstart = function (e) {
        estadoAudio("sonando");
        if (alInicio) alInicio.call(u, e);
      };
      u.onend = function (e) {
        estadoAudio("listo");
        if (alFinal) alFinal.call(u, e);
      };
      u.onerror = function (e) {
        if (e && (e.error === "canceled" || e.error === "interrupted")) return;
        estadoAudio("error");
        if (alError) alError.call(u, e);
      };
      // Si el motor no avisa del inicio, "cargando" pasa a "reproduciendo" enseguida.
      setTimeout(() => {
        if (pildora && pildora.className === "audio-cargando") estadoAudio("sonando");
      }, 250);
      return base(u);
    };
    motor.__lgsEnganchado = true;
  }
  engancharMotor();

  const hablarOriginal = speak;
  speak = function (texto, hecho) {
    ultimaFrase = [texto, hecho];
    return hablarOriginal(texto, hecho);
  };

  const pararOriginal = stopAudio;
  stopAudio = function () {
    corrida++;
    pararOriginal();
    estadoAudio("off");
  };

  /** Dice varias frases una tras otra. Detener (o cambiar de página) corta la cadena. */
  function decirEnSerie(textos, alCambiar, alTerminar) {
    pararOriginal();
    const mia = ++corrida;
    let n = 0;
    (function siguiente() {
      if (mia !== corrida) return;
      if (n >= textos.length) {
        if (alTerminar) alTerminar();
        return;
      }
      const i = n++;
      if (alCambiar) alCambiar(i);
      speak(textos[i], () => {
        if (mia === corrida) setTimeout(siguiente, 450);
      });
    })();
  }

  window.LGSAudio = {
    reintentar() {
      if (ultimaFrase) speak(ultimaFrase[0], ultimaFrase[1]);
    },
    cerrar() {
      estadoAudio("off");
    },
    serie: decirEnSerie,
  };

  /** El texto con el que se genera el audio de una letra ("B" → "bee"). */
  function ttsDe(texto) {
    return (D.tts && D.tts[texto]) || texto;
  }

  // Las tarjetas dicen su texto de AUDIO (cuarto elemento), no el visible: "A" se dice "ay".
  window.speakCard = function (i, j) {
    const c = D.pages[i].cards[j];
    speak(c[3] || c[1]);
  };

  // —— Estilos de lo nuevo ——————————————————————————————————————————————————————
  const css = document.createElement("style");
  css.textContent = `
#audioEstado{position:fixed;right:14px;bottom:14px;z-index:60;display:flex;gap:10px;align-items:center;padding:10px 14px;border-radius:16px;background:#103a59;color:#fff;box-shadow:0 6px 20px rgba(0,0,0,.25);font-weight:700}
#audioEstado.audio-error{background:#8a1f2b}
#audioEstado button{font:inherit;padding:6px 12px;border-radius:12px;border:0;background:#f7b941;color:#103a59;cursor:pointer}
.team-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:14px;margin:12px 0}
.team-card{background:#fffdf5;border:2px solid #c6dce8;border-radius:20px;padding:14px;text-align:center}
.team-card img{width:120px;height:120px;object-fit:contain}
.team-card h4{margin:6px 0 0;font-size:1.25rem}
.team-card small{display:block;color:#486a7d}
.team-card button{margin-top:8px}
.dialog{list-style:none;margin:14px 0;padding:0;display:flex;flex-direction:column;gap:10px}
.dialog .line{display:flex;gap:12px;align-items:center;background:#fffdf5;border:2px solid #d8e6ee;border-radius:18px;padding:10px 14px}
.dialog .line.speaking{border-color:#f7b941;background:#fff4d6}
.dialog .face{width:56px;height:56px;object-fit:contain;flex:none}
.dialog .line>div{flex:1}
.dialog .line p{margin:2px 0 0;font-size:1.1rem}
.dialog .line button{flex:none;width:46px;height:46px;border-radius:50%}
.story-art img{width:100%;max-height:340px;object-fit:cover;border-radius:20px}
.initial-art{display:flex;align-items:center;justify-content:center;font-size:72px;min-height:110px;background:#eef6fb;border-radius:18px;margin:8px 0}
.audiobar{display:flex;gap:8px;flex-wrap:wrap;margin:8px 0}
.reveal-word{margin-top:8px;font-size:1.3rem}
.reveal-word b.hit{background:#f7b941;border-radius:6px;padding:0 6px}
.q-image{display:block;max-width:360px;width:100%;border-radius:16px;margin:8px 0}
.option.emoji-option{font-size:2rem;min-width:84px}
.ww-weather{border:2px solid #c6dce8;border-radius:20px;padding:14px;margin:14px 0;background:#fffdf5}
.ww-weather h4{margin:0 0 6px;font-size:1.3rem}
.ww-items{display:grid;grid-template-columns:repeat(auto-fit,minmax(150px,1fr));gap:10px;margin:10px 0}
.ww-item{display:flex;flex-direction:column;align-items:center;gap:4px;padding:10px;border-radius:16px;border:2px solid #d8e6ee;background:#fff;cursor:pointer;font:inherit}
.ww-item .em{font-size:44px}
.ww-item small{color:#486a7d;text-align:center}
.help-alt{margin-top:6px}
`;
  document.head.appendChild(css);

  const rostro = (who) => D.assets[who] || D.assets.guide;
  const nombreDe = (who) =>
    ({ guide: "Emma", simba: "Simba", rooky: "Rocky", dodo: "Dodo" })[who] || who;

  // —— Preguntas con audio, imagen o imágenes por opción ——————————————————————————
  function decorarPreguntas(i) {
    const p = D.pages[i];
    p.qs.forEach((q, j) => {
      const caja = document.getElementById("q" + j);
      if (!caja) return;
      const titulo = caja.querySelector("p");
      if (q.imgAsset) {
        titulo.insertAdjacentHTML(
          "afterend",
          `<img class="q-image" src="${D.assets[q.imgAsset]}" alt="${esc(q.imgAlt || "Ilustración de la pregunta")}">`,
        );
      }
      if (q.kind === "initial") {
        titulo.insertAdjacentHTML(
          "afterend",
          `<div class="initial-art" role="img" aria-label="${esc(q.imgAlt)}"><span aria-hidden="true">${q.img}</span></div>
           <div class="audiobar"><button type="button" onclick="speak(${JSON.stringify(q.speak).replace(/"/g, "&quot;")})">🔊 Escuchar la palabra</button><button type="button" class="light" onclick="speak(${JSON.stringify(q.speak).replace(/"/g, "&quot;")})">↻ Repetir</button></div>
           <details class="help-alt"><summary>Otra ayuda de práctica</summary><p class="muted">Si no puedes escuchar, mira las tarjetas de arriba: relaciona la imagen con la tarjeta y fíjate en su primera letra.</p></details>`,
        );
      }
      if (q.kind === "letter-name") {
        const t = JSON.stringify(ttsDe(q.speak)).replace(/"/g, "&quot;");
        titulo.insertAdjacentHTML(
          "afterend",
          `<div class="audiobar"><button type="button" onclick="speak(${t})">🔊 Escuchar la letra</button><button type="button" class="light" onclick="speak(${t})">↻ Repetir</button></div>`,
        );
      }
      if (q.kind === "listen") {
        const t = JSON.stringify(ttsDe(q.speak)).replace(/"/g, "&quot;");
        titulo.insertAdjacentHTML(
          "afterend",
          `<div class="audiobar"><button type="button" onclick="speak(${t})">🔊 Escuchar</button><button type="button" class="light" onclick="speak(${t})">↻ Repetir</button></div>`,
        );
        caja.querySelectorAll(".option").forEach((b, k) => {
          b.classList.add("emoji-option");
          b.setAttribute("aria-label", (q.optLabels && q.optLabels[k]) || b.textContent);
        });
      }
    });
  }

  // Tras responder, una pregunta de letra inicial muestra la palabra y resalta su inicial.
  const pintarOriginal = paintAnswer;
  paintAnswer = function (j, k) {
    pintarOriginal(j, k);
    const q = D.pages[idx].qs[j];
    if (q && q.kind === "initial") {
      const f = document.getElementById("f" + j);
      const w = q.reveal;
      const hit = `<b class="hit">${esc(w[0])}</b>${esc(w.slice(1))}`;
      f.insertAdjacentHTML(
        "beforeend",
        `<div class="reveal-word">La palabra es <span lang="en">${hit}</span> — empieza con <b>${esc(q.initial.toUpperCase())}</b>.</div>`,
      );
    }
  };

  // —— El equipo: se presenta antes de cualquier pregunta que pida reconocerlo ———————
  function equipoHTML() {
    return `<section class="team" aria-labelledby="teamTitle"><h3 id="teamTitle">Meet the team · Conoce al equipo</h3><div class="team-grid">${D.team
      .map(
        (m, n) =>
          `<article class="team-card"><img src="${rostro(m.who)}" alt="${esc(m.nombre)}, ${esc(m.rol.toLowerCase())}"><h4>${esc(m.nombre)}</h4><small>${esc(m.rol)}</small><button type="button" onclick="speak(D.team[${n}].tts)" aria-label="Escuchar a ${esc(m.nombre)}">🔊 Escuchar</button><details><summary>Transcripción</summary><p lang="en">${esc(m.tts)}</p><p class="muted">${esc(m.es)}</p></details></article>`,
      )
      .join("")}</div></section>`;
  }

  // —— Clima y ropa (página 20) ————————————————————————————————————————————————
  function climaRopaHTML(p) {
    return p.weatherwear
      .map(
        (w, n) =>
          `<section class="ww-weather" aria-labelledby="ww${n}"><h4 id="ww${n}"><span aria-hidden="true">${w.icono}</span> ${esc(w.frase)}</h4><p class="muted">${esc(w.es)}</p>
          <button type="button" onclick="speak(${JSON.stringify(w.frase).replace(/"/g, "&quot;")})">🔊 ${esc(w.frase)}</button>
          ${w.palabras ? `<div class="ww-items">${w.palabras.map((it) => itemRopa(it)).join("")}</div>` : ""}
          <p><b>${esc(w.encabezado)}</b></p>
          <div class="ww-items">${w.items.map((it) => itemRopa(it)).join("")}</div></section>`,
      )
      .join("");
  }
  function itemRopa(it) {
    return `<button type="button" class="ww-item" onclick="speak(${JSON.stringify(it[3]).replace(/"/g, "&quot;")})" aria-label="${esc(it[1])}: ${esc(it[2])}"><span class="em" aria-hidden="true">${it[0]}</span><b lang="en">${esc(it[1])}</b><small>${esc(it[2])}</small><small lang="en">“${esc(it[3])}”</small></button>`;
  }

  // —— Canto corto (página 15) ——————————————————————————————————————————————————
  function cantoHTML(c) {
    return `<section class="activity" id="chant"><h3>${esc(c.titulo)}</h3><p class="muted">${esc(c.nota)}</p><ol class="dialog">${c.lines
      .map(
        (l, n) =>
          `<li class="line" id="chantLine${n}"><img class="face" src="${rostro(l.who)}" alt="${nombreDe(l.who)}"><div><b>${nombreDe(l.who)}</b><p lang="en">${esc(l.text)}</p><small class="muted">${esc(l.es)}</small></div><button type="button" onclick="speak(D.pages[14].chant.lines[${n}].text)" aria-label="Escuchar: ${esc(l.text)}">🔊</button></li>`,
      )
      .join(
        "",
      )}</ol><div class="scenebar"><button type="button" onclick="LGSChant.todo()">▶ Escuchar el canto</button><button type="button" class="light" onclick="stopAudio()">■ Detener</button></div></section>`;
  }
  window.LGSChant = {
    todo() {
      const c = D.pages[14].chant;
      decirEnSerie(
        c.lines.map((l) => l.text),
        (n) => {
          document
            .querySelectorAll("#chant .line")
            .forEach((e, k) => e.classList.toggle("speaking", k === n));
        },
        () =>
          document.querySelectorAll("#chant .line").forEach((e) => e.classList.remove("speaking")),
      );
    },
  };

  // —— Cada página: lo nuevo se pinta DESPUÉS de lo que ya dibuja el libro ——————————
  const paginaOriginal = openPage;
  openPage = function (i) {
    paginaOriginal(i);
    if (!Number.isInteger(i) || i < 0 || i >= D.pages.length || idx !== i) return;
    const p = D.pages[i];
    if (!document.querySelector(".content")) return; // la unidad estaba cerrada
    // Las tarjetas dicen el texto de audio (alfabeto, palabras sueltas, frases).
    document
      .querySelectorAll(".cards .vocab")
      .forEach((b, j) => b.setAttribute("onclick", `speakCard(${i},${j})`));
    const quiz = document.querySelector(".quiz");
    if (p.team && quiz) quiz.insertAdjacentHTML("beforebegin", equipoHTML());
    if (p.weatherwear && quiz)
      quiz.insertAdjacentHTML(
        "beforebegin",
        `<section class="ww"><h3>Weather and clothes · Tiempo y ropa</h3>${climaRopaHTML(p)}</section>`,
      );
    if (p.chant && quiz) quiz.insertAdjacentHTML("beforebegin", cantoHTML(p.chant));
    // Say it!: el alfabeto se dice letra por letra, con el nombre de cada una en inglés.
    if (p.sayLetters) {
      const boton = document.querySelector(".oral button");
      if (boton) {
        boton.textContent = "Escuchar modelo (A–Z)";
        boton.setAttribute(
          "onclick",
          `LGSAudio.serie(D.pages[${i}].sayLetters.map((L)=>D.tts[L]))`,
        );
      }
    }
    decorarPreguntas(i);
  };

  // —— Story Time: una imagen y diálogos cortos, con quién habla ————————————————————
  window.StoryTime = {
    decir(u, n) {
      speak(D.units[u].dialog[n].text);
    },
    todo(u) {
      const lineas = D.units[u].dialog;
      decirEnSerie(
        lineas.map((l) => l.text),
        (n) =>
          document
            .querySelectorAll("#storyTime .line")
            .forEach((e, k) => e.classList.toggle("speaking", k === n)),
        () =>
          document
            .querySelectorAll("#storyTime .line")
            .forEach((e) => e.classList.remove("speaking")),
      );
    },
  };

  function historiaHTML(u) {
    const unit = D.units[u];
    return `<section class="section story" id="storyTime" aria-labelledby="storyTitle"><h3 id="storyTitle">Story time · Historia corta</h3>
      <figure class="story-art"><img src="${D.assets[u === 0 ? "hero" : unit.image]}" alt="Ilustración de la historia: ${esc(unit.place)}"></figure>
      <ol class="dialog">${unit.dialog
        .map(
          (l, n) =>
            `<li class="line" id="storyLine${n}"><img class="face" src="${rostro(l.who)}" alt="${nombreDe(l.who)}"><div><b>${nombreDe(l.who)}</b><p lang="en">${esc(l.text)}</p></div><button type="button" onclick="StoryTime.decir(${u},${n})" aria-label="Escuchar a ${nombreDe(l.who)}: ${esc(l.text)}">🔊</button></li>`,
        )
        .join("")}</ol>
      <div class="scenebar"><button type="button" onclick="StoryTime.todo(${u})">▶ Escuchar la historia</button><button type="button" class="light" onclick="stopAudio()">■ Detener</button></div>
      <details><summary>Transcripción y apoyo en español</summary><ul>${unit.dialog.map((l) => `<li><b>${nombreDe(l.who)}:</b> <span lang="en">${esc(l.text)}</span> — ${esc(l.es)}</li>`).join("")}</ul></details></section>`;
  }

  const introOriginal = unitIntro;
  unitIntro = function (u) {
    introOriginal(u);
    const unit = D.units[u];
    if (!unit || !unit.dialog || !document.getElementById("scene")) return;
    const vieja = document.getElementById("scene").closest("section");
    if (vieja) vieja.outerHTML = historiaHTML(u);
    // La narración larga de arriba ("Listen to the story") sobra: la historia está en los diálogos.
    const encabezado = Array.from(document.querySelectorAll("#app h3")).find(
      (h) => h.textContent.trim() === "Listen to the story",
    );
    if (encabezado) {
      const parrafo = encabezado.nextElementSibling;
      const boton = parrafo && parrafo.nextElementSibling;
      if (boton && boton.tagName === "BUTTON") boton.remove();
      if (parrafo && parrafo.tagName === "P") parrafo.remove();
      encabezado.textContent = "Mira y escucha la historia";
      encabezado.insertAdjacentHTML(
        "afterend",
        `<p>Abajo, ${nombreDe(unit.dialog[0].who)} y sus amigos hablan. Toca 🔊 en cada frase o escucha toda la historia.</p>`,
      );
    }
  };
})();
