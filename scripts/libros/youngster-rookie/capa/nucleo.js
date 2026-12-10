/* eslint-disable */
/*
 * NÚCLEO · YOUNGSTER Rookie: reglas puras (sin DOM). El libro las usa tal cual y
 * `verificar.mjs` las prueba cargando este mismo archivo.
 */
var LGSNucleo = (function () {
  "use strict";
  var INTENTOS_BASE = 3;
  var ENTREGAS_BASE = 3;
  var CLAVE_VIEJA = "LGS_YOUNGSTER_ROOKIE_V1";

  /** Claves de almacenamiento. En la plataforma (hay identidad) son las del contrato. */
  function claves(conIdentidad) {
    var p = conIdentidad ? "lgs-rookie" : "lgs-youngster-rookie";
    return {
      estado: p + "-v1",
      evaluaciones: p + "-assessments-v2",
      proyectos: p + "-projects-v1",
      revisiones: p + "-project-reviews-v1",
    };
  }

  function vacio(owner) {
    return {
      v: 2,
      course: "YOUNGSTER",
      level: "Rookie",
      owner: owner || "",
      name: "",
      rate: 0.95,
      micro: {},
      items: {},
      notes: {},
      listen: {},
      games: {},
      evals: {},
      awards: {},
      drafts: {},
    };
  }

  function objeto(x) {
    return x && typeof x === "object" && !Array.isArray(x) ? x : {};
  }

  /** Estado guardado válido, o null. */
  function leerEstado(x) {
    if (!x || x.v !== 2 || x.course !== "YOUNGSTER") return null;
    var s = vacio(x.owner);
    for (var k in s) {
      if (k === "v" || k === "course" || k === "level") continue;
      if (typeof s[k] === "object") s[k] = objeto(x[k]);
      else if (typeof x[k] === typeof s[k]) s[k] = x[k];
    }
    return s;
  }

  /**
   * Del avance anterior (indexado por POSICIÓN de la lección) al nuevo (por id estable).
   * `idsOriginales` es el orden que tenían las 30 microlecciones en el libro anterior.
   * No se atribuye a nadie: queda en el mismo navegador, y el original no se borra.
   */
  function migrarV1(viejo, idsOriginales, owner) {
    if (!viejo || viejo.version !== 1 || viejo.course !== "YOUNGSTER_ROOKIE") return null;
    var s = vacio(owner);
    s.name = typeof viejo.name === "string" ? viejo.name : "";
    var lecciones = objeto(viejo.lessons);
    for (var i in lecciones) {
      var id = idsOriginales[Number(i)];
      if (!id) continue;
      var l = lecciones[i] || {};
      s.micro[id] = { quiz: objeto(l.quiz), gaps: objeto(l.gaps), order: l.order === true };
    }
    var notas = objeto(viejo.notes);
    for (var n in notas) {
      var m = /^lesson(\d+)$/.exec(n);
      var o = /^listen(\d)-(\d+)$/.exec(n);
      if (m && idsOriginales[Number(m[1])])
        s.notes["micro:" + idsOriginales[Number(m[1])]] = String(notas[n]);
      else if (o) s.listen[o[1] + "-" + o[2]] = String(notas[n]);
    }
    s.games = objeto(viejo.games);
    s.awards = objeto(viejo.awards);
    var intentos = objeto(viejo.attempts);
    for (var u in intentos) {
      if (!Array.isArray(intentos[u])) continue;
      s.evals[u] = intentos[u].map(function (a, k) {
        return {
          attempt_id: "v1:" + u + ":" + (k + 1) + ":" + (a.date || ""),
          attempt: k + 1,
          version: a.version || "",
          score_percent: Number(a.score) || 0,
          passed: Number(a.score) >= 80,
          submitted_at: a.date || "",
        };
      });
    }
    return s;
  }

  /** Une dos historiales de intentos por id: nunca se pierde ni se duplica uno. */
  function unirIntentos(a, b) {
    var salida = {},
      claveDe = {};
    [objeto(a), objeto(b)].forEach(function (fuente) {
      for (var k in fuente) {
        if (!Array.isArray(fuente[k])) continue;
        salida[k] = salida[k] || [];
        claveDe[k] = claveDe[k] || {};
        fuente[k].forEach(function (x) {
          if (!x || !x.attempt_id || claveDe[k][x.attempt_id]) return;
          claveDe[k][x.attempt_id] = true;
          salida[k].push(x);
        });
      }
    });
    return salida;
  }

  /** Lo que la plataforma lee: intentos, juegos y premios. */
  function espejo(s) {
    var juegos = {},
      premios = {};
    for (var u in s.games) if (s.games[u]) juegos[u] = { completed: true };
    for (var p in s.awards) if (s.awards[p]) premios[p] = { delivered: true };
    return {
      v: 2,
      course: "YOUNGSTER",
      level: "Rookie",
      attempts: s.evals,
      games: juegos,
      rewards: premios,
    };
  }

  function intentos(s, clave) {
    return Array.isArray(s.evals[clave]) ? s.evals[clave] : [];
  }
  function limiteIntentos(permisos, clave) {
    var n = Number(objeto(permisos)[clave]) || 0;
    return Math.max(INTENTOS_BASE, n);
  }
  function puedeIntentar(s, clave, permisos) {
    return intentos(s, clave).length < limiteIntentos(permisos, clave);
  }
  function aprobo(s, clave, umbral) {
    return intentos(s, clave).some(function (a) {
      return a.score_percent >= umbral;
    });
  }

  /** Registra un intento TERMINADO. Devuelve null si ya no quedan. */
  function registrarIntento(s, clave, datos, permisos, ahora) {
    if (!puedeIntentar(s, clave, permisos)) return null;
    var n = intentos(s, clave).length + 1;
    var intento = {
      attempt_id: clave + ":" + n + ":" + ahora,
      attempt: n,
      version: datos.version,
      score_percent: datos.score,
      passed: datos.passed,
      submitted_at: ahora,
    };
    s.evals[clave] = intentos(s, clave).concat([intento]);
    return intento;
  }

  // ── Proyectos ────────────────────────────────────────────────────────────
  function entradas(proyectos, u) {
    return ((proyectos && proyectos.submissions) || [])
      .filter(function (e) {
        return e.unit === u;
      })
      .sort(function (a, b) {
        return a.attempt - b.attempt;
      });
  }
  function ultimaRevision(revisiones, id) {
    var r = ((revisiones && revisiones.reviews) || []).filter(function (x) {
      return x.submission_id === id;
    });
    return r.length ? r[r.length - 1] : null;
  }
  function revisionAprueba(r) {
    return (
      !!r &&
      r.decision === "approved" &&
      Array.isArray(r.scores) &&
      r.scores.length === 4 &&
      r.scores.every(function (n) {
        return n >= 1 && n <= 2;
      }) &&
      r.scores.reduce(function (a, b) {
        return a + b;
      }, 0) >= 6
    );
  }
  function limiteEntregas(revisiones, u) {
    return ((revisiones && revisiones.grants) || []).reduce(function (m, g) {
      return g.unit === u ? Math.max(m, Number(g.max_submissions) || 0) : m;
    }, ENTREGAS_BASE);
  }
  /**
   * sin_entrega · enviando (el navegador la guardó; la plataforma no la ha confirmado) ·
   * en_revision (confirmada) · cambios · aprobado
   */
  function estadoProyecto(proyectos, revisiones, u) {
    var e = entradas(proyectos, u);
    if (
      e.some(function (x) {
        return revisionAprueba(ultimaRevision(revisiones, x.submission_id));
      })
    )
      return "aprobado";
    if (!e.length) return "sin_entrega";
    var ultima = e[e.length - 1];
    var r = ultimaRevision(revisiones, ultima.submission_id);
    if (r) return "cambios";
    return ultima.received_at ? "en_revision" : "enviando";
  }
  /** ¿La plataforma recibió al menos una entrega de la unidad? (no basta guardarla aquí). */
  function proyectoEntregado(proyectos, revisiones, u) {
    return entradas(proyectos, u).some(function (x) {
      return !!x.received_at || !!ultimaRevision(revisiones, x.submission_id);
    });
  }
  function puedeEntregar(proyectos, revisiones, u) {
    var estado = estadoProyecto(proyectos, revisiones, u);
    if (estado === "aprobado" || estado === "enviando" || estado === "en_revision") return false;
    return entradas(proyectos, u).length < limiteEntregas(revisiones, u);
  }

  // ── Avance y permisos ───────────────────────────────────────────────────
  function norm(s) {
    return String(s == null ? "" : s)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .replace(/[’‘]/g, "'")
      .replace(/[.!?,]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }
  function microHecha(def, s) {
    var e = s.micro[def.id];
    if (!e) return false;
    return (
      def.qs.every(function (_, j) {
        return e.quiz[j];
      }) &&
      def.gap.every(function (_, j) {
        return e.gaps[j];
      }) &&
      e.order === true
    );
  }
  var CON_ITEMS = { choose: 1, write: 1, unscramble: 1, order: 1, sort: 1 };
  /** null = bloque de enseñanza: no cuenta para completar. */
  function bloqueHecho(b, s, micros) {
    if (b.t === "micro") return microHecha(micros[b.ref], s);
    if (CON_ITEMS[b.t])
      return b.items.every(function (i) {
        return s.items[i.id];
      });
    if (b.t === "match" || b.t === "mapa" || b.t === "decorar") return !!s.items[b.id];
    if (b.t === "termometro")
      return b.retos.every(function (_, i) {
        return s.items[b.id + "." + i];
      });
    if (b.t === "vestir")
      return b.escenarios.every(function (e) {
        return s.items[b.id + "." + e.id];
      });
    return null;
  }
  function avanceClase(c, s, micros) {
    var total = 0,
      hechos = 0;
    c.blocks.forEach(function (b) {
      var r = bloqueHecho(b, s, micros);
      if (r === null) return;
      total++;
      if (r) hechos++;
    });
    return { total: total, hechos: hechos, completa: total > 0 && hechos === total };
  }
  function vestidoValido(escenario, elegidas) {
    return (
      escenario.requeridos.every(function (g) {
        return g.some(function (p) {
          return elegidas.indexOf(p) >= 0;
        });
      }) &&
      !escenario.evitar.some(function (p) {
        return elegidas.indexOf(p) >= 0;
      })
    );
  }
  /**
   * ¿Está abierta la unidad? La autorización del guía manda. Sin ella (archivo suelto o libro
   * sin permisos) se avanza con práctica + juego + evaluación + proyecto ENTREGADO (si hay
   * plataforma), sin esperar la revisión. Un premio ya ganado también cuenta como avanzado.
   */
  function permitido(u, ctx) {
    if (u === 0) return true;
    if (ctx.autorizacion !== null) return ctx.autorizacion.indexOf(u) >= 0;
    for (var k = 1; k < u; k++) if (!avanzo(k, ctx)) return false;
    return true;
  }
  function avanzo(k, ctx) {
    if (ctx.estado.awards[k]) return true;
    return faltantes(k, ctx).length === 0;
  }
  /** Qué falta para pasar a la unidad siguiente (aprobar el proyecto NO está en la lista). */
  function faltantes(k, ctx) {
    var f = [];
    if (!ctx.practicaHecha(k)) f.push("practica");
    if (!ctx.estado.games[k]) f.push("juego");
    if (!aprobo(ctx.estado, String(k), ctx.umbral)) f.push("evaluacion");
    if (ctx.conIdentidad && !proyectoEntregado(ctx.proyectos, ctx.revisiones, k))
      f.push("proyecto");
    return f;
  }
  /** El premio exige además que el advisor APRUEBE el proyecto. */
  function puedeReclamar(k, ctx) {
    return (
      ctx.practicaHecha(k) &&
      !!ctx.estado.games[k] &&
      aprobo(ctx.estado, String(k), ctx.umbral) &&
      ctx.conIdentidad &&
      estadoProyecto(ctx.proyectos, ctx.revisiones, k) === "aprobado"
    );
  }

  return {
    CLAVE_VIEJA: CLAVE_VIEJA,
    INTENTOS_BASE: INTENTOS_BASE,
    ENTREGAS_BASE: ENTREGAS_BASE,
    claves: claves,
    vacio: vacio,
    leerEstado: leerEstado,
    migrarV1: migrarV1,
    unirIntentos: unirIntentos,
    espejo: espejo,
    intentos: intentos,
    limiteIntentos: limiteIntentos,
    puedeIntentar: puedeIntentar,
    aprobo: aprobo,
    registrarIntento: registrarIntento,
    entradas: entradas,
    ultimaRevision: ultimaRevision,
    limiteEntregas: limiteEntregas,
    estadoProyecto: estadoProyecto,
    proyectoEntregado: proyectoEntregado,
    puedeEntregar: puedeEntregar,
    norm: norm,
    microHecha: microHecha,
    bloqueHecho: bloqueHecho,
    avanceClase: avanceClase,
    vestidoValido: vestidoValido,
    permitido: permitido,
    faltantes: faltantes,
    puedeReclamar: puedeReclamar,
  };
})();
