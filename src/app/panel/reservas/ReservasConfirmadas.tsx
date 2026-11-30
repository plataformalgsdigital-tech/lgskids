"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type CSSProperties } from "react";
import { apiFetch } from "@/ui/api-fetch";
import { numeroContrato } from "@/ui/numero-contrato";

/**
 * USUARIOS NUEVOS › RESERVAS CONFIRMADAS (APROBADOS) (2026-11-30). Los niños que
 * llegaron de LGS y ya están aprobados. Desde 2026-11-30 aprobar NO manda el WhatsApp
 * de creación de perfil (decisión del negocio): lo envía Servicio desde aquí, con
 * Welcome, a uno o a varios. Cada envío va por la MISMA ruta de la ficha del niño
 * (`POST /api/contracts/ninos/[id]/perfil`), que vuelve a exigir sus permisos, y se
 * manda de a uno: el enlace es secreto y sale al momento, sin cola.
 */

interface Nino {
  childPersonId: string;
  nombre: string;
  documento: string;
  pais: string;
  username: string | null;
  contractId: string;
  numero: number;
  externalRef: string | null;
  campania: string | null;
  salon: string | null;
  apoderado: string | null;
  enlace: { estado: "VIGENTE" | "USADO" | "REVOCADO"; creadoEn: string } | null;
  envios: { en: string; sinWelcome: boolean; ok: boolean; error: string | null }[];
  perfilCompletadoEn: string | null;
  fechaAprobacion: string | null;
}

type FiltroPerfil = "SIN" | "CREADO" | "TODOS";

const celda: CSSProperties = {
  padding: "0.5rem 0.6rem",
  borderBottom: "1px solid #eef1f7",
  verticalAlign: "top",
};
const campo: CSSProperties = {
  padding: "0.5rem 0.65rem",
  borderRadius: "0.5rem",
  border: "1.5px solid #d8dce6",
  fontSize: "0.9rem",
};
const boton: CSSProperties = {
  padding: "0.35rem 0.7rem",
  borderRadius: "0.5rem",
  border: "1px solid var(--lgs-azul)",
  background: "white",
  cursor: "pointer",
  fontWeight: 700,
  fontSize: "0.8rem",
  whiteSpace: "nowrap",
};

/** Fecha y hora en hora de Bogotá, como el resto de registros de envío. */
function fechaHora(iso: string): string {
  return new Date(iso).toLocaleString("es-CO", {
    timeZone: "America/Bogota",
    day: "numeric",
    month: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function ReservasConfirmadas() {
  const [ninos, setNinos] = useState<Nino[] | null>(null);
  const [puedeEnviar, setPuedeEnviar] = useState(false);
  const [perfil, setPerfil] = useState<FiltroPerfil>("SIN");
  const [buscar, setBuscar] = useState("");
  const [elegidos, setElegidos] = useState<ReadonlySet<string>>(new Set());
  const [enviando, setEnviando] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    const qs = new URLSearchParams({ origen: "LGS", perfil });
    if (buscar.trim() !== "") qs.set("buscar", buscar.trim());
    const res = await apiFetch(`/api/contracts/ninos/sin-perfil?${qs.toString()}`);
    const d = (await res.json().catch(() => ({}))) as {
      ninos?: Nino[];
      puedeEnviar?: boolean;
      error?: { message?: string };
    };
    if (!res.ok) {
      setError(d.error?.message ?? "No se pudo cargar la lista.");
      setNinos([]);
      return;
    }
    setNinos(d.ninos ?? []);
    setPuedeEnviar(d.puedeEnviar === true);
    setElegidos(new Set());
  }, [perfil, buscar]);

  useEffect(() => {
    const t = window.setTimeout(() => void cargar(), 300);
    return () => window.clearTimeout(t);
  }, [cargar]);

  /** Solo se le puede mandar el enlace a quien todavía no creó su perfil. */
  const enviables = (ninos ?? []).filter((n) => n.perfilCompletadoEn === null);

  /** Un envío: devuelve null si salió, o el motivo del fallo. */
  async function enviarUno(n: Nino): Promise<string | null> {
    const res = await apiFetch(`/api/contracts/ninos/${n.childPersonId}/perfil`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ sinWelcome: false }),
    });
    if (res.ok) return null;
    const c = (await res.json().catch(() => ({}))) as {
      error?: string | { message?: string };
    };
    return (typeof c.error === "string" ? c.error : c.error?.message) ?? "no se pudo enviar.";
  }

  async function enviarIndividual(n: Nino) {
    const previo =
      n.enlace?.estado === "VIGENTE" ? "\n\nEl enlace enviado antes dejará de servir." : "";
    if (
      !window.confirm(
        `¿Enviar el enlace de perfil CON Welcome de ${n.nombre} por WhatsApp a ${n.apoderado ?? "su apoderado"}?${previo}`,
      )
    ) {
      return;
    }
    setEnviando(n.childPersonId);
    setError(null);
    setAviso(null);
    try {
      const fallo = await enviarUno(n);
      if (fallo !== null) setError(`${n.nombre}: ${fallo}`);
      else setAviso(`Enlace enviado para ${n.nombre}.`);
      await cargar();
    } finally {
      setEnviando(null);
    }
  }

  async function enviarMasivo() {
    const lista = enviables.filter((n) => elegidos.has(n.childPersonId));
    if (lista.length === 0) return;
    const conEnlace = lista.filter((n) => n.enlace?.estado === "VIGENTE").length;
    if (
      !window.confirm(
        `¿Enviar el enlace de perfil CON Welcome por WhatsApp a ${String(lista.length)} niño(s)?` +
          (conEnlace > 0
            ? `\n\n${String(conEnlace)} ya tienen un enlace enviado: ese dejará de servir.`
            : ""),
      )
    ) {
      return;
    }
    setError(null);
    setAviso(null);
    const fallos: string[] = [];
    let ok = 0;
    // De a uno: el enlace es secreto, sale al momento y cada envío se audita.
    for (const [i, n] of lista.entries()) {
      setEnviando(`masivo:${String(i + 1)}/${String(lista.length)}`);
      const fallo = await enviarUno(n);
      if (fallo === null) ok += 1;
      else fallos.push(`${n.nombre}: ${fallo}`);
    }
    setEnviando(null);
    setAviso(`Enviados ${String(ok)} de ${String(lista.length)}.`);
    if (fallos.length > 0) setError(`No salieron: ${fallos.join(" · ")}`);
    await cargar();
  }

  const todosElegidos =
    enviables.length > 0 && enviables.every((n) => elegidos.has(n.childPersonId));
  const alternar = (id: string) =>
    setElegidos((prev) => {
      const sig = new Set(prev);
      if (!sig.delete(id)) sig.add(id);
      return sig;
    });

  return (
    <section style={{ marginTop: "1rem" }}>
      <p style={{ color: "var(--texto-suave)", fontSize: "0.9rem", marginTop: 0 }}>
        Niños de LGS con el contrato ya aprobado. Al aprobar ya no sale ningún WhatsApp: desde aquí
        se les envía al apoderado el enlace para crear su perfil y agendar su Welcome.
      </p>
      <div style={{ display: "flex", gap: "0.6rem", flexWrap: "wrap", alignItems: "center" }}>
        <input
          value={buscar}
          onChange={(e) => setBuscar(e.target.value)}
          placeholder="Buscar por nombre, documento, usuario o contrato"
          style={{ ...campo, flex: "1 1 18rem" }}
        />
        <select
          value={perfil}
          onChange={(e) => setPerfil(e.target.value as FiltroPerfil)}
          style={campo}
          aria-label="Perfil"
        >
          <option value="SIN">Sin perfil creado</option>
          <option value="CREADO">Con perfil creado</option>
          <option value="TODOS">Todos</option>
        </select>
        {puedeEnviar && (
          <button
            type="button"
            style={{ ...boton, background: "var(--lgs-azul)", color: "white" }}
            disabled={enviando !== null || elegidos.size === 0}
            onClick={() => void enviarMasivo()}
          >
            🔗 Enviar con Welcome a seleccionados ({elegidos.size})
          </button>
        )}
        <span style={{ fontSize: "0.85rem", color: "var(--texto-suave)" }}>
          {ninos === null ? "" : `${String(ninos.length)} niño(s)`}
        </span>
      </div>

      {enviando?.startsWith("masivo:") === true && (
        <p style={{ fontSize: "0.85rem" }}>Enviando {enviando.slice(7)}…</p>
      )}
      {aviso !== null && <p style={{ color: "#1b5e20", fontSize: "0.88rem" }}>{aviso}</p>}
      {error !== null && <p style={{ color: "#c62828", fontSize: "0.88rem" }}>{error}</p>}

      {ninos === null ? (
        <p style={{ color: "var(--texto-suave)" }}>Cargando…</p>
      ) : ninos.length === 0 ? (
        <p style={{ color: "var(--texto-suave)" }}>No hay niños con estos filtros.</p>
      ) : (
        <div style={{ overflowX: "auto", marginTop: "0.8rem" }}>
          <table style={{ width: "100%", borderCollapse: "collapse", fontSize: "0.86rem" }}>
            <thead>
              <tr style={{ textAlign: "left", background: "#f5f7fb" }}>
                {puedeEnviar && (
                  <th style={celda}>
                    <input
                      type="checkbox"
                      aria-label="Seleccionar todos los que no tienen perfil"
                      checked={todosElegidos}
                      disabled={enviables.length === 0}
                      onChange={() =>
                        setElegidos(
                          todosElegidos
                            ? new Set()
                            : new Set(enviables.map((n) => n.childPersonId)),
                        )
                      }
                    />
                  </th>
                )}
                <th style={celda}>Niño</th>
                <th style={celda}>Contrato</th>
                <th style={celda}>Programa</th>
                <th style={celda}>Apoderado</th>
                <th style={celda}>Aprobado</th>
                <th style={celda}>Perfil</th>
                <th style={celda}>Enlace</th>
                {puedeEnviar && <th style={celda}>Enviar</th>}
              </tr>
            </thead>
            <tbody>
              {ninos.map((n) => {
                const sinPerfil = n.perfilCompletadoEn === null;
                const ultimo = n.envios[0];
                return (
                  <tr key={n.childPersonId}>
                    {puedeEnviar && (
                      <td style={celda}>
                        {sinPerfil && (
                          <input
                            type="checkbox"
                            aria-label={`Seleccionar a ${n.nombre}`}
                            checked={elegidos.has(n.childPersonId)}
                            onChange={() => alternar(n.childPersonId)}
                          />
                        )}
                      </td>
                    )}
                    <td style={celda}>
                      <Link href={`/panel/personas/${n.childPersonId}`} style={{ fontWeight: 700 }}>
                        {n.nombre}
                      </Link>
                      <div style={{ color: "var(--texto-suave)", fontSize: "0.78rem" }}>
                        {n.documento} · {n.username ?? "sin usuario"} · {n.pais}
                      </div>
                    </td>
                    <td style={celda}>
                      <Link href={`/panel/contratos/${n.contractId}`}>
                        {numeroContrato({ externalRef: n.externalRef, numero: n.numero }).numero}
                      </Link>
                    </td>
                    <td style={celda}>
                      {n.campania ?? "Sin matrícula"}
                      {n.salon !== null && (
                        <div style={{ color: "var(--texto-suave)", fontSize: "0.78rem" }}>
                          {n.salon}
                        </div>
                      )}
                    </td>
                    <td style={celda}>{n.apoderado ?? "—"}</td>
                    <td style={celda}>{n.fechaAprobacion ?? "—"}</td>
                    <td
                      style={{
                        ...celda,
                        fontWeight: 600,
                        color: sinPerfil ? "#b57a00" : "#1b5e20",
                      }}
                    >
                      {sinPerfil
                        ? "Sin crear"
                        : `Creado ${n.perfilCompletadoEn?.slice(0, 10) ?? ""}`}
                    </td>
                    <td style={celda}>
                      {ultimo === undefined ? (
                        <span style={{ color: "#c62828", fontWeight: 600 }}>Nunca enviado</span>
                      ) : (
                        <>
                          {n.envios.length} {n.envios.length === 1 ? "envío" : "envíos"}
                          <div
                            style={{
                              fontSize: "0.78rem",
                              color: ultimo.ok ? "var(--texto-suave)" : "#c62828",
                            }}
                          >
                            Último {fechaHora(ultimo.en)}
                            {ultimo.ok ? "" : " · falló"}
                          </div>
                        </>
                      )}
                    </td>
                    {puedeEnviar && (
                      <td style={celda}>
                        {sinPerfil && (
                          <button
                            type="button"
                            style={boton}
                            disabled={enviando !== null}
                            onClick={() => void enviarIndividual(n)}
                          >
                            {enviando === n.childPersonId ? "Enviando…" : "🔗 Enviar con Welcome"}
                          </button>
                        )}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
