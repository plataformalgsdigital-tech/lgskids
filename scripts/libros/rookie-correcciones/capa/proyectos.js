/* eslint-disable */
/*
 * CAPA DE CORRECCIONES · JUNIOR Rookie (parte 3: avanzar mientras el advisor revisa).
 *
 * - Siguiente unidad: se habilita con evaluación aprobada + juego completo + proyecto ENTREGADO
 *   (no hace falta que ya esté aprobado). Si el advisor pide cambios, la siguiente unidad sigue
 *   abierta: el avance ya obtenido no se borra.
 * - El souvenir, el premio final y el passport NO cambian: siguen exigiendo la aprobación del
 *   advisor (esa regla vive en `complete`, que aquí no se toca).
 * - "¡Proyecto enviado!" solo se dice cuando la plataforma confirmó que lo registró. Si el
 *   servidor lo rechaza o no responde, se dice tal cual y el texto no se pierde.
 */
(function () {
  "use strict";
  const LP = window.LGSProjects;
  if (!LP) return;

  const MAXIMO_ESPERA_MS = 25000;
  const enCurso = new Set(); // unidades con un envío esperando confirmación (anti doble clic)

  /** ¿Puede pasar a la unidad siguiente? Cumple lo académico y entregó su proyecto. */
  function avanzo(k) {
    return passed(k) && !!progress.games[k] && LP.entries(k).length > 0;
  }

  const lockOriginal = unitLockMessage;
  unitLockMessage = function () {
    if (guideAuthorization !== null) return lockOriginal();
    return "Antes aprueba la evaluación, completa el juego y entrega el proyecto de la unidad anterior";
  };

  allowed = function (u) {
    if (guideAuthorization !== null) return u === 0 || guideAuthorization.has(u);
    return u <= 1 || Array.from({ length: u - 1 }, (_, i) => i + 1).every(avanzo);
  };

  /** Lo que falta para la unidad siguiente, dicho claro (null si ya está habilitada). */
  function faltaParaSiguiente(u) {
    if (u >= 4 || allowed(u + 1)) return null;
    if (guideAuthorization !== null) return "Tu guía abrirá la siguiente unidad en clase.";
    const falta = [];
    if (!passed(u)) falta.push("aprobar la evaluación");
    if (!progress.games[u]) falta.push("completar el juego");
    if (LP.entries(u).length === 0) falta.push("entregar el proyecto");
    return falta.length
      ? "Para pasar a la siguiente unidad falta: " + falta.join(", ") + "."
      : null;
  }

  function botonSiguiente(u) {
    if (u >= 4) return "";
    if (allowed(u + 1)) {
      return `<button type="button" class="gold" onclick="unitIntro(${u + 1})">Siguiente unidad →</button>`;
    }
    const f = faltaParaSiguiente(u);
    return f
      ? `<p class="muted" role="status">${esc(f)}</p><button type="button" class="light" onclick="closure(${u})">Ir a completar lo que falta</button>`
      : "";
  }

  // —— Cierre de unidad: el botón "Siguiente unidad" aparece sin esperar la aprobación ——————
  const cierreOriginal = closure;
  closure = function (u) {
    const r = cierreOriginal(u);
    if (!allowed(u) || u >= 4) return r;
    if (complete(u)) return r; // ya cerrada: el cierre trae su propio "Continuar viaje"
    if (LP.entries(u).length === 0) return r;
    const hay = document.getElementById("lgsSiguiente");
    if (hay) hay.remove();
    document
      .getElementById("app")
      .insertAdjacentHTML(
        "beforeend",
        `<section class="lgs-aviso-envio" id="lgsSiguiente"><p><strong>Tu proyecto está en revisión.</strong> Mientras tu advisor lo revisa, puedes continuar. El souvenir se entrega cuando el proyecto esté aprobado.</p>${botonSiguiente(u)}</section>`,
      );
    return r;
  };

  // —— Envío de un proyecto ————————————————————————————————————————————————————
  function aviso(clase, html) {
    let caja = document.getElementById("lgsEnvioAviso");
    if (!caja) {
      const estado = document.getElementById("lgsProjectStatus");
      caja = document.createElement("div");
      caja.id = "lgsEnvioAviso";
      caja.setAttribute("role", "status");
      caja.setAttribute("aria-live", "polite");
      if (estado) estado.insertAdjacentElement("afterend", caja);
      else document.getElementById("app").insertAdjacentElement("afterbegin", caja);
    }
    caja.className = "lgs-aviso-envio " + clase;
    caja.innerHTML = html;
  }

  function leerRechazo(id) {
    try {
      const s = JSON.parse(localStorage.getItem("lgs-rookie-projects-v1"));
      return (
        (s && Array.isArray(s.rejected) ? s.rejected : []).find(
          (r) => r && r.submission_id === id,
        ) || null
      );
    } catch (e) {
      return null;
    }
  }

  function esperarConfirmacion(u, id) {
    const t0 = Date.now();
    aviso(
      "",
      "⏳ <strong>Enviando tu proyecto…</strong> Espera la confirmación: no cierres esta ventana.",
    );
    (function sondear() {
      const e = LP.entries(u).find((x) => x.submission_id === id);
      if (e && e.received_at) {
        enCurso.delete(u);
        LP.open(u);
        aviso(
          "ok",
          `<p><strong>¡Proyecto enviado!</strong> Tu advisor lo revisará. Mientras tanto, puedes continuar con la siguiente unidad.</p>${botonSiguiente(u)}`,
        );
        return;
      }
      if (!e) {
        // La plataforma devolvió sus entregas registradas y esta no está: no la aceptó.
        const r = leerRechazo(id);
        enCurso.delete(u);
        LP.open(u);
        aviso(
          "mal",
          `<p><strong>No pudimos registrar tu entrega.</strong> ${esc((r && r.reason) || "La plataforma no la aceptó.")} Tu texto sigue guardado como borrador: puedes revisarlo y volver a enviarlo.</p>`,
        );
        return;
      }
      if (Date.now() - t0 > MAXIMO_ESPERA_MS) {
        enCurso.delete(u);
        LP.open(u);
        aviso(
          "mal",
          `<p><strong>Todavía no recibimos la confirmación.</strong> Tu proyecto quedó guardado en este equipo, pero aún no sabemos si llegó a tu advisor. Mantén abierta la ventana de la plataforma y pulsa «Actualizar revisión» en un momento.</p>`,
        );
        return;
      }
      setTimeout(sondear, 1000);
    })();
  }

  const enviarBase = LP.send;
  LP.send = function (u) {
    if (enCurso.has(u)) return; // doble clic: ya hay un envío en marcha
    const boton = document.querySelector('button[onclick="LGSProjects.send(' + u + ')"]');
    if (boton) boton.disabled = true;
    enCurso.add(u);
    const id = enviarBase(u);
    if (!id) {
      // No se pudo entregar (falta texto, límite, etc.): el mensaje ya lo mostró el libro.
      enCurso.delete(u);
      if (boton) boton.disabled = false;
      return;
    }
    esperarConfirmacion(u, id);
  };

  home();
})();
