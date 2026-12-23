"use client";

import { useEffect, useState } from "react";
import { apiFetch } from "./api-fetch";

/**
 * Barra con el texto que se desplaza (como el ticker de LGS y MOSAICO). Lee el
 * mensaje vigente de `/api/ticker`; si está apagado o vacío, no dibuja nada.
 * Se detiene al pasar el cursor y, con "reducir movimiento", queda quieto.
 */

type Vigente = { texto: string; color: string };

/** Pixeles por segundo: la duración crece con el largo para que lea igual de rápido. */
const VELOCIDAD = 60;

export function BarraTicker({ texto, color }: Vigente) {
  // ~8 px por carácter a 0.95rem; el recorrido es ancho de la pantalla + texto.
  const duracion = Math.max(15, Math.round((texto.length * 8 + 1200) / VELOCIDAD));
  return (
    <div
      role="marquee"
      aria-label="Aviso"
      className="lgs-ticker"
      style={{ display: "flex", alignItems: "stretch", background: "#111827", overflow: "hidden" }}
    >
      <style>{`
        .lgs-ticker-pista { display: inline-block; white-space: nowrap; padding-left: 100%;
          animation: lgs-ticker-mover var(--lgs-ticker-dur) linear infinite; }
        .lgs-ticker:hover .lgs-ticker-pista { animation-play-state: paused; }
        @keyframes lgs-ticker-mover { from { transform: translateX(0); } to { transform: translateX(-100%); } }
        @media (prefers-reduced-motion: reduce) {
          .lgs-ticker-pista { animation: none; padding-left: 0.75rem; white-space: normal; }
        }
      `}</style>
      <span
        style={{
          background: "#2563eb",
          color: "white",
          fontWeight: 800,
          fontSize: "0.8rem",
          padding: "0.55rem 1rem",
          display: "flex",
          alignItems: "center",
          gap: "0.35rem",
          flexShrink: 0,
          zIndex: 1,
        }}
      >
        📢 LGS
      </span>
      <div style={{ flex: 1, overflow: "hidden", display: "flex", alignItems: "center" }}>
        <span
          className="lgs-ticker-pista"
          style={
            {
              color,
              fontWeight: 600,
              fontSize: "0.95rem",
              "--lgs-ticker-dur": `${String(duracion)}s`,
            } as React.CSSProperties
          }
        >
          {texto}
        </span>
      </div>
    </div>
  );
}

export function Ticker() {
  const [vigente, setVigente] = useState<Vigente | null>(null);

  useEffect(() => {
    let activo = true;
    async function cargar() {
      try {
        const res = await apiFetch("/api/ticker");
        if (!res.ok || !activo) return;
        const cuerpo = (await res.json()) as { ticker: Vigente | null };
        if (activo) setVigente(cuerpo.ticker);
      } catch {
        /* sin red: el ticker es decorativo, no estorba */
      }
    }
    void cargar();
    // Un mensaje nuevo llega sin recargar la página.
    const id = window.setInterval(() => void cargar(), 5 * 60_000);
    return () => {
      activo = false;
      window.clearInterval(id);
    };
  }, []);

  if (vigente === null) return null;
  return <BarraTicker texto={vigente.texto} color={vigente.color} />;
}
