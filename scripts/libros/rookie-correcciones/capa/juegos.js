/*
 * CAPA DE CORRECCIONES · JUNIOR Rookie (parte 2: juegos).
 *
 * Los cuatro juegos de cierre (faro, cajas, maletas, brújula) pasan a la dinámica secuencial de
 * la unidad 2: UNA pregunta visible a la vez, "Pregunta X de Y", retroalimentación breve,
 * botón «Continuar» y un resumen al final. El avance se guarda en el mismo borrador de siempre
 * (`progress.gameDrafts`), así que recargar no lo pierde.
 *
 * Los juegos son PRÁCTICA: no leen ni tocan `progress.attempts` (las evaluaciones). Lo único que
 * cuentan aparte son las veces que se jugó (`progress.practice`).
 */
(function () {
  "use strict";

  const MALETAS = ["DAY", "NIGHT", "WEATHER", "EQUIPMENT"];
  const ICONOS_MALETA = ["dayicon", "nighticon", "weathericon", "equipmenticon"];
  const FINAL = {
    1: "¡Abriste el faro!",
    2: "¡Encontraste la caja pequeña con la letra C!",
    3: "¡Las maletas están listas!",
    4: "¡Expedición completa!",
  };
  const PREMIO_TEXTO = {
    1: "Recibir mi souvenir",
    2: "Recibir mi medallón",
    3: "Recibir mi souvenir",
    4: "Ganar la Brújula Rookie",
  };

  /** Los pasos de cada juego, a partir de los datos que ya trae el libro. */
  function pasos(u) {
    if (u === 1) {
      return codeDoors.map((q, j) => ({
        titulo: `Puerta ${j + 1}`,
        enunciado: q[0],
        opciones: q[1].map((o, k) => ({
          etiqueta: q[3][k] + " · " + o,
          clave: GAME_CLUES[1][j][k],
        })),
        correcta: q[2],
        ficha: q[3][q[2]],
        explicacion: `Esa es la puerta: ${q[1][q[2]]}`,
      }));
    }
    if (u === 2) {
      return trail.map((q, j) => ({
        titulo: `Pista ${j + 1}`,
        enunciado: q[0],
        opciones: q[1].map((o, k) => ({ etiqueta: o, clave: GAME_CLUES[2][j][k] })),
        correcta: q[2],
        explicacion: `Es ${q[1][q[2]]}`,
      }));
    }
    if (u === 3) {
      return luggage.map((q, j) => ({
        titulo: `Tarjeta ${j + 1}`,
        enunciado: q[0],
        escena: LUGGAGE_SCENES[j],
        opciones: MALETAS.map((v, k) => ({ etiqueta: v, clave: ICONOS_MALETA[k] })),
        correcta: MALETAS.indexOf(q[1]),
        explicacion: `«${q[0]}» va en la maleta ${q[1]}`,
      }));
    }
    return expedition.map((q, j) => ({
      titulo: `Estación ${j + 1} · ${q[0]}`,
      enunciado: q[1],
      opciones: q[2].map((o, k) => ({ etiqueta: o, clave: GAME_CLUES[4][j][k] })),
      correcta: q[3],
      explicacion: `La respuesta es ${q[2][q[3]]}`,
    }));
  }

  function borrador(u) {
    const d = gameDraft(u);
    d.first = d.first || {};
    d.tries = d.tries || {};
    if (!progress.practice) progress.practice = {};
    return d;
  }

  validGame = function (u) {
    return borrador(u).step >= pasos(u).length;
  };

  renderGame = function (u) {
    if (guideAuthorization !== null && !allowed(u)) return denyUnit(u);
    const el = document.getElementById("gateGame");
    if (!el) return;
    const d = borrador(u);
    const lista = pasos(u);
    const n = lista.length;
    const cadena = `<div class="combination-icons" aria-hidden="true">${lista
      .map((p, j) => safeToken(p.ficha !== undefined ? p.ficha : j + 1, j < d.step))
      .join("")}</div>`;

    if (d.step >= n) {
      const aPrimera = lista.filter((p, j) => d.first[j] === true).length;
      el.innerHTML = `${cadena}<section class="gametile station" aria-live="polite"><h3>${FINAL[u]}</h3>
        <p>Resumen: acertaste <strong>${aPrimera} de ${n}</strong> a la primera.</p>
        <ul class="game-summary">${lista.map((p, j) => `<li>${d.first[j] === true ? "✓" : "↻"} ${esc(p.titulo)} — ${esc(p.explicacion)}</li>`).join("")}</ul>
        <p class="muted">Los juegos son práctica: no gastan tus intentos de evaluación.</p>
        <button class="gold" onclick="finishGame(${u})">${PREMIO_TEXTO[u]}</button>
        <button class="light" onclick="gameRestart(${u})">Jugar otra vez</button></section>`;
      return;
    }

    const p = lista[d.step];
    const resp = d.pending && d.pending.paso === d.step ? d.pending : null;
    const acierto = resp && resp.ok;
    let retro = "";
    if (resp) {
      retro = acierto
        ? `<div class="gamefeedback correct" role="status"><strong>✓ ¡Bien!</strong> ${esc(p.explicacion)}.</div><button class="gold" onclick="gameNext(${u})">${d.step + 1 >= n ? "Ver resumen" : "Continuar"} →</button>`
        : `<div class="gamefeedback incorrect" role="status"><strong>↻ Casi.</strong> Mira otra vez la imagen y prueba con otra opción.</div>`;
    }
    el.innerHTML = `${n > 0 ? "" : ""}${u === 4 ? `<img class="maphero" src="${D.assets.map}" alt="Ruta de la expedición final">` : ""}${cadena}
      <div class="gametile ${acierto ? "completed" : ""}">
        <div class="eyebrow">Pregunta ${d.step + 1} de ${n}</div>
        <h3>${esc(p.titulo)}</h3>
        <p>${esc(p.enunciado)}</p>
        ${p.escena ? clueImage(p.escena) : ""}
        <div class="visual-options">${p.opciones
          .map((o, k) =>
            clueButton(o.etiqueta, o.clave, `gameChoose(${u},${k})`, resp && resp.k === k).replace(
              "<button ",
              acierto ? "<button disabled " : "<button ",
            ),
          )
          .join("")}</div>
        <div id="gameFeedback" aria-live="polite">${retro}</div>
      </div>`;
  };

  window.gameChoose = function (u, k) {
    if (guideAuthorization !== null && !allowed(u)) return denyUnit(u);
    const d = borrador(u);
    const lista = pasos(u);
    if (d.step >= lista.length) return;
    if (d.pending && d.pending.paso === d.step && d.pending.ok) return; // ya acertó: toca «Continuar»
    const ok = k === lista[d.step].correcta;
    d.tries[d.step] = (d.tries[d.step] || 0) + 1;
    if (d.first[d.step] === undefined) d.first[d.step] = ok;
    d.pending = { paso: d.step, k, ok };
    persist();
    renderGame(u);
    playGameEffect(ok);
  };

  window.gameNext = function (u) {
    const d = borrador(u);
    if (!(d.pending && d.pending.ok)) return;
    d.step++;
    d.pending = null;
    persist();
    renderGame(u);
    const t = document.querySelector("#gateGame");
    if (t && t.scrollIntoView) t.scrollIntoView({ block: "start" });
  };

  window.gameRestart = function (u) {
    const d = borrador(u);
    d.step = 0;
    d.pending = null;
    d.first = {};
    d.tries = {};
    d.choices = {};
    const pr = progress.practice[u] || { plays: 0 };
    pr.plays += 1;
    pr.last_at = closeTime();
    progress.practice[u] = pr;
    persist();
    renderGame(u);
  };

  // Primera vez que se abre el juego de la unidad: cuenta como una práctica.
  const abrirJuego = playGateGame;
  playGateGame = function (u) {
    abrirJuego(u);
    const d = borrador(u);
    if (!progress.practice[u]) {
      progress.practice[u] = { plays: 1, last_at: closeTime() };
      persist();
    }
    return d;
  };

  const css = document.createElement("style");
  css.textContent =
    ".game-summary{padding-left:1.2rem}.gamefeedback.correct{color:#1b5e20}.gamefeedback.incorrect{color:#8a1f2b}";
  document.head.appendChild(css);
})();
