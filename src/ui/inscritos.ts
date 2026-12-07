/**
 * Cómo se dice cuántos niños tiene una sesión (2026-12-03, decisión del negocio).
 *
 * INSCRITOS son los que están en clase: contrato APROBADO (matrícula ACTIVA) y
 * los agendados. Las RESERVAS (contrato sin aprobar) ocupan cupo pero no tienen
 * asistencia hasta que se aprueben, así que van aparte: "8 inscritos + 2 en
 * reserva". El servidor manda `ocupados` (lo que ocupa el cupo, reservas
 * incluidas) y `enReserva`; inscritos = ocupados − enReserva.
 */

export function inscritosDe(ocupados: number, enReserva: number): number {
  return Math.max(0, ocupados - enReserva);
}

/** "8 inscritos + 2 en reserva" (sin reservas: "8 inscritos"). */
export function textoInscritos(inscritos: number, enReserva: number): string {
  const base = `${String(inscritos)} inscrito${inscritos === 1 ? "" : "s"}`;
  return enReserva > 0 ? `${base} + ${String(enReserva)} en reserva` : base;
}

/** Corto, para casillas: "8/12" o "8 + 2 res./12" (el cupo cuenta las reservas). */
export function textoCupoCorto(ocupados: number, enReserva: number, cupo: number): string {
  const inscritos = inscritosDe(ocupados, enReserva);
  return enReserva > 0
    ? `${String(inscritos)} + ${String(enReserva)} res./${String(cupo)}`
    : `${String(inscritos)}/${String(cupo)}`;
}

/** Largo, para la Agenda y los títulos: "8 inscritos + 2 en reserva · cupo 10/12". */
export function textoCupoLargo(ocupados: number, enReserva: number, cupo: number): string {
  const inscritos = inscritosDe(ocupados, enReserva);
  return `${textoInscritos(inscritos, enReserva)} · cupo ${String(ocupados)}/${String(cupo)}`;
}
