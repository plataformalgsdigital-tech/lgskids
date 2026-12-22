import { registrarAuditoria } from "@/modules/audit";
import {
  previoSuspension,
  suspenderSesiones,
  type ImpactoSuspension,
  type ResultadoSuspension,
} from "@/modules/scheduling";
import { execute, queryRows } from "@/platform/db/query";
import { newId } from "@/platform/ids";
import { ValidationError } from "@/platform/errors";
import { diasEntreFechas, sumarDias } from "../domain/vigencia";
import { extenderContrato } from "./gestion-contratos";

/**
 * RESESOS (Académica › Sesiones › Suspensiones › Resesos, 2026-12-22).
 *
 * Un receso es una SUSPENSIÓN de clases con nombre (la referencia) que además corre el
 * final del contrato de los niños tantos días como dura: del "Desde" al "Hasta",
 * inclusive. Pide lo mismo que la suspensión (campaña, curso, salón, guía, rango) más la
 * referencia.
 *
 * - Las clases se suspenden con el MISMO núcleo (`suspenderSesiones`): solo lo futuro,
 *   la sesión se corre al final del curso y el total se conserva.
 * - A los niños con matrícula ACTIVA y contrato APROBADO de cada salón que SÍ se
 *   suspendió se les extiende el contrato con `extenderContrato` (el mismo camino de la
 *   ficha: si viene de LGS, LGS se extiende PRIMERO). Un salón que no se pudo suspender
 *   no toca a sus niños.
 * - No es atómico de punta a punta (cada salón y cada contrato tienen su transacción y
 *   LGS no participa de ninguna): lo que falle queda en el resultado y en
 *   `contracts_receso_contrato`, y se repara desde la ficha (Extender vigencia).
 *   Repetir el receso no duplica la extensión: las fechas ya suspendidas se rechazan.
 */

const FECHA = /^\d{4}-\d{2}-\d{2}$/;
export const REFERENCIA_RECESO_MIN = 3;
export const REFERENCIA_RECESO_MAX = 80;
export const MOTIVO_RECESO_MAX = 200;
const DIAS_MAX_RECESO = 93;

export interface ItemReceso {
  classroomId: string;
  fecha: string;
}

export interface ImpactoReceso extends ImpactoSuspension {
  /** Niños con contrato APROBADO y matrícula ACTIVA: a ellos se les corre el final. */
  ninosAExtender: number;
}

export interface ResultadoReceso extends ResultadoSuspension {
  ninosExtendidos: number;
  ninosConError: { nombre: string; documento: string; error: string }[];
}

function validarRango(desde: string, hasta: string, items: ItemReceso[]): number {
  if (!FECHA.test(desde) || !FECHA.test(hasta)) {
    throw new ValidationError("Las fechas deben ser YYYY-MM-DD.");
  }
  if (hasta < desde) throw new ValidationError("La fecha final es anterior a la inicial.");
  const dias = diasEntreFechas(desde, hasta) + 1;
  if (dias > DIAS_MAX_RECESO) {
    throw new ValidationError(`Un receso dura máximo ${String(DIAS_MAX_RECESO)} días.`);
  }
  const fuera = items.filter((i) => i.fecha < desde || i.fecha > hasta);
  if (fuera.length > 0) {
    throw new ValidationError("Hay clases fuera del rango del receso.");
  }
  return dias;
}

interface ContratoDeSalon {
  contractId: string;
  finalContrato: string;
  nombre: string;
  documento: string;
}

async function contratosDelSalon(classroomId: string): Promise<ContratoDeSalon[]> {
  return queryRows<ContratoDeSalon>(
    `SELECT c.id AS "contractId", c.final_contrato::text AS "finalContrato",
            btrim(p.nombres || ' ' || p.apellidos) AS nombre, p.doc_numero AS documento
       FROM enrollment_enrollment e
       JOIN contracts_contract c ON c.id = e.contract_id
       JOIN people_person p ON p.id = e.child_person_id
      WHERE e.classroom_id = $1 AND e.estado = 'ACTIVA' AND c.estado = 'APROBADO'
      ORDER BY p.apellidos, p.nombres`,
    [classroomId],
  );
}

/** Qué pasaría, SIN escribir nada: el previo de la suspensión + cuántos contratos se corren. */
export async function previoReceso(input: {
  items: ItemReceso[];
  desde: string;
  hasta: string;
  permitirPasadas: boolean;
  countryScope: string[] | null;
}): Promise<{ dias: number; salones: ImpactoReceso[] }> {
  const dias = validarRango(input.desde, input.hasta, input.items);
  const impactos = await previoSuspension({
    items: input.items,
    permitirPasadas: input.permitirPasadas,
    countryScope: input.countryScope,
  });
  const salones: ImpactoReceso[] = [];
  for (const i of impactos) {
    salones.push({ ...i, ninosAExtender: (await contratosDelSalon(i.classroomId)).length });
  }
  return { dias, salones };
}

export async function crearReceso(input: {
  actorUserId: string;
  countryScope: string[] | null;
  items: ItemReceso[];
  desde: string;
  hasta: string;
  referencia: string;
  motivo: string;
  permitirPasadas: boolean;
  ip?: string | null;
}): Promise<{ id: string; dias: number; salones: ResultadoReceso[] }> {
  const referencia = input.referencia.trim();
  if (referencia.length < REFERENCIA_RECESO_MIN || referencia.length > REFERENCIA_RECESO_MAX) {
    throw new ValidationError(
      `La referencia es obligatoria (de ${String(REFERENCIA_RECESO_MIN)} a ${String(REFERENCIA_RECESO_MAX)} caracteres).`,
    );
  }
  const motivo = input.motivo.trim();
  if (motivo.length < 5 || motivo.length > MOTIVO_RECESO_MAX) {
    throw new ValidationError(
      `El motivo es obligatorio (de 5 a ${String(MOTIVO_RECESO_MAX)} caracteres).`,
    );
  }
  const dias = validarRango(input.desde, input.hasta, input.items);
  const textoMotivo = `Receso «${referencia}»: ${motivo}`;

  // El final del contrato se corre los días del receso, que siempre cubren lo que la
  // suspensión corre el final del curso: por eso un contrato que vencería antes del nuevo
  // fin no es un obstáculo (se acepta el conflicto, que esta misma extensión resuelve).
  const suspendidos = await suspenderSesiones({
    actorUserId: input.actorUserId,
    countryScope: input.countryScope,
    items: input.items,
    motivo: textoMotivo,
    permitirPasadas: input.permitirPasadas,
    aceptarConflictos: true,
    ip: input.ip ?? null,
  });

  const recesoId = newId();
  const salones: ResultadoReceso[] = [];
  const filas: {
    contractId: string;
    classroomId: string;
    anterior: string;
    nuevo: string | null;
    error: string | null;
  }[] = [];

  for (const s of suspendidos) {
    const r: ResultadoReceso = { ...s, ninosExtendidos: 0, ninosConError: [] };
    if (s.aplicado) {
      for (const c of await contratosDelSalon(s.classroomId)) {
        const nuevaFecha = sumarDias(c.finalContrato, dias);
        try {
          await extenderContrato({
            actorUserId: input.actorUserId,
            contractId: c.contractId,
            nuevaFecha,
            motivo: textoMotivo,
            ip: input.ip ?? null,
          });
          r.ninosExtendidos += 1;
          filas.push({
            contractId: c.contractId,
            classroomId: s.classroomId,
            anterior: c.finalContrato,
            nuevo: nuevaFecha,
            error: null,
          });
        } catch (err) {
          const error = err instanceof Error ? err.message : String(err);
          r.ninosConError.push({ nombre: c.nombre, documento: c.documento, error });
          filas.push({
            contractId: c.contractId,
            classroomId: s.classroomId,
            anterior: c.finalContrato,
            nuevo: null,
            error,
          });
        }
      }
    }
    salones.push(r);
  }

  await execute(
    `INSERT INTO contracts_receso (id, referencia, motivo, desde, hasta, dias, salones, creado_por)
     VALUES ($1, $2, $3, $4::date, $5::date, $6, $7::jsonb, $8)`,
    [
      recesoId,
      referencia,
      motivo,
      input.desde,
      input.hasta,
      dias,
      JSON.stringify(
        salones.map((s) => ({
          classroomId: s.classroomId,
          salon: s.salon,
          curso: s.curso,
          campania: s.campania,
          pais: s.pais,
          aplicado: s.aplicado,
          error: s.error,
          ninosExtendidos: s.ninosExtendidos,
          ninosConError: s.ninosConError.length,
        })),
      ),
      input.actorUserId,
    ],
  );
  for (const f of filas) {
    await execute(
      `INSERT INTO contracts_receso_contrato
         (id, receso_id, contract_id, classroom_id, final_anterior, final_nuevo, estado, error)
       VALUES ($1, $2, $3, $4, $5::date, $6::date, $7, $8)`,
      [
        newId(),
        recesoId,
        f.contractId,
        f.classroomId,
        f.anterior,
        f.nuevo,
        f.error === null ? "EXTENDIDO" : "ERROR",
        f.error,
      ],
    );
  }
  await registrarAuditoria({
    actorUserId: input.actorUserId,
    accion: "contracts.receso_creado",
    entidad: "contracts_receso",
    entidadId: recesoId,
    payload: {
      referencia,
      motivo,
      desde: input.desde,
      hasta: input.hasta,
      dias,
      salones: salones.map((s) => ({
        salon: s.salon,
        aplicado: s.aplicado,
        extendidos: s.ninosExtendidos,
        errores: s.ninosConError.length,
      })),
    },
    ip: input.ip ?? null,
  });
  return { id: recesoId, dias, salones };
}

export interface RecesoRegistrado {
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

export async function resesosRegistrados(): Promise<RecesoRegistrado[]> {
  return queryRows<RecesoRegistrado>(
    `SELECT r.id, r.referencia, r.motivo, r.desde::text AS desde, r.hasta::text AS hasta, r.dias,
            jsonb_array_length(r.salones)::int AS salones,
            (SELECT count(*)::int FROM jsonb_array_elements(r.salones) x
              WHERE (x->>'aplicado')::boolean) AS "salonesAplicados",
            (SELECT count(*)::int FROM contracts_receso_contrato k
              WHERE k.receso_id = r.id AND k.estado = 'EXTENDIDO') AS "ninosExtendidos",
            (SELECT count(*)::int FROM contracts_receso_contrato k
              WHERE k.receso_id = r.id AND k.estado = 'ERROR') AS "ninosConError",
            u.username AS "creadoPor", r.created_at AS "creadoEn"
       FROM contracts_receso r
       LEFT JOIN identity_user u ON u.id = r.creado_por
      ORDER BY r.created_at DESC
      LIMIT 200`,
    [],
  );
}
