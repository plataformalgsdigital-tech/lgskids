import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { env } from "@/platform/config/env";
import { closePool } from "@/platform/db/pool";
import { execute, queryOne, queryRows } from "@/platform/db/query";
import { newId } from "@/platform/ids";
import { crearSalon, regenerarSesiones } from "../application/gestion-salones";
import {
  previoSuspension,
  reactivarSuspension,
  suspenderDia,
  suspenderSesiones,
  suspensionesRegistradas,
} from "../application/suspensiones";

/**
 * INTEGRACIÓN de Sesiones › Suspensiones (2026-12-07). Lo que importa:
 *  - suspender corre la clase al final conservando el total, SIN borrar lo dictado
 *    (antes se regeneraba el salón entero y la asistencia caía en cascada);
 *  - una clase pasada solo con permiso y solo si no se dictó;
 *  - reactivar devuelve la fecha y quita la sesión agregada al final;
 *  - regenerar con el curso en marcha no toca lo dictado.
 * Salón propio de DOMINGO (ningún salón real dicta domingo) con la ventana alrededor
 * de HOY, para tener sesiones pasadas y futuras.
 */
const RUN = env().INTEGRATION_TESTS === "1" && env().DATABASE_URL !== undefined;

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function sumarDias(fecha: string, dias: number): string {
  return iso(new Date(Date.parse(`${fecha}T12:00:00Z`) + dias * 86_400_000));
}

interface Fila {
  id: string;
  fecha: string;
  numero: number;
  pasada: boolean;
}

describe.runIf(RUN)("suspensiones (integración)", () => {
  let actor: string;
  let campaignId: string;
  let courseId: string;
  let classroomId: string;

  async function sesiones(): Promise<Fila[]> {
    return queryRows<Fila>(
      `SELECT id, fecha::text AS fecha, numero, (starts_at <= now()) AS pasada
         FROM scheduling_session WHERE classroom_id = $1 AND slot_id IS NOT NULL
        ORDER BY starts_at`,
      [classroomId],
    );
  }

  beforeAll(async () => {
    const u = await queryOne<{ id: string }>(
      `SELECT id FROM identity_user ORDER BY (username = 'sistema-lgs') DESC, created_at LIMIT 1`,
    );
    actor = u!.id;
    const hoy = iso(new Date());
    // Ventana: 6 semanas atrás → 8 semanas adelante (≈ 6 domingos pasados, 8 futuros).
    const inicio = sumarDias(hoy, -42);
    const fin = sumarDias(hoy, 56);
    campaignId = newId();
    courseId = newId();
    await execute(
      `INSERT INTO catalog_campaign (id, nombre, inicio, fin, final_venta, updated_at)
       VALUES ($1, $2, $3::date, $4::date, $3::date, now())`,
      [campaignId, `IT Susp ${campaignId.slice(0, 8)}`, inicio, fin],
    );
    await execute(
      `INSERT INTO catalog_course (id, campaign_id, tipo, inicio, final_curso, updated_at)
       VALUES ($1, $2, 'JUNIOR', $3::date, $4::date, now())`,
      [courseId, campaignId, inicio, fin],
    );
    const r = await crearSalon({
      actorUserId: actor,
      courseId,
      nombre: "IT Suspensiones Domingo",
      cupo: 12,
      timezone: "America/Bogota",
      holidayCountry: "CO",
      slots: [{ tipo: "SESION", diaSemana: 0, horaLocal: "10:00" }],
    });
    classroomId = r.id;
  });

  afterAll(async () => {
    if (classroomId !== undefined) {
      await execute(`DELETE FROM scheduling_classroom WHERE id = $1`, [classroomId]);
    }
    await execute(`DELETE FROM catalog_campaign WHERE id = $1`, [campaignId]);
    await closePool();
  });

  it("hay sesiones pasadas y futuras (si no, la prueba no prueba nada)", async () => {
    const s = await sesiones();
    expect(s.some((x) => x.pasada)).toBe(true);
    expect(s.some((x) => !x.pasada)).toBe(true);
  });

  it("suspender una futura: previo y aplicación coinciden, total intacto y lo dictado conserva su id", async () => {
    const antes = await sesiones();
    const dictada = antes.find((x) => x.pasada)!;
    await execute(`UPDATE scheduling_session SET cerrada_en = now() WHERE id = $1`, [dictada.id]);
    const objetivo = antes.find((x) => !x.pasada)!;

    const [previo] = await previoSuspension({
      items: [{ classroomId, fecha: objetivo.fecha }],
      permitirPasadas: false,
      countryScope: null,
    });
    expect(previo?.bloqueo).toBeNull();
    expect(previo?.quita).toEqual([objetivo.fecha]);
    expect(previo?.agrega).toHaveLength(1);
    expect(previo!.finNuevo! > previo!.finActual!).toBe(true);

    const r = await suspenderDia({
      actorUserId: actor,
      countryScope: null,
      classroomId,
      fecha: objetivo.fecha,
      motivo: "prueba de suspensión",
      permitirPasadas: false,
    });
    expect(r.aplicado).toBe(true);
    expect(r.finNuevo).toBe(previo?.finNuevo);

    const despues = await sesiones();
    expect(despues).toHaveLength(antes.length);
    expect(despues.some((x) => x.fecha === objetivo.fecha)).toBe(false);
    expect(despues.some((x) => x.id === dictada.id)).toBe(true); // lo dictado no se recreó
    expect(despues.map((x) => x.numero)).toEqual(despues.map((_, i) => i + 1));

    const reg = await suspensionesRegistradas({ countryScope: null, campaignId });
    expect(reg.find((x) => x.fecha === objetivo.fecha)?.reactivable).toBe(true);
  });

  it("no se suspende dos veces la misma fecha ni un día sin clase", async () => {
    const reg = await suspensionesRegistradas({ countryScope: null, campaignId });
    const ya = reg[0]!.fecha;
    const [p] = await previoSuspension({
      items: [
        { classroomId, fecha: ya },
        { classroomId, fecha: sumarDias(ya, 1) }, // lunes: el salón no dicta
      ],
      permitirPasadas: false,
      countryScope: null,
    });
    expect(p?.bloqueo).toContain("Ya está suspendido");
    expect(p?.bloqueo).toContain("No tiene clase");
  });

  it("una clase pasada: sin permiso no; dictada nunca; sin dictar sí, conservando el total", async () => {
    const antes = await sesiones();
    const pasadas = antes.filter((x) => x.pasada);
    const cerrada = await queryOne<{ fecha: string }>(
      `SELECT fecha::text AS fecha FROM scheduling_session
        WHERE classroom_id = $1 AND cerrada_en IS NOT NULL`,
      [classroomId],
    );
    const libre = pasadas.find((x) => x.fecha !== cerrada?.fecha)!;

    const sinPermiso = await suspenderSesiones({
      actorUserId: actor,
      countryScope: null,
      items: [{ classroomId, fecha: libre.fecha }],
      motivo: "no se dictó",
      permitirPasadas: false,
      aceptarConflictos: false,
    });
    expect(sinPermiso[0]?.aplicado).toBe(false);
    expect(sinPermiso[0]?.error).toContain("ya empezó");

    const dictada = await suspenderSesiones({
      actorUserId: actor,
      countryScope: null,
      items: [{ classroomId, fecha: cerrada!.fecha }],
      motivo: "no se dictó",
      permitirPasadas: true,
      aceptarConflictos: false,
    });
    expect(dictada[0]?.error).toContain("ya se dictó");

    const ok = await suspenderSesiones({
      actorUserId: actor,
      countryScope: null,
      items: [{ classroomId, fecha: libre.fecha }],
      motivo: "el guía no se conectó",
      permitirPasadas: true,
      aceptarConflictos: false,
    });
    expect(ok[0]?.aplicado).toBe(true);
    expect(ok[0]?.pasadas).toEqual([libre.fecha]);

    const despues = await sesiones();
    expect(despues).toHaveLength(antes.length);
    expect(despues.some((x) => x.id === libre.id)).toBe(false);
    expect(despues.map((x) => x.numero)).toEqual(despues.map((_, i) => i + 1));
    const reg = await suspensionesRegistradas({ countryScope: null, campaignId });
    const fila = reg.find((x) => x.fecha === libre.fecha);
    expect(fila?.pasada).toBe(true);
    expect(fila?.reactivable).toBe(false);
  });

  it("regenerar con el curso en marcha no toca lo dictado y deja el mismo calendario", async () => {
    const antes = await sesiones();
    const r = await regenerarSesiones({ actorUserId: actor, classroomId });
    expect(r.soloFuturas).toBe(true);
    const despues = await sesiones();
    expect(despues.map((x) => `${x.id}|${x.fecha}|${String(x.numero)}`)).toEqual(
      antes.map((x) => `${x.id}|${x.fecha}|${String(x.numero)}`),
    );
  });

  it("reactivar una futura devuelve la fecha y quita la agregada al final", async () => {
    const antes = await sesiones();
    const reg = await suspensionesRegistradas({ countryScope: null, campaignId });
    const futura = reg.find((x) => x.reactivable)!;
    const r = await reactivarSuspension({
      actorUserId: actor,
      countryScope: null,
      suspensionId: futura.id,
    });
    expect(r.finDespues! < r.finAntes!).toBe(true);
    const despues = await sesiones();
    expect(despues).toHaveLength(antes.length);
    expect(despues.some((x) => x.fecha === futura.fecha)).toBe(true);
    expect(despues.map((x) => x.numero)).toEqual(despues.map((_, i) => i + 1));

    const pasada = (await suspensionesRegistradas({ countryScope: null, campaignId })).find(
      (x) => !x.reactivable,
    )!;
    await expect(
      reactivarSuspension({ actorUserId: actor, countryScope: null, suspensionId: pasada.id }),
    ).rejects.toThrow(/ya pasó/);
  });

  it("el alcance por país se respeta", async () => {
    await expect(
      previoSuspension({
        items: [{ classroomId, fecha: iso(new Date()) }],
        permitirPasadas: false,
        countryScope: ["CL"],
      }),
    ).rejects.toThrow(/país/);
  });
});
