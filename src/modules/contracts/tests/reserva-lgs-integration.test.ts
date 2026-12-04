import { randomUUID } from "node:crypto";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { listaDeSesion, marcarAsistencia } from "@/modules/attendance";
import { crearCampania } from "@/modules/catalog";
import { listarNinos } from "@/modules/people";
import { SQL_EN_LISTA, SQL_EN_RESERVA, SQL_INSCRITOS, crearSalon } from "@/modules/scheduling";
import { env } from "@/platform/config/env";
import { closePool } from "@/platform/db/pool";
import { execute, queryOne } from "@/platform/db/query";
import { ConflictError, NotFoundError } from "@/platform/errors";
import { fichaAcademicaPorRef } from "../application/estado-academico";
import {
  aprobarContrato,
  bajaPorExternalRef,
  crearReservaBeneficiario,
  listarContratos,
  ponerEnPausa,
  reactivar,
  reactivarPorExternalRef,
  suspenderPorExternalRef,
} from "../application/gestion-contratos";

/**
 * La puerta de LGS (ADR-0010). Lo que se fija aquí es lo que se descubrió al
 * probar la integración contra producción (2026-09-26):
 *
 *  - el N° de contrato LGS llega con el DOCUMENTO del niño al final, porque un
 *    contrato de LGS puede traer varios hermanos y en KIDS cada niño es su
 *    propio contrato;
 *  - reenviar la MISMA reserva devuelve la que ya existe en vez de fallar. LGS
 *    reintenta cuando su respuesta se pierde, y con un 409 se quedaba sin los
 *    ids: no marcaba "enviado", no llegaba a aprobar, y el niño quedaba con el
 *    cupo tomado y sin cuenta.
 */
const RUN = env().INTEGRATION_TESTS === "1" && env().DATABASE_URL !== undefined;
const ACTOR = "00000000-0000-0000-0000-000000000000";
const marca = randomUUID().slice(0, 6);

/** Hoy en UTC, y un año de contrato lo pone la propia aplicación. */
const hoy = new Date().toISOString().slice(0, 10);

const nino = (doc: string) => ({
  nombres: "Reserva",
  apellidos: `Prueba${marca}`,
  fechaNacimiento: `${String(new Date().getUTCFullYear() - 8)}-03-10`,
  docTipo: "TI",
  docNumero: doc,
  countryCode: "CO",
});
const titular = {
  nombres: "Titular",
  apellidos: `Prueba${marca}`,
  docTipo: "CC",
  docNumero: `T-${marca}`,
  countryCode: "CO",
  email: `titular-${marca}@prueba.lgs`,
};

describe.runIf(RUN)("reserva desde LGS (integración)", () => {
  let classroomId: string;
  let campaniaId: string;
  const externalRef = `02-9${marca.replace(/\D/g, "1")}1-26#N${marca}`;

  beforeAll(async () => {
    const campania = await crearCampania({
      actorUserId: ACTOR,
      nombre: `Reserva LGS ${marca}`,
      inicio: hoy,
      cursoInicio: hoy,
    });
    campaniaId = campania.id;
    const curso = await queryOne<{ id: string }>(
      `SELECT id FROM catalog_course WHERE campaign_id = $1 AND tipo = 'JUNIOR'`,
      [campaniaId],
    );
    const salon = await crearSalon({
      actorUserId: ACTOR,
      courseId: curso?.id ?? "",
      nombre: `Salón prueba ${marca}`,
      cupo: 5,
      timezone: "America/Bogota",
      holidayCountry: "CO",
      slots: [{ tipo: "SESION", diaSemana: 2, horaLocal: "17:00", duracionMin: 60 }],
    });
    classroomId = salon.id;
  });

  afterAll(async () => {
    // En orden: matrículas → contratos → personas → salón → campaña.
    await execute(`DELETE FROM enrollment_enrollment WHERE classroom_id = $1`, [classroomId]);
    await execute(`DELETE FROM contracts_contract WHERE external_ref LIKE $1`, [`%#N${marca}%`]);
    await execute(`DELETE FROM people_person WHERE apellidos = $1`, [`Prueba${marca}`]);
    await execute(`DELETE FROM scheduling_session WHERE classroom_id = $1`, [classroomId]);
    await execute(`DELETE FROM scheduling_slot WHERE classroom_id = $1`, [classroomId]);
    await execute(`DELETE FROM scheduling_classroom WHERE id = $1`, [classroomId]);
    await execute(`DELETE FROM catalog_campaign WHERE id = $1`, [campaniaId]);
    await closePool();
  });

  it("acepta el N° de LGS con el documento del niño al final", async () => {
    const r = await crearReservaBeneficiario({
      actorUserId: ACTOR,
      externalRef,
      countryCode: "CO",
      tipoCurso: "JUNIOR",
      inicio: hoy,
      classroomId,
      titular,
      titularEsApoderado: true,
      nino: nino(`N-${marca}`),
      parentesco: "MADRE",
    });
    expect(r.contractId).toBeTruthy();
    expect(r.enrollmentId).toBeTruthy();
  });

  it("reenviar la MISMA reserva devuelve la que ya existe, no un conflicto", async () => {
    const primera = await queryOne<{ id: string }>(
      `SELECT id FROM contracts_contract WHERE external_ref = $1`,
      [externalRef],
    );
    const otraVez = await crearReservaBeneficiario({
      actorUserId: ACTOR,
      externalRef,
      countryCode: "CO",
      tipoCurso: "JUNIOR",
      inicio: hoy,
      classroomId,
      titular,
      titularEsApoderado: true,
      nino: nino(`N-${marca}`),
      parentesco: "MADRE",
    });
    expect(otraVez.contractId).toBe(primera?.id);
    // Y no se duplicó nada.
    const cuantos = await queryOne<{ n: number }>(
      `SELECT count(*)::int AS n FROM contracts_contract WHERE external_ref = $1`,
      [externalRef],
    );
    expect(cuantos?.n).toBe(1);
  });

  it("la sección Kids lista al NIÑO, no a su apoderado, y filtra por salón", async () => {
    // El apoderado también trae fecha de nacimiento cuando LGS la manda, así
    // que "tiene fecha de nacimiento" no sirve para decidir quién es niño: la
    // mamá aparecía en Kids junto a su hijo, sin campaña ni curso.
    await execute(
      `UPDATE people_person SET fecha_nacimiento = '1988-05-04'
        WHERE apellidos = $1 AND doc_numero = $2`,
      [`Prueba${marca}`, `T-${marca}`],
    );

    const lista = await listarNinos({ countryScope: null, id: marca, limit: 50 });
    const docs = lista.map((n) => n.docNumero);
    expect(docs).toContain(`N-${marca}`);
    expect(docs).not.toContain(`T-${marca}`);
    expect(lista.find((n) => n.docNumero === `N-${marca}`)?.salon).toBe(`Salón prueba ${marca}`);

    // El filtro de salón sale de la matrícula viva.
    const delSalon = await listarNinos({ countryScope: null, id: marca, classroomId, limit: 50 });
    expect(delSalon.map((n) => n.docNumero)).toEqual([`N-${marca}`]);
    const deOtro = await listarNinos({
      countryScope: null,
      id: marca,
      classroomId: randomUUID(),
      limit: 50,
    });
    expect(deOtro).toEqual([]);
  });

  it("Gestión de Reservas lista las reservas SIN aprobar, con su fecha", async () => {
    // Por la matrícula RESERVADA, no por el estado del contrato: un contrato
    // PENDIENTE del panel sin salón no tiene cupo tomado y no es una reserva.
    const contrato = await queryOne<{ id: string }>(
      `SELECT id FROM contracts_contract WHERE external_ref = $1`,
      [externalRef],
    );
    const reservadas = await listarContratos({
      countryScope: null,
      matriculaEstado: "RESERVADA",
      classroomId,
    });
    expect(reservadas.map((c) => c.id)).toEqual([contrato?.id]);
    expect(reservadas[0]?.matriculaDesde).toBeTruthy();
    expect(
      await listarContratos({ countryScope: null, matriculaEstado: "ACTIVA", classroomId }),
    ).toEqual([]);
  });

  it("la RESERVA ocupa cupo pero no está en la lista ni tiene asistencia", async () => {
    // 2026-12-03, decisión del negocio: "8 inscritos + 2 en reserva". El cupo
    // cuenta la reserva; la lista para pasar asistencia, no.
    const s = await queryOne<{
      id: string;
      ocupados: number;
      inscritos: number;
      enReserva: number;
    }>(
      `SELECT s.id, ${SQL_EN_LISTA("s")} AS ocupados, ${SQL_INSCRITOS("s")} AS inscritos,
              ${SQL_EN_RESERVA("s")} AS "enReserva"
         FROM scheduling_session s WHERE s.classroom_id = $1 ORDER BY s.starts_at LIMIT 1`,
      [classroomId],
    );
    expect(s).toMatchObject({ ocupados: 1, inscritos: 0, enReserva: 1 });

    const lista = await listaDeSesion(s?.id ?? "");
    expect(lista.lista).toEqual([]);
    expect(lista.sesion.enReserva).toBe(1);

    const nino = await queryOne<{ id: string }>(
      `SELECT child_person_id AS id FROM enrollment_enrollment WHERE classroom_id = $1`,
      [classroomId],
    );
    await expect(
      marcarAsistencia({
        actorUserId: ACTOR,
        sessionId: s?.id ?? "",
        marcas: [{ childPersonId: nino?.id ?? "", estado: "PRESENTE" }],
      }),
    ).rejects.toThrow(/no pertenece a la lista/);
  });

  it("LGS puede preguntar si el niño está tomando el programa", async () => {
    // Reservado pero SIN aprobar: tiene cupo tomado y no está cursando. Lo que
    // falta hacer (aprobar) se dice en el motivo, si no LGS tendría que abrir
    // el panel para saberlo.
    const reservado = await fichaAcademicaPorRef(externalRef);
    expect(reservado).toMatchObject({
      activo: false,
      estado: "INACTIVO",
      situacion: "NO_CURSANDO",
      motivo: "RESERVA_SIN_APROBAR",
      externalRef,
    });
    expect(reservado.nino.docNumero).toBe(`N-${marca}`);
    expect(reservado.programa?.salon).toBe(`Salón prueba ${marca}`);

    // Tras aprobar —el alta única—, pasa a estar cursando.
    const contrato = await queryOne<{ id: string }>(
      `SELECT id FROM contracts_contract WHERE external_ref = $1`,
      [externalRef],
    );
    await aprobarContrato({ actorUserId: ACTOR, contractId: contrato?.id ?? "" });

    const cursando = await fichaAcademicaPorRef(externalRef);
    expect(cursando).toMatchObject({
      activo: true,
      estado: "ACTIVO",
      situacion: "CURSANDO",
      motivo: null,
    });
    expect(cursando.nino.username).toBeTruthy();
    expect(cursando.programa?.matricula).toBe("ACTIVA");

    // Y pausar el contrato lo saca del programa, diciendo por qué.
    await ponerEnPausa({
      actorUserId: ACTOR,
      contractId: contrato?.id ?? "",
      desde: new Date().toISOString().slice(0, 10),
      hasta: new Date(Date.now() + 30 * 86_400_000).toISOString().slice(0, 10),
      motivo: "viaje familiar",
    });
    expect(await fichaAcademicaPorRef(externalRef)).toMatchObject({
      activo: false,
      situacion: "SUSPENDIDO",
      motivo: "CONTRATO_EN_PAUSA",
    });
  });

  it("LGS suspende y reactiva, pero no cierra una pausa que abrió KIDS", async () => {
    const contrato = await queryOne<{ id: string; final_contrato: string }>(
      `SELECT id, final_contrato::text FROM contracts_contract WHERE external_ref = $1`,
      [externalRef],
    );
    const cuenta = async () =>
      (
        await queryOne<{ estado: string }>(
          `SELECT u.estado FROM identity_user u
             JOIN people_person p ON p.user_id = u.id
             JOIN contracts_contract c ON c.beneficiario_id = p.id
            WHERE c.id = $1`,
          [contrato?.id],
        )
      )?.estado;

    // Viene de la prueba anterior EN PAUSA desde KIDS ("viaje familiar"): esa
    // pausa la cierra KIDS, que es quien sabe por qué se abrió.
    expect(await reactivarPorExternalRef({ actorUserId: ACTOR, externalRef })).toMatchObject({
      aplicado: false,
      estado: "ONHOLD",
    });
    await reactivar({ actorUserId: ACTOR, contractId: contrato?.id ?? "" });
    const final = (
      await queryOne<{ f: string }>(
        `SELECT final_contrato::text AS f FROM contracts_contract WHERE id = $1`,
        [contrato?.id],
      )
    )?.f;

    // Se inactivó en LGS: pausa con motivo de LGS y la cuenta apagada.
    expect(
      await suspenderPorExternalRef({ actorUserId: ACTOR, externalRef, motivo: "sin pago" }),
    ).toEqual({ aplicado: true, estado: "ONHOLD" });
    expect(await cuenta()).toBe("INACTIVO");
    expect(await fichaAcademicaPorRef(externalRef)).toMatchObject({ situacion: "SUSPENDIDO" });
    // Repetir no abre otra pausa.
    expect(
      await suspenderPorExternalRef({ actorUserId: ACTOR, externalRef, motivo: "sin pago" }),
    ).toEqual({ aplicado: false, estado: "ONHOLD" });

    // Se reactivó en LGS: la cuenta vuelve y el fin NO se estira (no es un OnHold).
    expect(await reactivarPorExternalRef({ actorUserId: ACTOR, externalRef })).toEqual({
      aplicado: true,
      estado: "APROBADO",
    });
    expect(await cuenta()).toBe("ACTIVO");
    expect(await fichaAcademicaPorRef(externalRef)).toMatchObject({ situacion: "CURSANDO" });
    const despues = await queryOne<{ f: string }>(
      `SELECT final_contrato::text AS f FROM contracts_contract WHERE id = $1`,
      [contrato?.id],
    );
    expect(despues?.f).toBe(final);

    // Y si la pausa de LGS la reactiva coordinación desde KIDS, la cuenta
    // también vuelve: antes quedaba el contrato APROBADO con el niño sin entrar.
    await suspenderPorExternalRef({ actorUserId: ACTOR, externalRef, motivo: "sin pago" });
    await reactivar({ actorUserId: ACTOR, contractId: contrato?.id ?? "" });
    expect(await cuenta()).toBe("ACTIVO");
  });

  it("un N° que no existe en KIDS no inventa una respuesta", async () => {
    await expect(fichaAcademicaPorRef("02-99999-26#nadie")).rejects.toBeInstanceOf(NotFoundError);
  });

  it("la misma referencia con OTRO niño sí es conflicto", async () => {
    await expect(
      crearReservaBeneficiario({
        actorUserId: ACTOR,
        externalRef,
        countryCode: "CO",
        tipoCurso: "JUNIOR",
        inicio: hoy,
        classroomId,
        titular,
        titularEsApoderado: true,
        nino: nino(`OTRO-${marca}`),
        parentesco: "MADRE",
      }),
    ).rejects.toBeInstanceOf(ConflictError);
  });

  it("ANULAR, RECHAZAR o RETRACTAR en LGS libera el cupo (y repetirlo no falla)", async () => {
    // Una reserva sin aprobar: el contrato se retracta en LGS.
    const ref = `02-9${marca.replace(/\D/g, "1")}2-26#N${marca}R`;
    const r = await crearReservaBeneficiario({
      actorUserId: ACTOR,
      externalRef: ref,
      countryCode: "CO",
      tipoCurso: "JUNIOR",
      inicio: hoy,
      classroomId,
      titular,
      titularEsApoderado: true,
      nino: nino(`R-${marca}`),
      parentesco: "MADRE",
    });
    const estadoMatricula = async () =>
      (
        await queryOne<{ estado: string }>(
          `SELECT estado::text AS estado FROM enrollment_enrollment WHERE id = $1`,
          [r.enrollmentId],
        )
      )?.estado;
    expect(await estadoMatricula()).toBe("RESERVADA");

    const baja = await bajaPorExternalRef({
      actorUserId: ACTOR,
      externalRef: ref,
      motivo: "RETRACTADO",
      detalle: "la familia se retractó",
    });
    expect(baja).toEqual({ aplicado: true, estado: "INACTIVO", cupoLiberado: true });
    expect(await estadoMatricula()).toBe("CANCELADA");

    // El reintento de LGS no falla ni hace nada.
    expect(
      await bajaPorExternalRef({ actorUserId: ACTOR, externalRef: ref, motivo: "RETRACTADO" }),
    ).toEqual({ aplicado: false, estado: "INACTIVO", cupoLiberado: false });

    // Un contrato YA APROBADO también se da de baja (p. ej. anulado), con su matrícula.
    const aprobada = await bajaPorExternalRef({
      actorUserId: ACTOR,
      externalRef,
      motivo: "ANULADO",
    });
    expect(aprobada.aplicado).toBe(true);
    expect(aprobada.cupoLiberado).toBe(true);
  });
});
