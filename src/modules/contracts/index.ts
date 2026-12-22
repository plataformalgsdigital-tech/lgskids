/**
 * Módulo `contracts` — API PÚBLICA.
 *
 * Contrato (nace en KIDS), vigencia con finalContrato DATE puro (+2 días de gracia, UNA sola función), OnHold con extensión automática, cascada de inactivación sincronizada.
 *
 * REGLA DE ARQUITECTURA: este archivo es lo ÚNICO importable desde fuera del
 * módulo. Alcanzar rutas internas (domain/, application/, infrastructure/,
 * api/, ui/) desde otro módulo es una violación verificada en CI.
 */
export {
  crearReceso,
  previoReceso,
  resesosRegistrados,
  MOTIVO_RECESO_MAX,
  REFERENCIA_RECESO_MAX,
  REFERENCIA_RECESO_MIN,
  type ImpactoReceso,
  type RecesoRegistrado,
  type ResultadoReceso,
} from "./application/receso";
export {
  crearContrato,
  crearReservaBeneficiario,
  aprobarContrato,
  aprobarReservaPorExternalRef,
  suspenderPorExternalRef,
  bajaPorExternalRef,
  MOTIVOS_BAJA_LGS,
  reactivarPorExternalRef,
  ponerEnPausa,
  pausarPorExternalRef,
  finPausaPorExternalRef,
  procesarFinesDePausa,
  extenderContrato,
  extenderPorExternalRef,
  cambiarApoderadoPorExternalRef,
  reactivar,
  inactivarContrato,
  inactivarContratoDePanel,
  reactivarContratoInactivo,
  procesarVencimientos,
  listarContratos,
  buscarContratos,
  obtenerContrato,
  fichaContrato,
  cambiarCursoContrato,
  sincronizarUbicacionConLgs,
  academicoDeContrato,
} from "./application/gestion-contratos";
export type { FichaContrato } from "./application/gestion-contratos";
export {
  contratoVencido,
  diasDePausa,
  fechaUtcHoy,
  finalDeContrato,
  DIAS_GRACIA_VENCIMIENTO,
  MESES_CONTRATO,
  SQL_CONTRATO_VENCIDO,
} from "./domain/vigencia";
export { edadEnFecha, validarEdadParaTipo } from "./domain/edad";
export {
  fichaPorEnlacePerfil,
  completarPerfilNino,
  reenviarEnlacePerfil,
  estadoPerfilNino,
  opcionesWelcomeNino,
  agendarWelcomeNino,
  reagendarPropio,
  clubesPropios,
  clubActualPropio,
  inscribirClubPropio,
  cancelarClubPropio,
  reagendarPropioOpciones,
  ninosSinPerfil,
  opcionesAgendaNino,
  agendarParaNino,
  agendaDeNino,
  cancelarAgendadoNino,
} from "./application/perfil-nino";
export type {
  FichaPerfil,
  DatosPerfil,
  EstadoPerfilNino,
  NinoSinPerfil,
  EnvioEnlacePerfil,
} from "./application/perfil-nino";
export { buscarEstudiantes } from "./application/estudiantes";
export type { EstudianteEncontrado } from "./application/estudiantes";
export { fichaAcademicaPorRef } from "./application/estado-academico";
export type { FichaAcademica } from "./application/estado-academico";
export { estadoAcademico } from "./domain/academico";
export type { EstadoAcademico, MotivoInactivo } from "./domain/academico";
export {
  buscarEstudiantesHandler,
  crearContratoHandler,
  crearReservaHandler,
  listarContratosHandler,
  fichaContratoHandler,
  cambiarCursoHandler,
  opcionesAcademicasHandler,
  aprobarContratoHandler,
  onholdHandler,
  extenderHandler,
  reactivarHandler,
  inactivarHandler,
  activarHandler,
} from "./api/handlers";
export { datosNinoEditables, editarDatosNino } from "./application/datos-nino";
export type { DatosNinoEditables, EdicionDatosNino } from "./application/datos-nino";
export { recuperarClavesDesdeLgs } from "./application/recuperar-claves";
export type {
  FilaRecuperacion,
  Recuperacion,
  ResultadoRecuperacion,
} from "./application/recuperar-claves";
export {
  aprobarCambioFestivo,
  sugerenciasFestivo,
  type SugerenciaFestivo,
  type SugerenciasFestivo,
} from "./application/gestion-festivos";
