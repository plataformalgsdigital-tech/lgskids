"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type CSSProperties } from "react";
import { apiFetch } from "@/ui/api-fetch";
import { Bandera } from "@/ui/Bandera";
import { ConOpcion } from "@/ui/ConOpcion";
import { descargarCsv } from "@/ui/csv";
import { resumenHorario, type SlotResumen } from "@/ui/horario";

/**
 * Suspensiones (Académica › Sesiones, 2026-12-07; como "Suspende Sesión" de MOSAICO).
 * Se buscan las clases del horario por campaña, curso, salón, guía y fecha (o rango),
 * se marcan, se REVISA el impacto por salón (lo que se quita, lo que se agrega al final,
 * el nuevo fin y los niños cuyo contrato vence antes) y se confirma con motivo. Solo se
 * ajusta lo futuro: lo dictado conserva su asistencia. Abajo, las suspensiones
 * registradas, con "Reactivar" para las que todavía no llegan.
 */

interface SalonOpcion {
  id: string;
  nombre: string;
  campaignId: string;
  campania: string;
  curso: string;
  pais: string;
  activo: boolean;
  guiaUserId: string | null;
  guia: string | null;
  horario: SlotResumen[];
}
interface Sesion {
  id: string;
  classroomId: string;
  salon: string;
  campania: string;
  curso: string;
  pais: string;
  guia: string | null;
  fecha: string;
  hora: string;
  tipo: string;
  inscritos: number;
  conAsistencia: number;
  cerrada: boolean;
  repeticion: boolean;
  yaEmpezo: boolean;
}
interface Conflicto {
  nombre: string;
  documento: string;
  finContrato: string;
}
interface Impacto {
  classroomId: string;
  salon: string;
  campania: string;
  curso: string;
  pais: string;
  fechas: string[];
  quita: string[];
  agrega: string[];
  pasadas: string[];
  finActual: string | null;
  finNuevo: string | null;
  alumnos: number;
  conflictos: Conflicto[];
  bloqueo: string | null;
}
interface Resultado extends Impacto {
  aplicado: boolean;
  error: string | null;
}
interface Registrada {
  id: string;
  classroomId: string;
  salon: string;
  campania: string;
  curso: string;
  pais: string;
  fecha: string;
  motivo: string;
  pasada: boolean;
  creadoPor: string | null;
  creadoEn: string;
  reactivable: boolean;
}
interface Datos {
  opciones: { campanias: { id: string; nombre: string }[]; salones: SalonOpcion[] };
  registradas: Registrada[];
  sesiones: Sesion[];
  puedeSuspender: boolean;
  puedePasadas: boolean;
  motivoMin: number;
  motivoMax: number;
}

interface ImpactoReceso extends Impacto {
  ninosAExtender: number;
}
interface ResultadoReceso extends ImpactoReceso {
  aplicado: boolean;
  error: string | null;
  ninosExtendidos?: number;
  ninosConError?: { nombre: string; documento: string; error: string }[];
}
interface RecesoRegistrado {
  id: string;
  referencia: string;
  motivo: string;
  desde: string;
  hasta: string;
  dias: number;
  salones: number;
  salonesAplicados: number;
  ninosExtendidos: number;
  ninosConError: number;
  creadoPor: string | null;
  creadoEn: string;
}
interface DatosResesos {
  registrados: RecesoRegistrado[];
  puedeCrear: boolean;
  referenciaMin: number;
  referenciaMax: number;
  motivoMax: number;
}

const CURSO: Record<string, string> = { JUNIOR: "Junior", YOUNGSTER: "Youngster" };

const btn: CSSProperties = {
  padding: "0.4rem 0.8rem",
  borderRadius: "0.5rem",
  border: "1px solid #d8dce6",
  background: "white",
  fontWeight: 700,
  fontSize: "0.82rem",
  cursor: "pointer",
};
const btnPrimario: CSSProperties = {
  ...btn,
  border: "none",
  background: "var(--lgs-azul)",
  color: "white",
};
const btnRojo: CSSProperties = { ...btnPrimario, background: "#c62828" };
const input: CSSProperties = {
  padding: "0.45rem 0.6rem",
  borderRadius: "0.5rem",
  border: "1.5px solid #d8dce6",
  fontSize: "0.88rem",
  width: "100%",
  boxSizing: "border-box",
};
const caja: CSSProperties = {
  border: "1px solid #e3e7f0",
  borderRadius: "0.9rem",
  background: "white",
};
const etiqueta: CSSProperties = { fontSize: "0.78rem", fontWeight: 700, color: "#556" };
const th: CSSProperties = {
  textAlign: "left",
  padding: "0.45rem 0.5rem",
  fontSize: "0.75rem",
  color: "#556",
  borderBottom: "1px solid #e3e7f0",
  whiteSpace: "nowrap",
};
const td: CSSProperties = {
  padding: "0.45rem 0.5rem",
  fontSize: "0.82rem",
  borderBottom: "1px solid #f0f2f7",
};

function isoLocal(d: Date): string {
  return `${String(d.getFullYear())}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

function corta(fecha: string | null): string {
  if (fecha === null) return "—";
  return new Date(`${fecha}T12:00:00`).toLocaleDateString("es", {
    weekday: "short",
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

async function mensaje(res: Response, porDefecto: string): Promise<string> {
  try {
    const d = (await res.json()) as { error?: { message?: string } };
    return d.error?.message ?? porDefecto;
  } catch {
    return porDefecto;
  }
}

/** Por qué una clase no se puede marcar (null = se puede). */
function noSuspendible(s: Sesion, puedePasadas: boolean): string | null {
  if (s.conAsistencia > 0 || s.cerrada || s.repeticion) return "Ya se dictó";
  if (s.yaEmpezo && !puedePasadas) return "Ya empezó";
  return null;
}

function estadoSesion(s: Sesion): { texto: string; color: string } {
  if (s.conAsistencia > 0 || s.cerrada || s.repeticion) {
    return { texto: s.cerrada ? "Registrada" : "Con asistencia", color: "#2e7d32" };
  }
  if (s.yaEmpezo) return { texto: "Pasó sin dictarse", color: "#9a5b00" };
  return { texto: "Programada", color: "#1565c0" };
}

function ListaConflictos({ conflictos }: { conflictos: Conflicto[] }) {
  if (conflictos.length === 0) return null;
  return (
    <ul style={{ margin: "0.3rem 0 0", paddingLeft: "1.1rem", fontSize: "0.78rem" }}>
      {conflictos.slice(0, 8).map((c) => (
        <li key={`${c.documento}-${c.nombre}`}>
          {c.nombre} ({c.documento}) · su contrato termina el {corta(c.finContrato)}
        </li>
      ))}
      {conflictos.length > 8 && <li>… y {String(conflictos.length - 8)} más</li>}
    </ul>
  );
}

function FilaImpacto({ s, resultado }: { s: Impacto; resultado?: Resultado }) {
  const malo = resultado !== undefined ? !resultado.aplicado : s.bloqueo !== null;
  return (
    <div
      style={{
        padding: "0.6rem 0.75rem",
        borderTop: "1px solid #eef0f6",
        background: malo ? "#fff7e6" : "white",
      }}
    >
      <div style={{ display: "flex", gap: "0.6rem", alignItems: "center", flexWrap: "wrap" }}>
        <Bandera pais={s.pais} alto={13} />
        <strong>
          {CURSO[s.curso] ?? s.curso} · {s.salon}
        </strong>
        <span style={{ color: "#667" }}>{s.campania}</span>
        <span style={{ color: "#667" }}>· {String(s.alumnos)} niño(s)</span>
        {resultado !== undefined && (
          <span style={{ fontWeight: 700, color: resultado.aplicado ? "#2e7d32" : "#c62828" }}>
            {resultado.aplicado ? "✔ Suspendido" : "✖ No se suspendió"}
          </span>
        )}
      </div>
      <div style={{ fontSize: "0.8rem", marginTop: "0.25rem" }}>
        Suspende: <strong>{s.fechas.map(corta).join(", ")}</strong>.{" "}
        {s.pasadas.length > 0 && (
          <>Clase(s) pasada(s) sin dictar que se borran: {s.pasadas.map(corta).join(", ")}. </>
        )}
        {s.agrega.length > 0 && <>Se agrega al final: {s.agrega.map(corta).join(", ")}. </>}
        Última sesión: {corta(s.finActual)} → <strong>{corta(s.finNuevo)}</strong>
      </div>
      {(resultado?.error ?? s.bloqueo) && (
        <div style={{ fontSize: "0.8rem", color: "#9a5b00", marginTop: "0.25rem" }}>
          ⚠ {resultado?.error ?? s.bloqueo}
        </div>
      )}
      {resultado === undefined && s.bloqueo === null && s.conflictos.length > 0 && (
        <div style={{ fontSize: "0.8rem", color: "#9a5b00", marginTop: "0.25rem" }}>
          ⚠ Con el nuevo fin, {String(s.conflictos.length)} niño(s) ya no alcanzan a terminar el
          curso antes de que venza su contrato:
          <ListaConflictos conflictos={s.conflictos} />
        </div>
      )}
    </div>
  );
}

function ModalSuspender(props: {
  items: { classroomId: string; fecha: string }[];
  motivoMin: number;
  motivoMax: number;
  onClose: () => void;
  onHecho: () => void;
}) {
  const [motivo, setMotivo] = useState("");
  const [previo, setPrevio] = useState<Impacto[] | null>(null);
  const [resultados, setResultados] = useState<Resultado[] | null>(null);
  const [aceptar, setAceptar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vigente = true;
    void (async () => {
      const res = await apiFetch("/api/scheduling/suspensiones/previo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: props.items }),
      });
      if (!vigente) return;
      if (!res.ok) {
        setError(await mensaje(res, "No se pudo revisar el impacto."));
        return;
      }
      setPrevio(((await res.json()) as { salones: Impacto[] }).salones);
    })();
    return () => {
      vigente = false;
    };
  }, [props.items]);

  const aplicables = previo?.filter((s) => s.bloqueo === null) ?? [];
  const conConflicto = aplicables.filter((s) => s.conflictos.length > 0);

  async function confirmar() {
    setError(null);
    const m = motivo.trim();
    if (m.length < props.motivoMin) {
      setError(`El motivo es obligatorio (mínimo ${String(props.motivoMin)} caracteres).`);
      return;
    }
    setOcupado(true);
    const salonesOk = new Set(aplicables.map((s) => s.classroomId));
    const res = await apiFetch("/api/scheduling/suspensiones", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: props.items.filter((i) => salonesOk.has(i.classroomId)),
        motivo: m,
        aceptarConflictos: aceptar,
      }),
    });
    setOcupado(false);
    if (!res.ok) {
      setError(await mensaje(res, "No se pudo suspender."));
      return;
    }
    setResultados(((await res.json()) as { resultados: Resultado[] }).resultados);
    props.onHecho();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20,24,40,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        zIndex: 50,
      }}
    >
      <div
        style={{
          ...caja,
          width: "min(48rem, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "1.2rem",
        }}
      >
        <h2 style={{ margin: 0 }}>⏸ Suspender {String(props.items.length)} clase(s)</h2>
        <p style={{ margin: "0.4rem 0 0.8rem", color: "#556", fontSize: "0.88rem" }}>
          Esas clases no se dictan y cada una se corre AL FINAL del curso, para todos los niños del
          salón. El total de sesiones se conserva y la lección que no se dio pasa a la clase
          siguiente. Lo ya dictado no se toca.
        </p>

        {error !== null && (
          <div style={{ color: "#c62828", fontSize: "0.85rem", marginBottom: "0.6rem" }}>
            {error}
          </div>
        )}
        {previo === null && error === null && <p>Revisando el impacto…</p>}

        {previo !== null && resultados === null && (
          <>
            <div style={{ ...caja, overflow: "hidden" }}>
              {previo.map((s) => (
                <FilaImpacto key={s.classroomId} s={s} />
              ))}
            </div>
            {aplicables.length < previo.length && (
              <p style={{ fontSize: "0.82rem", color: "#9a5b00" }}>
                {String(previo.length - aplicables.length)} salón(es) con ⚠ no se suspenderán.
              </p>
            )}
            {conConflicto.length > 0 && (
              <label
                style={{
                  display: "flex",
                  gap: "0.5rem",
                  alignItems: "flex-start",
                  fontSize: "0.85rem",
                  margin: "0.7rem 0",
                }}
              >
                <input
                  type="checkbox"
                  checked={aceptar}
                  onChange={(e) => setAceptar(e.target.checked)}
                />
                <span>
                  Entiendo que en {String(conConflicto.length)} salón(es) hay niños cuyo contrato
                  vence antes del nuevo fin, y suspendo igual. Sin marcar, esos salones no se
                  suspenden.
                </span>
              </label>
            )}
            {aplicables.length > 0 && (
              <label style={{ display: "block", marginTop: "0.7rem" }}>
                <span style={etiqueta}>Motivo (obligatorio)</span>
                <textarea
                  style={{ ...input, minHeight: "4rem" }}
                  value={motivo}
                  maxLength={props.motivoMax}
                  onChange={(e) => setMotivo(e.target.value)}
                  placeholder="Ej.: corte de luz en la zona del guía"
                />
              </label>
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "0.5rem",
                marginTop: "1rem",
              }}
            >
              <button type="button" style={btn} onClick={props.onClose} disabled={ocupado}>
                Cancelar
              </button>
              <button
                type="button"
                style={btnRojo}
                onClick={() => void confirmar()}
                disabled={ocupado || aplicables.length === 0}
              >
                {ocupado ? "Suspendiendo…" : "Confirmar y suspender"}
              </button>
            </div>
          </>
        )}

        {resultados !== null && (
          <>
            <div style={{ ...caja, overflow: "hidden" }}>
              {resultados.map((r) => (
                <FilaImpacto key={r.classroomId} s={r} resultado={r} />
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1rem" }}>
              <button type="button" style={btnPrimario} onClick={props.onClose}>
                Cerrar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function ModalReceso(props: {
  items: { classroomId: string; fecha: string }[];
  desde: string;
  hasta: string;
  config: DatosResesos;
  onClose: () => void;
  onHecho: () => void;
}) {
  const [referencia, setReferencia] = useState("");
  const [motivo, setMotivo] = useState("");
  const [previo, setPrevio] = useState<{ dias: number; salones: ImpactoReceso[] } | null>(null);
  const [resultados, setResultados] = useState<ResultadoReceso[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);

  useEffect(() => {
    let vigente = true;
    void (async () => {
      const res = await apiFetch("/api/scheduling/resesos/previo", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ items: props.items, desde: props.desde, hasta: props.hasta }),
      });
      if (!vigente) return;
      if (!res.ok) {
        setError(await mensaje(res, "No se pudo revisar el impacto."));
        return;
      }
      setPrevio((await res.json()) as { dias: number; salones: ImpactoReceso[] });
    })();
    return () => {
      vigente = false;
    };
  }, [props.items, props.desde, props.hasta]);

  const aplicables = previo?.salones.filter((s) => s.bloqueo === null) ?? [];
  const ninos = aplicables.reduce((n, s) => n + s.ninosAExtender, 0);

  async function confirmar() {
    setError(null);
    if (referencia.trim().length < props.config.referenciaMin) {
      setError(
        `La referencia es obligatoria (mínimo ${String(props.config.referenciaMin)} caracteres).`,
      );
      return;
    }
    if (motivo.trim().length < 5) {
      setError("El motivo es obligatorio (mínimo 5 caracteres).");
      return;
    }
    setOcupado(true);
    const salonesOk = new Set(aplicables.map((s) => s.classroomId));
    const res = await apiFetch("/api/scheduling/resesos", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        items: props.items.filter((i) => salonesOk.has(i.classroomId)),
        desde: props.desde,
        hasta: props.hasta,
        referencia: referencia.trim(),
        motivo: motivo.trim(),
      }),
    });
    setOcupado(false);
    if (!res.ok) {
      setError(await mensaje(res, "No se pudo crear el receso."));
      return;
    }
    setResultados(((await res.json()) as { salones: ResultadoReceso[] }).salones);
    props.onHecho();
  }

  return (
    <div
      role="dialog"
      aria-modal="true"
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(20,24,40,0.45)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        padding: "1rem",
        zIndex: 50,
      }}
    >
      <div
        style={{
          ...caja,
          width: "min(48rem, 100%)",
          maxHeight: "90vh",
          overflowY: "auto",
          padding: "1.2rem",
        }}
      >
        <h2 style={{ margin: 0 }}>🏖 Crear receso</h2>
        <p style={{ margin: "0.4rem 0 0.8rem", color: "#556", fontSize: "0.88rem" }}>
          Del <strong>{corta(props.desde)}</strong> al <strong>{corta(props.hasta)}</strong>
          {previo !== null && (
            <>
              {" "}
              (<strong>{String(previo.dias)} día(s)</strong>)
            </>
          )}
          : las {String(props.items.length)} clase(s) marcadas no se dictan y se corren al final del
          curso, y el final del contrato de los niños de esos salones se corre esos mismos días.
        </p>

        {error !== null && (
          <div style={{ color: "#c62828", fontSize: "0.85rem", marginBottom: "0.6rem" }}>
            {error}
          </div>
        )}
        {previo === null && error === null && <p>Revisando el impacto…</p>}

        {previo !== null && resultados === null && (
          <>
            <div style={{ ...caja, overflow: "hidden" }}>
              {previo.salones.map((s) => (
                <div key={s.classroomId}>
                  <FilaImpacto s={s} />
                  {s.bloqueo === null && (
                    <div style={{ padding: "0 0.75rem 0.6rem", fontSize: "0.8rem" }}>
                      Contratos que se corren: <strong>{String(s.ninosAExtender)}</strong> niño(s)
                      con matrícula activa (+{String(previo.dias)} día(s)).
                    </div>
                  )}
                </div>
              ))}
            </div>
            {aplicables.length < previo.salones.length && (
              <p style={{ fontSize: "0.82rem", color: "#9a5b00" }}>
                {String(previo.salones.length - aplicables.length)} salón(es) con ⚠ no entran en el
                receso (ni sus niños).
              </p>
            )}
            {aplicables.length > 0 && (
              <>
                <label style={{ display: "block", marginTop: "0.7rem" }}>
                  <span style={etiqueta}>Referencia (nombre del receso) *</span>
                  <input
                    style={input}
                    value={referencia}
                    maxLength={props.config.referenciaMax}
                    onChange={(e) => setReferencia(e.target.value)}
                    placeholder="Ej.: Receso de fin de año 2026"
                  />
                </label>
                <label style={{ display: "block", marginTop: "0.6rem" }}>
                  <span style={etiqueta}>Motivo (obligatorio)</span>
                  <textarea
                    style={{ ...input, minHeight: "3.5rem" }}
                    value={motivo}
                    maxLength={props.config.motivoMax}
                    onChange={(e) => setMotivo(e.target.value)}
                    placeholder="Ej.: vacaciones de fin de año"
                  />
                </label>
                <p style={{ fontSize: "0.8rem", color: "#9a5b00" }}>
                  Se correrá el final de {String(ninos)} contrato(s). Si el contrato viene de LGS,
                  LGS se extiende primero.
                </p>
              </>
            )}
            <div
              style={{
                display: "flex",
                justifyContent: "flex-end",
                gap: "0.5rem",
                marginTop: "1rem",
              }}
            >
              <button type="button" style={btn} onClick={props.onClose} disabled={ocupado}>
                Cancelar
              </button>
              <button
                type="button"
                style={btnRojo}
                onClick={() => void confirmar()}
                disabled={ocupado || aplicables.length === 0}
              >
                {ocupado ? "Creando receso…" : "Confirmar y crear receso"}
              </button>
            </div>
          </>
        )}

        {resultados !== null && (
          <>
            <div style={{ ...caja, overflow: "hidden" }}>
              {resultados.map((r) => (
                <div key={r.classroomId}>
                  <FilaImpacto s={r} resultado={r} />
                  {r.aplicado && (
                    <div style={{ padding: "0 0.75rem 0.6rem", fontSize: "0.8rem" }}>
                      Contratos corridos: <strong>{String(r.ninosExtendidos ?? 0)}</strong>
                      {(r.ninosConError?.length ?? 0) > 0 && (
                        <div style={{ color: "#c62828" }}>
                          No se pudo correr el contrato de:{" "}
                          {(r.ninosConError ?? [])
                            .map((n) => `${n.nombre} (${n.documento}): ${n.error}`)
                            .join("; ")}
                          . Hazlo desde su ficha con «Extender vigencia».
                        </div>
                      )}
                    </div>
                  )}
                </div>
              ))}
            </div>
            <div style={{ display: "flex", justifyContent: "flex-end", marginTop: "1rem" }}>
              <button type="button" style={btnPrimario} onClick={props.onClose}>
                Cerrar
              </button>
            </div>
          </>
        )}
      </div>
    </div>
  );
}

function MultiSelect(props: {
  etiqueta: string;
  opciones: { valor: string; texto: string }[];
  valores: string[];
  onChange: (v: string[]) => void;
}) {
  return (
    <label style={{ display: "block" }}>
      <span style={etiqueta}>
        {props.etiqueta}{" "}
        {props.valores.length > 0 ? `(${String(props.valores.length)})` : "(Todos)"}
      </span>
      <select
        multiple
        style={{ ...input, height: "6.2rem" }}
        value={props.valores}
        onChange={(e) => props.onChange([...e.target.selectedOptions].map((o) => o.value))}
      >
        {props.opciones.map((o) => (
          <option key={o.valor} value={o.valor}>
            {o.texto}
          </option>
        ))}
      </select>
    </label>
  );
}

function SuspensionesContenido() {
  const [hoy] = useState(() => isoLocal(new Date()));
  const [datos, setDatos] = useState<Datos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  const [cargando, setCargando] = useState(false);

  const [campaignId, setCampaignId] = useState("");
  const [cursos, setCursos] = useState<string[]>([]);
  const [salones, setSalones] = useState<string[]>([]);
  const [guias, setGuias] = useState<string[]>([]);
  const [desde, setDesde] = useState(hoy);
  const [hasta, setHasta] = useState("");
  const [buscado, setBuscado] = useState(false);
  const [marcadas, setMarcadas] = useState<Set<string>>(new Set());
  const [modal, setModal] = useState<{ classroomId: string; fecha: string }[] | null>(null);
  const [reactivando, setReactivando] = useState<string | null>(null);
  const [modo, setModo] = useState<"suspension" | "receso">("suspension");
  const [resesos, setResesos] = useState<DatosResesos | null>(null);
  const [modalReceso, setModalReceso] = useState<{ classroomId: string; fecha: string }[] | null>(
    null,
  );

  const cargar = useCallback(
    async (buscar: boolean) => {
      setError(null);
      setCargando(true);
      const q = new URLSearchParams();
      if (campaignId !== "") q.set("campaignId", campaignId);
      if (buscar) {
        q.set("desde", desde);
        q.set("hasta", hasta !== "" ? hasta : desde);
        if (cursos.length > 0) q.set("cursos", cursos.join(","));
        if (salones.length > 0) q.set("salones", salones.join(","));
        if (guias.length > 0) q.set("guias", guias.join(","));
      }
      const res = await apiFetch(`/api/scheduling/suspensiones?${q.toString()}`);
      setCargando(false);
      if (!res.ok) {
        setError(await mensaje(res, "No se pudo cargar."));
        return;
      }
      setDatos((await res.json()) as Datos);
      setMarcadas(new Set());
      if (buscar) setBuscado(true);
    },
    [campaignId, cursos, salones, guias, desde, hasta],
  );

  // Al entrar: catálogos y suspensiones registradas. Las clases, con "Buscar sesiones".
  useEffect(() => {
    let vigente = true;
    void (async () => {
      const res = await apiFetch("/api/scheduling/suspensiones");
      if (!vigente) return;
      if (!res.ok) {
        setError(await mensaje(res, "No se pudo cargar."));
        return;
      }
      setDatos((await res.json()) as Datos);
    })();
    return () => {
      vigente = false;
    };
  }, []);

  const cargarResesos = useCallback(async () => {
    const res = await apiFetch("/api/scheduling/resesos");
    // Sin la opción de Resesos, la pestaña simplemente no aparece.
    if (res.ok) setResesos((await res.json()) as DatosResesos);
  }, []);
  useEffect(() => {
    let vigente = true;
    void (async () => {
      const res = await apiFetch("/api/scheduling/resesos");
      if (vigente && res.ok) setResesos((await res.json()) as DatosResesos);
    })();
    return () => {
      vigente = false;
    };
  }, []);

  const salonesFiltrados = useMemo(
    () =>
      (datos?.opciones.salones ?? []).filter(
        (s) =>
          (campaignId === "" || s.campaignId === campaignId) &&
          (cursos.length === 0 || cursos.includes(s.curso)),
      ),
    [datos, campaignId, cursos],
  );
  const opcionesGuia = useMemo(() => {
    const m = new Map<string, string>();
    for (const s of salonesFiltrados) {
      if (s.guiaUserId !== null) m.set(s.guiaUserId, s.guia ?? "—");
    }
    return [...m]
      .sort((a, b) => a[1].localeCompare(b[1]))
      .map(([valor, texto]) => ({ valor, texto }));
  }, [salonesFiltrados]);

  const sesiones = datos?.sesiones ?? [];
  const puedePasadas = datos?.puedePasadas ?? false;
  const seleccionables = sesiones.filter((s) => noSuspendible(s, puedePasadas) === null);
  const todas = seleccionables.length > 0 && seleccionables.every((s) => marcadas.has(s.id));

  function alternar(id: string) {
    setMarcadas((m) => {
      const n = new Set(m);
      if (n.has(id)) n.delete(id);
      else n.add(id);
      return n;
    });
  }

  function limpiar() {
    setCampaignId("");
    setCursos([]);
    setSalones([]);
    setGuias([]);
    setDesde(hoy);
    setHasta("");
    setBuscado(false);
    setMarcadas(new Set());
    setDatos((d) => (d === null ? d : { ...d, sesiones: [] }));
  }

  function abrirModal() {
    const items = new Map<string, { classroomId: string; fecha: string }>();
    for (const s of sesiones) {
      if (marcadas.has(s.id)) {
        items.set(`${s.classroomId}|${s.fecha}`, { classroomId: s.classroomId, fecha: s.fecha });
      }
    }
    setModal([...items.values()]);
  }

  function abrirModalReceso() {
    const items = new Map<string, { classroomId: string; fecha: string }>();
    for (const s of sesiones) {
      if (marcadas.has(s.id)) {
        items.set(`${s.classroomId}|${s.fecha}`, { classroomId: s.classroomId, fecha: s.fecha });
      }
    }
    setModalReceso([...items.values()]);
  }

  async function reactivar(r: Registrada) {
    if (
      !window.confirm(
        `¿Reactivar la clase del ${corta(r.fecha)} en ${r.salon}? Esa fecha vuelve a dictarse y se quita la sesión que se había agregado al final.`,
      )
    ) {
      return;
    }
    setReactivando(r.id);
    setAviso(null);
    const res = await apiFetch(`/api/scheduling/suspensiones/${r.id}/reactivar`, {
      method: "POST",
    });
    setReactivando(null);
    if (!res.ok) {
      setAviso(await mensaje(res, "No se pudo reactivar."));
      return;
    }
    const d = (await res.json()) as { finDespues: string | null };
    setAviso(
      `Reactivada: el ${corta(r.fecha)} vuelve a dictarse en ${r.salon}. Última sesión: ${corta(d.finDespues)}.`,
    );
    await cargar(buscado);
  }

  function csvRegistradas() {
    descargarCsv(
      "suspensiones.csv",
      ["fecha", "campania", "curso", "salon", "pais", "motivo", "pasada", "por", "registrada"],
      (datos?.registradas ?? []).map((r) => [
        r.fecha,
        r.campania,
        r.curso,
        r.salon,
        r.pais,
        r.motivo,
        r.pasada ? "si" : "no",
        r.creadoPor ?? "",
        r.creadoEn,
      ]),
    );
  }

  return (
    <div style={{ padding: "1.2rem", maxWidth: "72rem" }}>
      <Link href="/panel/sesiones" style={{ fontSize: "0.85rem" }}>
        ← Volver a Sesiones
      </Link>
      <h1 style={{ margin: "0.4rem 0 0.2rem" }}>
        {modo === "receso" ? "Resesos" : "Suspensiones"}
      </h1>
      {resesos !== null && (
        <div style={{ display: "flex", gap: "0.4rem", margin: "0.4rem 0 0.8rem" }}>
          <button
            type="button"
            style={modo === "suspension" ? btnPrimario : btn}
            onClick={() => setModo("suspension")}
          >
            ⏸ Suspensiones
          </button>
          <button
            type="button"
            style={modo === "receso" ? btnPrimario : btn}
            onClick={() => setModo("receso")}
          >
            🏖 Resesos
          </button>
        </div>
      )}
      <p style={{ margin: "0 0 1rem", color: "#556" }}>
        {modo === "receso" ? (
          <>
            Receso: las clases del rango (Desde – Hasta) no se dictan y se corren al final del
            curso, y además el <strong>final del contrato</strong> de los niños de esos salones se
            corre los días del receso. Pide una referencia (el nombre del receso). Busca las
            sesiones con los mismos filtros, márcalas y crea el receso.
          </>
        ) : (
          <>
            Suspender una clase del horario: ese día no se dicta y la sesión se corre al final del
            curso para todos los niños del salón (el total se conserva). Solo se ajustan las
            sesiones futuras; lo ya dictado conserva su asistencia.
          </>
        )}
      </p>

      <div style={{ ...caja, padding: "0.9rem" }}>
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(13rem, 1fr))",
            gap: "0.7rem",
          }}
        >
          <label style={{ display: "block" }}>
            <span style={etiqueta}>Campaña</span>
            <select
              style={input}
              value={campaignId}
              onChange={(e) => {
                setCampaignId(e.target.value);
                setSalones([]);
              }}
            >
              <option value="">Todas</option>
              {(datos?.opciones.campanias ?? []).map((c) => (
                <option key={c.id} value={c.id}>
                  {c.nombre}
                </option>
              ))}
            </select>
            <span style={{ ...etiqueta, display: "block", marginTop: "0.6rem" }}>Curso</span>
            <div style={{ display: "flex", gap: "0.8rem", marginTop: "0.2rem" }}>
              {["JUNIOR", "YOUNGSTER"].map((c) => (
                <label key={c} style={{ fontSize: "0.85rem" }}>
                  <input
                    type="checkbox"
                    checked={cursos.includes(c)}
                    onChange={() => {
                      setSalones([]);
                      setCursos((a) => (a.includes(c) ? a.filter((x) => x !== c) : [...a, c]));
                    }}
                  />{" "}
                  {CURSO[c]}
                </label>
              ))}
            </div>
          </label>
          <MultiSelect
            etiqueta="Salón"
            valores={salones}
            onChange={setSalones}
            opciones={salonesFiltrados.map((s) => ({
              valor: s.id,
              texto: `${CURSO[s.curso] ?? s.curso} ${s.nombre} — ${resumenHorario(s.horario)} (${s.pais})${s.activo ? "" : " · inactivo"}`,
            }))}
          />
          <MultiSelect
            etiqueta="Guía"
            valores={guias}
            onChange={setGuias}
            opciones={opcionesGuia}
          />
          <div>
            <label style={{ display: "block" }}>
              <span style={etiqueta}>Fecha *</span>
              <input
                type="date"
                style={input}
                value={desde}
                onChange={(e) => setDesde(e.target.value)}
              />
            </label>
            <label style={{ display: "block", marginTop: "0.5rem" }}>
              <span style={etiqueta}>Hasta (opcional)</span>
              <input
                type="date"
                style={input}
                value={hasta}
                min={desde}
                onChange={(e) => setHasta(e.target.value)}
              />
            </label>
          </div>
        </div>
        <p style={{ fontSize: "0.75rem", color: "#778", margin: "0.5rem 0 0" }}>
          Ctrl/⌘ + clic para elegir varios salones o guías. Sin elegir = todos. La fecha es la del
          reloj de cada salón.
        </p>
        <div style={{ display: "flex", gap: "0.5rem", marginTop: "0.7rem" }}>
          <button
            type="button"
            style={btnPrimario}
            disabled={cargando || desde === ""}
            onClick={() => void cargar(true)}
          >
            {cargando ? "Buscando…" : "🔍 Buscar sesiones"}
          </button>
          <button type="button" style={btn} onClick={limpiar}>
            Limpiar filtros
          </button>
        </div>
      </div>

      {error !== null && <p style={{ color: "#c62828" }}>{error}</p>}
      {aviso !== null && (
        <p style={{ ...caja, padding: "0.6rem 0.8rem", background: "#eef6ff" }}>{aviso}</p>
      )}

      {buscado && (
        <div style={{ ...caja, marginTop: "1rem", overflowX: "auto" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "0.7rem 0.8rem",
              gap: "0.6rem",
              flexWrap: "wrap",
            }}
          >
            <strong>
              {String(sesiones.length)} clase(s){sesiones.length >= 500 ? " (máximo 500)" : ""}
            </strong>
            {modo === "suspension" && datos?.puedeSuspender === true && (
              <button
                type="button"
                style={btnRojo}
                disabled={marcadas.size === 0}
                onClick={abrirModal}
              >
                ⏸ Suspender seleccionadas ({String(marcadas.size)})
              </button>
            )}
            {modo === "receso" && resesos?.puedeCrear === true && (
              <button
                type="button"
                style={btnRojo}
                disabled={marcadas.size === 0}
                onClick={abrirModalReceso}
              >
                🏖 Crear receso ({String(marcadas.size)} clase(s))
              </button>
            )}
          </div>
          {sesiones.length === 0 ? (
            <p style={{ padding: "0 0.8rem 0.8rem", color: "#667" }}>
              No hay clases del horario con esos filtros.
            </p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={th}>
                    {(modo === "receso"
                      ? resesos?.puedeCrear === true
                      : datos?.puedeSuspender === true) && (
                      <input
                        type="checkbox"
                        aria-label="Seleccionar todas"
                        checked={todas}
                        onChange={() =>
                          setMarcadas(todas ? new Set() : new Set(seleccionables.map((s) => s.id)))
                        }
                      />
                    )}
                  </th>
                  <th style={th}>Fecha</th>
                  <th style={th}>Hora</th>
                  <th style={th}>Campaña</th>
                  <th style={th}>Curso · Salón</th>
                  <th style={th}>Guía</th>
                  <th style={th}>Tipo</th>
                  <th style={th}>Inscritos</th>
                  <th style={th}>Estado</th>
                </tr>
              </thead>
              <tbody>
                {sesiones.map((s) => {
                  const motivo = noSuspendible(s, puedePasadas);
                  const est = estadoSesion(s);
                  return (
                    <tr key={s.id} style={{ opacity: motivo === null ? 1 : 0.6 }}>
                      <td style={td}>
                        {(modo === "receso"
                          ? resesos?.puedeCrear === true
                          : datos?.puedeSuspender === true) && (
                          <input
                            type="checkbox"
                            disabled={motivo !== null}
                            title={motivo ?? "Marcar para suspender"}
                            checked={marcadas.has(s.id)}
                            onChange={() => alternar(s.id)}
                          />
                        )}
                      </td>
                      <td style={td}>{corta(s.fecha)}</td>
                      <td style={td}>{s.hora}</td>
                      <td style={td}>{s.campania}</td>
                      <td style={td}>
                        <Bandera pais={s.pais} alto={11} /> {CURSO[s.curso] ?? s.curso} ·{" "}
                        <Link href={`/panel/calendario/${s.classroomId}`}>{s.salon}</Link>
                      </td>
                      <td style={td}>{s.guia ?? "Sin guía"}</td>
                      <td style={td}>{s.tipo === "CLUB" ? "Club" : "Sesión"}</td>
                      <td style={td}>{String(s.inscritos)}</td>
                      <td style={{ ...td, color: est.color, fontWeight: 700 }}>
                        {est.texto}
                        {motivo !== null && motivo !== "Ya se dictó" && (
                          <span style={{ fontWeight: 400, color: "#778" }}> · {motivo}</span>
                        )}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
          {!puedePasadas && sesiones.some((s) => s.yaEmpezo) && (
            <p style={{ padding: "0 0.8rem 0.8rem", fontSize: "0.78rem", color: "#778" }}>
              Las clases que ya empezaron solo las suspende quien tiene el permiso “Suspender clases
              pasadas que no se dictaron”.
            </p>
          )}
        </div>
      )}

      {modo === "receso" && resesos !== null && (
        <div style={{ ...caja, marginTop: "1.2rem", overflowX: "auto" }}>
          <div style={{ padding: "0.7rem 0.8rem" }}>
            <strong>Resesos registrados ({String(resesos.registrados.length)})</strong>
          </div>
          {resesos.registrados.length === 0 ? (
            <p style={{ padding: "0 0.8rem 0.8rem", color: "#667" }}>Sin resesos.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={th}>Referencia</th>
                  <th style={th}>Desde</th>
                  <th style={th}>Hasta</th>
                  <th style={th}>Días</th>
                  <th style={th}>Salones</th>
                  <th style={th}>Contratos corridos</th>
                  <th style={th}>Motivo</th>
                  <th style={th}>Por</th>
                  <th style={th}>Registrado</th>
                </tr>
              </thead>
              <tbody>
                {resesos.registrados.map((r) => (
                  <tr key={r.id}>
                    <td style={{ ...td, fontWeight: 700 }}>{r.referencia}</td>
                    <td style={td}>{corta(r.desde)}</td>
                    <td style={td}>{corta(r.hasta)}</td>
                    <td style={td}>{String(r.dias)}</td>
                    <td style={td}>
                      {String(r.salonesAplicados)}/{String(r.salones)}
                    </td>
                    <td style={td}>
                      {String(r.ninosExtendidos)}
                      {r.ninosConError > 0 && (
                        <span style={{ color: "#c62828" }}>
                          {" "}
                          · {String(r.ninosConError)} con error
                        </span>
                      )}
                    </td>
                    <td style={td}>{r.motivo}</td>
                    <td style={td}>{r.creadoPor ?? "—"}</td>
                    <td style={td}>{new Date(r.creadoEn).toLocaleString("es")}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {modo === "suspension" && (
        <div style={{ ...caja, marginTop: "1.2rem", overflowX: "auto" }}>
          <div
            style={{
              display: "flex",
              justifyContent: "space-between",
              alignItems: "center",
              padding: "0.7rem 0.8rem",
            }}
          >
            <strong>Suspensiones registradas ({String(datos?.registradas.length ?? 0)})</strong>
            <button
              type="button"
              style={btn}
              onClick={csvRegistradas}
              disabled={(datos?.registradas.length ?? 0) === 0}
            >
              ⬇ CSV
            </button>
          </div>
          {(datos?.registradas.length ?? 0) === 0 ? (
            <p style={{ padding: "0 0.8rem 0.8rem", color: "#667" }}>Sin suspensiones.</p>
          ) : (
            <table style={{ width: "100%", borderCollapse: "collapse" }}>
              <thead>
                <tr>
                  <th style={th}>Fecha</th>
                  <th style={th}>Campaña</th>
                  <th style={th}>Curso · Salón</th>
                  <th style={th}>Motivo</th>
                  <th style={th}>Por</th>
                  <th style={th}>Registrada</th>
                  <th style={th} />
                </tr>
              </thead>
              <tbody>
                {(datos?.registradas ?? []).map((r) => (
                  <tr key={r.id}>
                    <td style={td}>
                      {corta(r.fecha)}
                      {r.pasada && (
                        <span style={{ color: "#9a5b00", fontSize: "0.75rem" }}> · pasada</span>
                      )}
                    </td>
                    <td style={td}>{r.campania}</td>
                    <td style={td}>
                      <Bandera pais={r.pais} alto={11} /> {CURSO[r.curso] ?? r.curso} · {r.salon}
                    </td>
                    <td style={td}>{r.motivo}</td>
                    <td style={td}>{r.creadoPor ?? "—"}</td>
                    <td style={td}>{new Date(r.creadoEn).toLocaleString("es")}</td>
                    <td style={td}>
                      {datos?.puedeSuspender === true && r.reactivable && (
                        <button
                          type="button"
                          style={btn}
                          disabled={reactivando !== null}
                          onClick={() => void reactivar(r)}
                        >
                          {reactivando === r.id ? "…" : "▶ Reactivar"}
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      )}

      {modalReceso !== null && resesos !== null && (
        <ModalReceso
          items={modalReceso}
          desde={desde}
          hasta={hasta !== "" ? hasta : desde}
          config={resesos}
          onClose={() => setModalReceso(null)}
          onHecho={() => {
            void cargar(buscado);
            void cargarResesos();
          }}
        />
      )}

      {modal !== null && datos !== null && (
        <ModalSuspender
          items={modal}
          motivoMin={datos.motivoMin}
          motivoMax={datos.motivoMax}
          onClose={() => setModal(null)}
          onHecho={() => {
            void cargar(buscado);
          }}
        />
      )}
    </div>
  );
}

/** La página es una opción de Roles: sin ella, "No tienes acceso". */
export default function SuspensionesPage() {
  return (
    <ConOpcion op="op.sesiones.suspensiones" volver="/panel/sesiones">
      <SuspensionesContenido />
    </ConOpcion>
  );
}
