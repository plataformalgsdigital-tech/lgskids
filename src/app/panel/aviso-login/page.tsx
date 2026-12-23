"use client";

import { useCallback, useEffect, useState, type ChangeEvent, type CSSProperties } from "react";
import { apiFetch } from "@/ui/api-fetch";
import { SoloSi } from "@/ui/SoloSi";
import { BarraTicker } from "@/ui/Ticker";

/**
 * Avisos de la pantalla de login: carrusel de hasta 3 imágenes. Cada aviso se
 * agrega, quita (sin tocar los demás), ordena, prende/apaga y programa
 * (desde/hasta) por separado. Equivale al de MOSAICO2026 y LGS2026.
 *
 * Las imágenes van por el módulo `files`; la lista y el interruptor general
 * viven en `platform_config`. Apagar un aviso también deja de exponer su imagen
 * en la ruta pública, no solo de mostrarla.
 */

type Aviso = {
  id: string;
  nombre: string;
  activo: boolean;
  orden: number;
  desde: string | null;
  hasta: string | null;
  subidoEn: string;
  vigente: boolean;
  url: string;
};

type Estado = {
  activo: boolean;
  hoy: string;
  max: number;
  avisos: Aviso[];
  actualizadoEn: string | null;
};

const caja: CSSProperties = {
  border: "1px solid #e3e7f0",
  borderRadius: "0.9rem",
  padding: "1.25rem",
  marginBottom: "1.25rem",
};
const input: CSSProperties = {
  padding: "0.45rem 0.6rem",
  borderRadius: "0.5rem",
  border: "1.5px solid #d8dce6",
  fontSize: "0.9rem",
  width: "100%",
};
const botonChico: CSSProperties = {
  padding: "0.4rem 0.7rem",
  borderRadius: "0.5rem",
  border: "1px solid #d8dce6",
  background: "white",
  cursor: "pointer",
  fontSize: "0.85rem",
};

const fmt = (f: string) => f.split("-").reverse().join("/");

function estadoTexto(a: Aviso, hoy: string): { texto: string; color: string } {
  if (!a.activo) return { texto: "Apagado", color: "var(--texto-suave)" };
  if (a.desde !== null && hoy < a.desde)
    return { texto: `Programado desde ${fmt(a.desde)}`, color: "#1565c0" };
  if (a.hasta !== null && hoy > a.hasta)
    return { texto: `Venció el ${fmt(a.hasta)}`, color: "#b26a00" };
  return { texto: "Visible", color: "#1b5e20" };
}

async function mensajeError(res: Response, porDefecto: string): Promise<string> {
  const cuerpo: { error?: { message?: string } } = await res.json().catch(() => ({}));
  return cuerpo.error?.message ?? porDefecto;
}

function AvisosImagenes() {
  const [estado, setEstado] = useState<Estado | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  const cargar = useCallback(async () => {
    try {
      const res = await apiFetch("/api/catalog/aviso-login");
      if (!res.ok) {
        setError("No se pudo leer el estado de los avisos.");
        return;
      }
      setEstado((await res.json()) as Estado);
      setError(null);
    } catch {
      setError("Error de conexión.");
    }
  }, []);

  useEffect(() => {
    async function inicial() {
      await cargar();
    }
    void inicial();
  }, [cargar]);

  /** Ejecuta una llamada que devuelve el estado nuevo. */
  async function ejecutar(fn: () => Promise<Response>, ok: string): Promise<boolean> {
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      const res = await fn();
      if (!res.ok) {
        setError(await mensajeError(res, "No se pudo guardar."));
        return false;
      }
      setEstado((await res.json()) as Estado);
      setAviso(ok);
      return true;
    } catch {
      setError("Error de conexión.");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  const patch = (body: unknown) =>
    apiFetch("/api/catalog/aviso-login", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    });

  const avisos = estado?.avisos ?? [];
  const hoy = estado?.hoy ?? "";
  const max = estado?.max ?? 3;
  const encendido = estado?.activo === true;
  const visibles = avisos.filter((a) => a.vigente).length;

  function guardarLista(lista: Aviso[], ok: string) {
    return ejecutar(
      () =>
        patch({
          avisos: lista.map((a) => ({
            id: a.id,
            nombre: a.nombre,
            activo: a.activo,
            desde: a.desde,
            hasta: a.hasta,
          })),
        }),
      ok,
    );
  }

  function actualizar(id: string, cambios: Partial<Aviso>, ok: string) {
    return guardarLista(
      avisos.map((a) => (a.id === id ? { ...a, ...cambios } : a)),
      ok,
    );
  }

  function mover(i: number, d: -1 | 1) {
    const lista = [...avisos];
    const a = lista[i];
    const b = lista[i + d];
    if (a === undefined || b === undefined) return;
    lista[i] = b;
    lista[i + d] = a;
    void guardarLista(lista, "Orden actualizado.");
  }

  function quitar(a: Aviso) {
    const resto = avisos.length - 1;
    const msg =
      resto > 0
        ? `¿Quitar el aviso "${a.nombre}"? ${resto === 1 ? "El otro aviso sigue" : `Los otros ${String(resto)} avisos siguen`} igual.`
        : `¿Quitar el aviso "${a.nombre}"? Es el único: el login quedará sin avisos.`;
    if (!window.confirm(msg)) return;
    void ejecutar(
      () =>
        apiFetch(`/api/catalog/aviso-login?id=${encodeURIComponent(a.id)}`, { method: "DELETE" }),
      "Aviso quitado.",
    );
  }

  return (
    <div style={{ maxWidth: "48rem" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "0.35rem" }}>
        📣 Avisos de la pantalla de login
      </h1>
      <p style={{ color: "var(--texto-suave)", marginBottom: "1.5rem" }}>
        Hasta {String(max)} imágenes. Con una se muestra sola; con varias, en carrusel (flechas,
        puntos y &quot;Siguiente aviso&quot;). Salen la primera vez que alguien abre el login; si
        las cierra, no vuelven hasta que abra el navegador de nuevo.
      </p>

      {error !== null && (
        <p role="alert" style={{ color: "#c62828", marginBottom: "1rem", fontWeight: 600 }}>
          {error}
        </p>
      )}
      {aviso !== null && (
        <p style={{ color: "#1b5e20", marginBottom: "1rem", fontWeight: 600 }}>{aviso}</p>
      )}

      <section
        style={{
          ...caja,
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "1rem",
          flexWrap: "wrap",
        }}
      >
        <div>
          <p style={{ fontWeight: 700 }}>
            Estado general:{" "}
            <span style={{ color: encendido ? "#1b5e20" : "var(--texto-suave)" }}>
              {encendido ? "prendido" : "apagado"}
            </span>
          </p>
          <p style={{ fontSize: "0.85rem", color: "var(--texto-suave)" }}>
            {!encendido
              ? "Nadie ve los avisos, y las imágenes tampoco quedan expuestas."
              : visibles === 0
                ? "Prendido, pero hoy no hay avisos visibles."
                : visibles === 1
                  ? "Hoy se ve 1 aviso."
                  : `Hoy se ven ${String(visibles)} avisos en carrusel.`}
          </p>
        </div>
        <SoloSi op="op.admin.aviso_login">
          <button
            type="button"
            disabled={ocupado || estado === null}
            onClick={() =>
              void ejecutar(
                () => patch({ activo: !encendido }),
                encendido ? "Avisos apagados." : "Avisos prendidos.",
              )
            }
            style={{
              padding: "0.6rem 1.2rem",
              borderRadius: "0.6rem",
              border: "none",
              background: encendido ? "#c62828" : "var(--lgs-verde)",
              color: "white",
              fontWeight: 700,
              cursor: ocupado ? "wait" : "pointer",
            }}
          >
            {encendido ? "Apagar avisos" : "Prender avisos"}
          </button>
        </SoloSi>
      </section>

      <h2 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "0.75rem" }}>
        Avisos ({String(avisos.length)} de {String(max)}) — se muestran en este orden
      </h2>

      {estado !== null && avisos.length === 0 && (
        <p style={{ ...caja, color: "var(--texto-suave)" }}>Todavía no hay avisos cargados.</p>
      )}

      {avisos.map((a, i) => (
        <TarjetaAviso
          key={`${a.id}-${a.nombre}-${a.desde ?? ""}-${a.hasta ?? ""}`}
          aviso={a}
          posicion={i + 1}
          hoy={hoy}
          ocupado={ocupado}
          primero={i === 0}
          ultimo={i === avisos.length - 1}
          onSubir={() => mover(i, -1)}
          onBajar={() => mover(i, 1)}
          onQuitar={() => quitar(a)}
          onActivo={(v) =>
            void actualizar(a.id, { activo: v }, v ? "Aviso prendido." : "Aviso apagado.")
          }
          onGuardar={(c) => void actualizar(a.id, c, "Aviso actualizado.")}
        />
      ))}

      <SoloSi op="op.admin.aviso_login">
        {estado !== null &&
          (avisos.length >= max ? (
            <p style={{ ...caja, color: "var(--texto-suave)" }}>
              Ya hay {String(max)} avisos, el máximo. Quita uno para agregar otro.
            </p>
          ) : (
            <NuevoAviso
              ocupado={ocupado}
              onAgregar={(form) =>
                ejecutar(
                  () => apiFetch("/api/catalog/aviso-login", { method: "POST", body: form }),
                  "Aviso agregado.",
                )
              }
            />
          ))}
      </SoloSi>
    </div>
  );
}

function TarjetaAviso(props: {
  aviso: Aviso;
  posicion: number;
  hoy: string;
  ocupado: boolean;
  primero: boolean;
  ultimo: boolean;
  onSubir: () => void;
  onBajar: () => void;
  onQuitar: () => void;
  onActivo: (v: boolean) => void;
  onGuardar: (c: Partial<Aviso>) => void;
}) {
  const { aviso: a, ocupado } = props;
  const [nombre, setNombre] = useState(a.nombre);
  const [desde, setDesde] = useState(a.desde ?? "");
  const [hasta, setHasta] = useState(a.hasta ?? "");
  const cambiado =
    nombre.trim() !== a.nombre || desde !== (a.desde ?? "") || hasta !== (a.hasta ?? "");
  const est = estadoTexto(a, props.hoy);

  return (
    <section style={{ ...caja, display: "flex", gap: "1rem", flexWrap: "wrap" }}>
      <a
        href={a.url}
        target="_blank"
        rel="noopener noreferrer"
        title="Ver en tamaño completo"
        style={{ flex: "0 0 10rem" }}
      >
        {/* eslint-disable-next-line @next/next/no-img-element */}
        <img
          src={a.url}
          alt={a.nombre}
          style={{
            display: "block",
            width: "100%",
            height: "auto",
            borderRadius: "0.6rem",
            border: "1px solid #e3e7f0",
          }}
        />
      </a>

      <div style={{ flex: "1 1 18rem", display: "flex", flexDirection: "column", gap: "0.6rem" }}>
        <div style={{ display: "flex", alignItems: "center", gap: "0.5rem" }}>
          <span style={{ fontWeight: 700, color: "var(--texto-suave)" }}>
            #{String(props.posicion)}
          </span>
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={80}
            aria-label="Nombre del aviso"
            style={input}
          />
          <span
            style={{ fontSize: "0.8rem", fontWeight: 700, color: est.color, whiteSpace: "nowrap" }}
          >
            {est.texto}
          </span>
        </div>

        <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "0.6rem" }}>
          <label style={{ fontSize: "0.8rem", color: "var(--texto-suave)" }}>
            Mostrar desde
            <input
              type="date"
              value={desde}
              onChange={(e) => setDesde(e.target.value)}
              style={input}
            />
          </label>
          <label style={{ fontSize: "0.8rem", color: "var(--texto-suave)" }}>
            Mostrar hasta (inclusive)
            <input
              type="date"
              value={hasta}
              min={desde || undefined}
              onChange={(e) => setHasta(e.target.value)}
              style={input}
            />
          </label>
        </div>
        <p style={{ fontSize: "0.75rem", color: "var(--texto-suave)", margin: 0 }}>
          Sin fechas = se muestra siempre mientras esté prendido.
        </p>

        <SoloSi op="op.admin.aviso_login">
          <div style={{ display: "flex", gap: "0.4rem", flexWrap: "wrap", alignItems: "center" }}>
            <button
              type="button"
              disabled={ocupado}
              onClick={() => props.onActivo(!a.activo)}
              style={{
                ...botonChico,
                marginRight: "auto",
                fontWeight: 700,
                color: a.activo ? "#c62828" : "#1b5e20",
              }}
            >
              {a.activo ? "Apagar" : "Prender"}
            </button>
            {cambiado && (
              <button
                type="button"
                disabled={ocupado || (desde !== "" && hasta !== "" && desde > hasta)}
                onClick={() =>
                  props.onGuardar({
                    nombre: nombre.trim() || a.nombre,
                    desde: desde || null,
                    hasta: hasta || null,
                  })
                }
                style={{
                  ...botonChico,
                  background: "var(--lgs-azul)",
                  color: "white",
                  border: "none",
                  fontWeight: 700,
                }}
              >
                Guardar cambios
              </button>
            )}
            <button
              type="button"
              disabled={ocupado || props.primero}
              onClick={props.onSubir}
              aria-label="Subir"
              title="Mostrar antes"
              style={botonChico}
            >
              ↑
            </button>
            <button
              type="button"
              disabled={ocupado || props.ultimo}
              onClick={props.onBajar}
              aria-label="Bajar"
              title="Mostrar después"
              style={botonChico}
            >
              ↓
            </button>
            <button
              type="button"
              disabled={ocupado}
              onClick={props.onQuitar}
              style={{ ...botonChico, color: "#c62828", borderColor: "#f1b5b5" }}
            >
              Quitar
            </button>
          </div>
        </SoloSi>
      </div>
    </section>
  );
}

function NuevoAviso({
  ocupado,
  onAgregar,
}: {
  ocupado: boolean;
  onAgregar: (f: FormData) => Promise<boolean>;
}) {
  const [archivo, setArchivo] = useState<File | null>(null);
  const [preview, setPreview] = useState<string | null>(null);
  const [nombre, setNombre] = useState("");
  const [desde, setDesde] = useState("");
  const [hasta, setHasta] = useState("");

  useEffect(
    () => () => {
      if (preview !== null) URL.revokeObjectURL(preview);
    },
    [preview],
  );

  function elegir(event: ChangeEvent<HTMLInputElement>) {
    const f = event.target.files?.[0];
    event.target.value = "";
    if (f === undefined) return;
    setArchivo(f);
    setPreview(URL.createObjectURL(f));
  }

  /** Descarta la imagen elegida (aún no publicada) sin tocar los avisos existentes. */
  function descartar() {
    setArchivo(null);
    setPreview(null);
  }

  async function agregar() {
    if (archivo === null) return;
    const form = new FormData();
    form.append("archivo", archivo);
    form.append("nombre", nombre);
    form.append("desde", desde);
    form.append("hasta", hasta);
    if (await onAgregar(form)) {
      setArchivo(null);
      setPreview(null);
      setNombre("");
      setDesde("");
      setHasta("");
    }
  }

  return (
    <section style={caja}>
      <h2 style={{ fontSize: "1.1rem", fontWeight: 700, marginBottom: "0.5rem" }}>
        ➕ Agregar aviso
      </h2>
      <p style={{ fontSize: "0.85rem", color: "var(--texto-suave)", marginBottom: "0.9rem" }}>
        JPG, PNG o WebP, hasta 10 MB. Se muestra completa: usa una imagen ya diseñada al tamaño que
        quieras (vertical u horizontal cerrada, no muy alargada).
      </p>

      <label
        style={{
          display: "inline-block",
          padding: "0.6rem 1.1rem",
          borderRadius: "0.6rem",
          border: "1.5px solid var(--lgs-azul)",
          color: "var(--lgs-azul)",
          fontWeight: 700,
          cursor: ocupado ? "wait" : "pointer",
          marginBottom: "1rem",
        }}
      >
        {archivo !== null ? "Elegir otra imagen" : "Elegir imagen"}
        <input
          type="file"
          accept="image/jpeg,image/png,image/webp"
          disabled={ocupado}
          onChange={elegir}
          style={{ display: "none" }}
        />
      </label>

      {archivo !== null && (
        <button
          type="button"
          disabled={ocupado}
          onClick={descartar}
          style={{
            ...botonChico,
            color: "#c62828",
            borderColor: "#f1b5b5",
            marginLeft: "0.5rem",
            verticalAlign: "top",
            marginTop: "0.15rem",
          }}
        >
          Quitar imagen
        </button>
      )}

      {preview !== null && (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={preview}
          alt="Vista previa"
          style={{
            display: "block",
            maxWidth: "22rem",
            width: "100%",
            height: "auto",
            borderRadius: "0.7rem",
            border: "1px solid #e3e7f0",
            marginBottom: "1rem",
          }}
        />
      )}

      <div
        style={{
          display: "grid",
          gridTemplateColumns: "repeat(auto-fit, minmax(12rem, 1fr))",
          gap: "0.6rem",
          marginBottom: "1rem",
        }}
      >
        <label style={{ fontSize: "0.8rem", color: "var(--texto-suave)" }}>
          Nombre (referencia interna)
          <input
            value={nombre}
            onChange={(e) => setNombre(e.target.value)}
            maxLength={80}
            placeholder="Ej. Feriado 31-oct"
            style={input}
          />
        </label>
        <label style={{ fontSize: "0.8rem", color: "var(--texto-suave)" }}>
          Mostrar desde (opcional)
          <input
            type="date"
            value={desde}
            onChange={(e) => setDesde(e.target.value)}
            style={input}
          />
        </label>
        <label style={{ fontSize: "0.8rem", color: "var(--texto-suave)" }}>
          Mostrar hasta (opcional)
          <input
            type="date"
            value={hasta}
            min={desde || undefined}
            onChange={(e) => setHasta(e.target.value)}
            style={input}
          />
        </label>
      </div>

      <button
        type="button"
        disabled={ocupado || archivo === null || (desde !== "" && hasta !== "" && desde > hasta)}
        onClick={() => void agregar()}
        style={{
          padding: "0.6rem 1.2rem",
          borderRadius: "0.6rem",
          border: "none",
          background: archivo === null ? "#9e9e9e" : "var(--lgs-azul)",
          color: "white",
          fontWeight: 700,
          cursor: ocupado ? "wait" : "pointer",
        }}
      >
        {ocupado ? "Guardando…" : "Agregar y publicar"}
      </button>
    </section>
  );
}

type EstadoTicker = {
  texto: string;
  color: string;
  activo: boolean;
  actualizadoEn: string | null;
  max: number;
};

/** Pestaña "Ticker": el texto que se desplaza bajo el encabezado del panel. */
function TickerAdmin() {
  const [estado, setEstado] = useState<EstadoTicker | null>(null);
  const [modo, setModo] = useState<"REEMPLAZAR" | "AGREGAR">("REEMPLAZAR");
  const [texto, setTexto] = useState("");
  const [color, setColor] = useState("#ffffff");
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vigente = true;
    async function inicial() {
      try {
        const res = await apiFetch("/api/catalog/ticker");
        if (!res.ok) {
          if (vigente) setError("No se pudo leer el ticker.");
          return;
        }
        const e = (await res.json()) as EstadoTicker;
        if (!vigente) return;
        setEstado(e);
        setColor(e.color);
      } catch {
        if (vigente) setError("Error de conexión.");
      }
    }
    void inicial();
    return () => {
      vigente = false;
    };
  }, []);

  async function enviar(body: unknown, ok: string): Promise<boolean> {
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      const res = await apiFetch("/api/catalog/ticker", {
        method: "PUT",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      if (!res.ok) {
        setError(await mensajeError(res, "No se pudo guardar."));
        return false;
      }
      const e = (await res.json()) as EstadoTicker;
      setEstado(e);
      setColor(e.color);
      setAviso(ok);
      return true;
    } catch {
      setError("Error de conexión.");
      return false;
    } finally {
      setOcupado(false);
    }
  }

  async function borrar() {
    if (!window.confirm("¿Borrar el mensaje del ticker? Quedará apagado.")) return;
    setOcupado(true);
    setError(null);
    setAviso(null);
    try {
      const res = await apiFetch("/api/catalog/ticker", { method: "DELETE" });
      if (!res.ok) {
        setError(await mensajeError(res, "No se pudo borrar."));
        return;
      }
      setEstado((await res.json()) as EstadoTicker);
      setAviso("Mensaje borrado.");
    } catch {
      setError("Error de conexión.");
    } finally {
      setOcupado(false);
    }
  }

  const max = estado?.max ?? 1000;
  const encendido = estado?.activo === true;
  const hayTexto = (estado?.texto ?? "") !== "";
  const previsto =
    modo === "AGREGAR" && hayTexto && texto.trim() !== ""
      ? `${estado?.texto ?? ""}   ✦   ${texto.trim()}`
      : texto.trim();
  const colorCambio = estado !== null && color !== estado.color;

  return (
    <div style={{ maxWidth: "48rem" }}>
      <h1 style={{ fontSize: "1.5rem", fontWeight: 800, marginBottom: "0.35rem" }}>
        📢 Ticker (texto que se desplaza)
      </h1>
      <p style={{ color: "var(--texto-suave)", marginBottom: "1.5rem" }}>
        Una barra bajo el encabezado del panel de los alumnos y del panel administrativo, con un
        mensaje que se desplaza. Se detiene al pasar el cursor. Los cambios se ven en cuanto la
        gente recarga o en un máximo de 5 minutos.
      </p>

      {error !== null && (
        <p role="alert" style={{ color: "#c62828", marginBottom: "1rem", fontWeight: 600 }}>
          {error}
        </p>
      )}
      {aviso !== null && (
        <p style={{ color: "#1b5e20", marginBottom: "1rem", fontWeight: 600 }}>{aviso}</p>
      )}

      <section style={caja}>
        <h2 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: "0.6rem" }}>
          MENSAJE ACTUAL EN PRODUCCIÓN
        </h2>
        {hayTexto ? (
          <BarraTicker texto={estado?.texto ?? ""} color={estado?.color ?? "#ffffff"} />
        ) : (
          <p style={{ color: "var(--texto-suave)" }}>No hay mensaje cargado.</p>
        )}
        <p style={{ fontSize: "0.8rem", color: "var(--texto-suave)", marginTop: "0.5rem" }}>
          Estado:{" "}
          <strong style={{ color: encendido ? "#1b5e20" : "var(--texto-suave)" }}>
            {encendido ? "prendido" : "apagado"}
          </strong>
          {estado?.actualizadoEn != null &&
            ` · Última actualización ${estado.actualizadoEn.slice(0, 16)}`}
        </p>
        <SoloSi op="op.admin.aviso_login">
          <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.75rem", flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={ocupado || !hayTexto}
              onClick={() =>
                void enviar(
                  { activo: !encendido },
                  encendido ? "Ticker apagado." : "Ticker prendido.",
                )
              }
              style={{
                ...botonChico,
                fontWeight: 700,
                color: encendido ? "#c62828" : "#1b5e20",
              }}
            >
              {encendido ? "Apagar ticker" : "Prender ticker"}
            </button>
            <button
              type="button"
              disabled={ocupado || !hayTexto}
              onClick={() => void borrar()}
              style={{ ...botonChico, color: "#c62828", borderColor: "#f1b5b5" }}
            >
              Borrar mensaje
            </button>
          </div>
        </SoloSi>
      </section>

      <SoloSi op="op.admin.aviso_login">
        <section style={caja}>
          <h2 style={{ fontSize: "1rem", fontWeight: 700, marginBottom: "0.75rem" }}>
            EDITAR MENSAJE
          </h2>
          <div style={{ display: "flex", gap: "0.5rem", marginBottom: "0.75rem" }}>
            {(["REEMPLAZAR", "AGREGAR"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => setModo(m)}
                style={{
                  ...botonChico,
                  fontWeight: 700,
                  background: modo === m ? "var(--lgs-azul)" : "white",
                  color: modo === m ? "white" : "inherit",
                  border: modo === m ? "none" : botonChico.border,
                }}
              >
                {m === "REEMPLAZAR" ? "Reemplazar" : "Agregar al final"}
              </button>
            ))}
          </div>
          <label style={{ fontSize: "0.8rem", color: "var(--texto-suave)" }}>
            Nuevo mensaje
            <textarea
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              maxLength={max}
              rows={3}
              placeholder={
                modo === "REEMPLAZAR"
                  ? "Escribe el nuevo mensaje completo…"
                  : "Escribe lo que quieres sumar al final del mensaje actual…"
              }
              style={{ ...input, resize: "vertical", fontFamily: "inherit" }}
            />
          </label>
          <p
            style={{
              textAlign: "right",
              fontSize: "0.75rem",
              color: "var(--texto-suave)",
              margin: "0.2rem 0 0.75rem",
            }}
          >
            {String(texto.length)}/{String(max)}
          </p>
          <div style={{ display: "flex", alignItems: "center", gap: "0.6rem", flexWrap: "wrap" }}>
            <label style={{ fontSize: "0.85rem", fontWeight: 600 }}>Color de texto</label>
            <input
              type="color"
              value={color}
              onChange={(e) => setColor(e.target.value)}
              aria-label="Color de texto"
              style={{ width: "3rem", height: "2rem", padding: 0, border: "none" }}
            />
            <code style={{ fontSize: "0.85rem" }}>{color}</code>
            <button type="button" onClick={() => setColor("#ffffff")} style={botonChico}>
              Restablecer blanco
            </button>
          </div>

          {previsto !== "" && (
            <div style={{ marginTop: "1rem" }}>
              <p
                style={{ fontSize: "0.8rem", color: "var(--texto-suave)", marginBottom: "0.3rem" }}
              >
                Vista previa
              </p>
              <BarraTicker texto={previsto} color={color} />
            </div>
          )}

          <div style={{ display: "flex", gap: "0.6rem", marginTop: "1rem", flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={ocupado || texto.trim() === ""}
              onClick={async () => {
                if (await enviar({ texto, modo, color, activo: true }, "Ticker publicado.")) {
                  setTexto("");
                }
              }}
              style={{
                padding: "0.6rem 1.2rem",
                borderRadius: "0.6rem",
                border: "none",
                background: texto.trim() === "" ? "#9e9e9e" : "var(--lgs-azul)",
                color: "white",
                fontWeight: 700,
                cursor: ocupado ? "wait" : "pointer",
              }}
            >
              {ocupado ? "Guardando…" : "Guardar y publicar"}
            </button>
            {texto.trim() === "" && colorCambio && hayTexto && (
              <button
                type="button"
                disabled={ocupado}
                onClick={() => void enviar({ color }, "Color actualizado.")}
                style={{ ...botonChico, fontWeight: 700 }}
              >
                Guardar solo el color
              </button>
            )}
          </div>
        </section>
      </SoloSi>
    </div>
  );
}

export default function AvisosPage() {
  const [pestana, setPestana] = useState<"imagenes" | "ticker">("imagenes");
  const tab = (id: "imagenes" | "ticker", rotulo: string) => (
    <button
      type="button"
      role="tab"
      aria-selected={pestana === id}
      onClick={() => setPestana(id)}
      style={{
        padding: "0.55rem 1.1rem",
        border: "none",
        borderBottom: pestana === id ? "3px solid var(--lgs-azul)" : "3px solid transparent",
        background: "none",
        fontWeight: 700,
        cursor: "pointer",
        color: pestana === id ? "var(--lgs-azul)" : "var(--texto-suave)",
      }}
    >
      {rotulo}
    </button>
  );
  return (
    <div>
      <div
        role="tablist"
        style={{
          display: "flex",
          gap: "0.25rem",
          borderBottom: "1px solid #e3e7f0",
          marginBottom: "1.25rem",
        }}
      >
        {tab("imagenes", "🖼 Imágenes del login")}
        {tab("ticker", "📢 Ticker")}
      </div>
      {pestana === "imagenes" ? <AvisosImagenes /> : <TickerAdmin />}
    </div>
  );
}
