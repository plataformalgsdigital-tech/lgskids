import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { env } from "@/platform/config/env";
import { closePool } from "@/platform/db/pool";
import { execute, queryOne, queryRows } from "@/platform/db/query";
import { ValidationError } from "@/platform/errors";
import {
  TICKER_MAX_CARACTERES,
  borrarTicker,
  componerTexto,
  getTicker,
  guardarTicker,
  setTickerActivo,
  tickerVigente,
} from "../application/ticker";

const RUN = env().INTEGRATION_TESTS === "1" && env().DATABASE_URL !== undefined;
const CLAVES = ["ticker_texto", "ticker_color", "ticker_activo"];

describe("componerTexto", () => {
  it("reemplaza o agrega al final con separador", () => {
    expect(componerTexto("Hola", "  Chao   mundo ", "REEMPLAZAR")).toBe("Chao mundo");
    expect(componerTexto("Hola", "Chao", "AGREGAR")).toBe("Hola   ✦   Chao");
    expect(componerTexto("", "Chao", "AGREGAR")).toBe("Chao");
  });
});

describe.runIf(RUN)("ticker (integración)", () => {
  let actor = "";
  let respaldo: { clave: string; valor: string }[] = [];

  beforeAll(async () => {
    const u = await queryOne<{ id: string }>(
      `SELECT id FROM identity_user WHERE username = 'sistema-lgs'`,
    );
    actor = u?.id ?? "";
    respaldo = await queryRows<{ clave: string; valor: string }>(
      `SELECT clave, valor FROM platform_config WHERE clave = ANY($1)`,
      [CLAVES],
    );
    await execute(`DELETE FROM platform_config WHERE clave = ANY($1)`, [CLAVES]);
  });

  afterAll(async () => {
    await execute(`DELETE FROM platform_config WHERE clave = ANY($1)`, [CLAVES]);
    for (const r of respaldo) {
      await execute(
        `INSERT INTO platform_config (clave, valor, actualizado_por, actualizado_en) VALUES ($1, $2, $3, CURRENT_TIMESTAMP)`,
        [r.clave, r.valor, actor],
      );
    }
    await closePool();
  });

  it("apagado y sin texto no muestra nada", async () => {
    expect(await tickerVigente()).toBeNull();
  });

  it("publica, agrega, apaga y borra", async () => {
    await guardarTicker({
      actorUserId: actor,
      texto: "Feliz Navidad",
      modo: "REEMPLAZAR",
      color: "#00eeff",
      activo: true,
    });
    expect(await tickerVigente()).toEqual({ texto: "Feliz Navidad", color: "#00eeff" });

    await guardarTicker({
      actorUserId: actor,
      texto: "Regresamos el 11",
      modo: "AGREGAR",
      color: "#00eeff",
      activo: true,
    });
    expect((await getTicker()).texto).toBe("Feliz Navidad   ✦   Regresamos el 11");

    await setTickerActivo(false, actor);
    expect(await tickerVigente()).toBeNull();
    expect((await getTicker()).texto).toContain("Feliz Navidad");

    await borrarTicker(actor);
    expect((await getTicker()).texto).toBe("");
  });

  it("rechaza color inválido y texto demasiado largo", async () => {
    await expect(
      guardarTicker({
        actorUserId: actor,
        texto: "x",
        modo: "REEMPLAZAR",
        color: "rojo",
        activo: true,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
    await expect(
      guardarTicker({
        actorUserId: actor,
        texto: "x".repeat(TICKER_MAX_CARACTERES + 1),
        modo: "REEMPLAZAR",
        color: "#ffffff",
        activo: true,
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });
});
