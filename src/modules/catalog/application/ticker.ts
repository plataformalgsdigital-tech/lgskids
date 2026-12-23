import { registrarAuditoria } from "@/modules/audit";
import { execute, queryOne } from "@/platform/db/query";
import { ValidationError } from "@/platform/errors";

/**
 * Ticker: el texto que se desplaza bajo el encabezado del panel (como el de LGS
 * y MOSAICO). Un solo mensaje, con color de texto, que administración
 * REEMPLAZA o al que AGREGA al final, y prende/apaga sin despliegue.
 *
 * Vive en `platform_config` (clave/valor): es un ajuste, no un archivo.
 * El texto es público para quien tenga sesión; no contiene datos de nadie.
 */

const CLAVE_TEXTO = "ticker_texto";
const CLAVE_COLOR = "ticker_color";
const CLAVE_ACTIVO = "ticker_activo";

export const TICKER_MAX_CARACTERES = 1000;
export const TICKER_COLOR_DEFECTO = "#ffffff";

const COLOR = /^#[0-9a-fA-F]{6}$/;

export type Ticker = {
  texto: string;
  color: string;
  activo: boolean;
  actualizadoEn: string | null;
};

export type ModoTicker = "REEMPLAZAR" | "AGREGAR";

async function leer(clave: string) {
  return queryOne<{ valor: string; actualizado_en: string }>(
    `SELECT valor, actualizado_en::text AS actualizado_en FROM platform_config WHERE clave = $1`,
    [clave],
  );
}

async function escribir(clave: string, valor: string, actorUserId: string) {
  await execute(
    `INSERT INTO platform_config (clave, valor, actualizado_por, actualizado_en)
     VALUES ($1, $2, $3, CURRENT_TIMESTAMP)
     ON CONFLICT (clave) DO UPDATE
       SET valor = EXCLUDED.valor,
           actualizado_por = EXCLUDED.actualizado_por,
           actualizado_en = CURRENT_TIMESTAMP`,
    [clave, valor, actorUserId],
  );
}

/** Estado completo para el panel de administración. */
export async function getTicker(): Promise<Ticker> {
  const [texto, color, activo] = await Promise.all([
    leer(CLAVE_TEXTO),
    leer(CLAVE_COLOR),
    leer(CLAVE_ACTIVO),
  ]);
  const colorValido = color !== null && COLOR.test(color.valor);
  return {
    texto: texto?.valor ?? "",
    color: colorValido ? color.valor : TICKER_COLOR_DEFECTO,
    activo: activo?.valor === "true",
    actualizadoEn: texto?.actualizado_en ?? null,
  };
}

/** Lo que ve el panel: null si está apagado o no hay texto. */
export async function tickerVigente(): Promise<{ texto: string; color: string } | null> {
  const t = await getTicker();
  if (!t.activo || t.texto.trim() === "") return null;
  return { texto: t.texto, color: t.color };
}

/** Une el texto nuevo al final del actual con un separador visible. */
export function componerTexto(actual: string, nuevo: string, modo: ModoTicker): string {
  const limpio = nuevo.replace(/\s+/g, " ").trim();
  if (modo === "REEMPLAZAR" || actual.trim() === "") return limpio;
  return `${actual.trim()}   ✦   ${limpio}`;
}

export async function guardarTicker(input: {
  actorUserId: string;
  texto: string;
  modo: ModoTicker;
  color: string;
  activo: boolean;
}): Promise<Ticker> {
  if (!COLOR.test(input.color)) throw new ValidationError("Color inválido (usa #RRGGBB).");
  const actual = await getTicker();
  const texto = componerTexto(actual.texto, input.texto, input.modo);
  if (texto.length > TICKER_MAX_CARACTERES) {
    throw new ValidationError(
      `El mensaje queda en ${String(texto.length)} caracteres; el máximo es ${String(TICKER_MAX_CARACTERES)}.`,
    );
  }
  await escribir(CLAVE_TEXTO, texto, input.actorUserId);
  await escribir(CLAVE_COLOR, input.color, input.actorUserId);
  await escribir(CLAVE_ACTIVO, input.activo ? "true" : "false", input.actorUserId);
  await registrarAuditoria({
    actorUserId: input.actorUserId,
    accion: "catalog.ticker_guardado",
    entidad: "platform_config",
    entidadId: "ticker",
    payload: { modo: input.modo, activo: input.activo, color: input.color, largo: texto.length },
  });
  return getTicker();
}

/** Prende o apaga el ticker sin tocar su texto. */
export async function setTickerActivo(activo: boolean, actorUserId: string): Promise<Ticker> {
  await escribir(CLAVE_ACTIVO, activo ? "true" : "false", actorUserId);
  return getTicker();
}

/** Cambia solo el color. */
export async function setTickerColor(color: string, actorUserId: string): Promise<Ticker> {
  if (!COLOR.test(color)) throw new ValidationError("Color inválido (usa #RRGGBB).");
  await escribir(CLAVE_COLOR, color, actorUserId);
  return getTicker();
}

/** Borra el mensaje (queda apagado). */
export async function borrarTicker(actorUserId: string): Promise<Ticker> {
  await escribir(CLAVE_TEXTO, "", actorUserId);
  await escribir(CLAVE_ACTIVO, "false", actorUserId);
  return getTicker();
}
