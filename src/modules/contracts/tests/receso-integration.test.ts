import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { crearNino } from "@/modules/people";
import { crearSalon } from "@/modules/scheduling";
import { env } from "@/platform/config/env";
import { closePool } from "@/platform/db/pool";
import { execute, queryOne, queryRows } from "@/platform/db/query";
import { ValidationError } from "@/platform/errors";
import { newId } from "@/platform/ids";
import { aprobarContrato, crearContrato } from "../application/gestion-contratos";
import { crearReceso, previoReceso, resesosRegistrados } from "../application/receso";
import { findContractById } from "../infrastructure/contract-repository";

/**
 * INTEGRACIÓN de Resesos (2026-12-22): un receso suspende las clases del rango Y corre el
 * final del contrato de los niños con matrícula activa los días del rango (inclusive).
 * Salón propio de DOMINGO (ningún salón real dicta domingo), con el curso a caballo de hoy.
 */
const RUN = env().INTEGRATION_TESTS === "1" && env().DATABASE_URL !== undefined;
const sufijo = Math.random().toString(36).slice(2, 8);

function iso(d: Date): string {
  return d.toISOString().slice(0, 10);
}
function sumar(fecha: string, dias: number): string {
  return iso(new Date(Date.parse(`${fecha}T12:00:00Z`) + dias * 86_400_000));
}

describe.runIf(RUN)("resesos (integración)", () => {
  let actor: string;
  let campaignId: string;
  let classroomId: string;
  let ninoId: string;
  let apoderadoId: string;
  let contractId: string;
  let username: string | undefined;
  let domingo: string;
  let recesoId: string | undefined;

  beforeAll(async () => {
    actor = (await queryOne<{ id: string }>(
      `SELECT id FROM identity_user ORDER BY (username = 'sistema-lgs') DESC, created_at LIMIT 1`,
    ))!.id;
    const hoy = iso(new Date());
    const inicio = sumar(hoy, -42);
    const fin = sumar(hoy, 56);
    campaignId = newId();
    const courseId = newId();
    await execute(
      `INSERT INTO catalog_campaign (id, nombre, inicio, fin, final_venta, updated_at)
       VALUES ($1, $2, $3::date, $4::date, $3::date, now())`,
      [campaignId, `IT Receso ${campaignId.slice(0, 8)}`, inicio, fin],
    );
    await execute(
      `INSERT INTO catalog_course (id, campaign_id, tipo, inicio, final_curso, updated_at)
       VALUES ($1, $2, 'JUNIOR', $3::date, $4::date, now())`,
      [courseId, campaignId, inicio, fin],
    );
    classroomId = (
      await crearSalon({
        actorUserId: actor,
        courseId,
        nombre: "IT Receso Domingo",
        cupo: 12,
        timezone: "America/Bogota",
        holidayCountry: "CO",
        slots: [{ tipo: "SESION", diaSemana: 0, horaLocal: "10:00" }],
      })
    ).id;

    const n = await crearNino({
      actorUserId: actor,
      nino: {
        nombres: "Renata",
        apellidos: `Receso${sufijo}`,
        fechaNacimiento: "2018-03-10",
        docTipo: "TI",
        docNumero: `IT-${sufijo}-N`,
        countryCode: "CO",
      },
      apoderadoNuevo: {
        nombres: "Camilo",
        apellidos: `Receso${sufijo}`,
        docTipo: "CC",
        docNumero: `IT-${sufijo}-A`,
        countryCode: "CO",
        email: "receso@example.com",
      },
      parentesco: "padre",
    });
    ninoId = n.ninoId;
    apoderadoId = n.apoderadoId;
    contractId = await crearContrato({
      actorUserId: actor,
      titularId: apoderadoId,
      beneficiarioId: ninoId,
      countryCode: "CO",
      tipoCurso: "JUNIOR",
      inicio: "2026-08-03",
    });
    const { credenciales } = await aprobarContrato({
      actorUserId: actor,
      contractId,
      classroomId,
      enviarPerfil: false,
    });
    username = credenciales?.username;

    const futuros = await queryRows<{ fecha: string }>(
      `SELECT fecha::text AS fecha FROM scheduling_session
        WHERE classroom_id = $1 AND slot_id IS NOT NULL AND starts_at > now() + interval '3 days'
        ORDER BY starts_at LIMIT 1`,
      [classroomId],
    );
    domingo = futuros[0]!.fecha;
  });

  afterAll(async () => {
    if (recesoId !== undefined)
      await execute(`DELETE FROM contracts_receso WHERE id = $1`, [recesoId]);
    await execute(`DELETE FROM enrollment_enrollment WHERE contract_id = $1`, [contractId]);
    await execute(`DELETE FROM contracts_contract WHERE id = $1`, [contractId]);
    if (username !== undefined) {
      await execute(`DELETE FROM identity_user WHERE username = $1`, [username]);
    }
    await execute(`DELETE FROM people_person WHERE id = ANY($1)`, [[ninoId, apoderadoId]]);
    if (classroomId !== undefined) {
      await execute(`DELETE FROM scheduling_classroom WHERE id = $1`, [classroomId]);
    }
    await execute(`DELETE FROM catalog_campaign WHERE id = $1`, [campaignId]);
    await closePool();
  });

  it("el previo cuenta los días (inclusive) y los contratos a correr, sin escribir", async () => {
    const desde = sumar(domingo, -1);
    const hasta = sumar(domingo, 1);
    const p = await previoReceso({
      items: [{ classroomId, fecha: domingo }],
      desde,
      hasta,
      permitirPasadas: false,
      countryScope: null,
    });
    expect(p.dias).toBe(3);
    expect(p.salones[0]?.bloqueo).toBeNull();
    expect(p.salones[0]?.ninosAExtender).toBe(1);
    expect((await findContractById(contractId))?.finalContrato).toBe("2027-08-03");
  });

  it("exige referencia y una clase dentro del rango", async () => {
    const base = {
      actorUserId: actor,
      countryScope: null,
      items: [{ classroomId, fecha: domingo }],
      desde: sumar(domingo, -1),
      hasta: sumar(domingo, 1),
      motivo: "vacaciones",
      permitirPasadas: false,
    };
    await expect(crearReceso({ ...base, referencia: " " })).rejects.toBeInstanceOf(ValidationError);
    await expect(
      crearReceso({
        ...base,
        referencia: "Fuera",
        desde: sumar(domingo, 1),
        hasta: sumar(domingo, 2),
      }),
    ).rejects.toBeInstanceOf(ValidationError);
  });

  it("crear el receso suspende la clase y corre el final del contrato los días del rango", async () => {
    const r = await crearReceso({
      actorUserId: actor,
      countryScope: null,
      items: [{ classroomId, fecha: domingo }],
      desde: sumar(domingo, -1),
      hasta: sumar(domingo, 1),
      referencia: `Receso de prueba ${sufijo}`,
      motivo: "vacaciones de prueba",
      permitirPasadas: false,
    });
    recesoId = r.id;
    expect(r.dias).toBe(3);
    expect(r.salones[0]?.aplicado).toBe(true);
    expect(r.salones[0]?.ninosExtendidos).toBe(1);
    expect(r.salones[0]?.ninosConError).toEqual([]);

    // Contrato: 2027-08-03 + 3 días.
    expect((await findContractById(contractId))?.finalContrato).toBe("2027-08-06");
    // La clase quedó suspendida con la referencia en el motivo.
    const sp = await queryOne<{ motivo: string }>(
      `SELECT motivo FROM scheduling_suspension WHERE classroom_id = $1 AND fecha = $2::date`,
      [classroomId, domingo],
    );
    expect(sp?.motivo).toContain(`Receso de prueba ${sufijo}`);
    // Y quedó registrado.
    const reg = (await resesosRegistrados()).find((x) => x.id === r.id);
    expect(reg).toMatchObject({
      dias: 3,
      salonesAplicados: 1,
      ninosExtendidos: 1,
      ninosConError: 0,
    });
  });

  it("repetir el receso no vuelve a correr el contrato (la fecha ya está suspendida)", async () => {
    const r = await crearReceso({
      actorUserId: actor,
      countryScope: null,
      items: [{ classroomId, fecha: domingo }],
      desde: sumar(domingo, -1),
      hasta: sumar(domingo, 1),
      referencia: `Repetido ${sufijo}`,
      motivo: "otra vez",
      permitirPasadas: false,
    });
    await execute(`DELETE FROM contracts_receso WHERE id = $1`, [r.id]);
    expect(r.salones[0]?.aplicado).toBe(false);
    expect(r.salones[0]?.ninosExtendidos).toBe(0);
    expect((await findContractById(contractId))?.finalContrato).toBe("2027-08-06");
  });
});
