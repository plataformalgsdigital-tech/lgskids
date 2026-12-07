/**
 * Módulo `scheduling` — API PÚBLICA.
 *
 * Salón (horario recurrente, guía, cupo, enlace, zona operativa y calendario de feriados configurables por salón), generación de sesiones, feriados por país, suspensiones persistidas en tabla. finalCurso NUNCA se reescribe.
 *
 * REGLA DE ARQUITECTURA: este archivo es lo ÚNICO importable desde fuera del
 * módulo. Alcanzar rutas internas (domain/, application/, infrastructure/,
 * api/, ui/) desde otro módulo es una violación verificada en CI.
 */
export {
  crearSalon,
  regenerarSesiones,
  sincronizarFeriados,
  listarSalones,
  detalleSalon,
  editarSalon,
  eliminarSalon,
  generarSalonesDesdeCatalogo,
  agenda,
  obtenerDetalleSesion,
  cambiarGuia,
  cambiarGuiaDeSesion,
  sesionesFuturasDelSalon,
  impactoFinDePrograma,
  moverFinDePrograma,
  matriculasDeCampania,
  eliminarSalonesDeCampaniaTx,
} from "./application/gestion-salones";
export type {
  SlotInput,
  DetalleSalon,
  CambioDeGuia,
  ImpactoFinPrograma,
} from "./application/gestion-salones";
export {
  crearHorario,
  actualizarHorario,
  eliminarHorario,
  listarHorarios,
  cambiarActivoHorario,
} from "./application/horarios-catalogo";
export { misNinosDeGuia } from "./application/gestion-salones";
export type {
  AgendaItem,
  SesionDetalle,
  HorarioCatalogoRecord,
  HorarioSlotInput,
  ClassroomListItem,
  NinoDeGuia,
  SalonCampania,
} from "./infrastructure/scheduling-repository";
export {
  crearSalonHandler,
  listarSalonesHandler,
  detalleSalonHandler,
  editarSalonHandler,
  eliminarSalonHandler,
  generarSalonesHandler,
  agregarSalonHandler,
  impactoFinProgramaHandler,
  moverFinProgramaHandler,
  regenerarHandler,
  suspenderHandler,
  agendaHandler,
  detalleSesionHandler,
  cambiarGuiaHandler,
  alcanceCambioGuiaHandler,
  cambiarGuiaSesionHandler,
  listarHorariosHandler,
  crearHorarioHandler,
  actualizarHorarioHandler,
  eliminarHorarioHandler,
  toggleHorarioHandler,
  agendaGuiaHandler,
  misSalonesHandler,
  misNinosHandler,
} from "./api/handlers";
export { feriadosDelPais, domingoPascua } from "./domain/feriados";
export type { Feriado } from "./domain/feriados";

export {
  cerrarSesion,
  reabrirSesion,
  solicitarRepeticion,
  resolverRepeticion,
  repeticionesDeSesion,
  listarRefuerzos,
} from "./application/registro-sesion";
export type { RegistroSesion, Repeticion, FilaRefuerzo } from "./application/registro-sesion";
export {
  crearEvento,
  previoFeriadosEvento,
  salonesDelAlcance,
  guiasConZoom,
  guardarFichaGuia,
  fichasDeGuias,
  exigirSoloGuia,
  fotoDeGuia,
  MAX_SALONES_COMPARTIDOS,
  DURACIONES_TALLER,
  ESQUEMA_APERTURA,
} from "./application/crear-evento";
export type { AperturaEvento, PrevioFeriadosPais } from "./application/crear-evento";
export {
  opcionesAgenda,
  clubesDeLaSemana,
  agendarNino,
  agendadosDeNino,
  cancelarAgendado,
  retirarClubesPorFaltas,
  clubVigente,
  FALTAS_PARA_RETIRO,
} from "./application/agendar";
export type {
  OpcionAgenda,
  Agendado,
  ContextoNino,
  ClubSemana,
  ClubVigente,
} from "./application/agendar";
export {
  TIPOS_AGENDA,
  ETIQUETA_TIPO_AGENDA,
  excesoAlAgendar,
  type TipoAgenda,
} from "./domain/agenda";
export {
  cambiarFotoGuia,
  quitarFotoGuia,
  crearGuia,
  MIMES_FOTO_GUIA,
} from "./application/alta-guia";
export type { DatosAltaGuia } from "./application/alta-guia";
export {
  getRegistroAbierto,
  setRegistroAbierto,
  estadoPublicoRegistro,
  registrarGuiaAbierto,
  enlaceRegistroAbierto,
  MAX_REGISTROS_POR_IP_HORA,
} from "./application/registro-abierto";
export type { RegistroAbierto } from "./application/registro-abierto";
export {
  crearEventoAdmin,
  editarEventoAdmin,
  detalleEventoAdmin,
  editarEvento,
  eliminarEvento,
  suspenderEvento,
  eventosAdmin,
  audienciaEventoAdmin,
  marcarAsistenciaEventoAdmin,
} from "./application/crear-evento";
export type { AsistenteEventoAdmin } from "./application/crear-evento";
export type {
  TipoEvento,
  EventoCreado,
  GuiaConZoom,
  FichaGuia,
  EventoAdmin,
  EventoAdminCreado,
} from "./application/crear-evento";
export {
  crearInvitacionGuia,
  revocarInvitacionGuia,
  enlacesDeGuias,
  fichaPorInvitacion,
  completarInvitacionGuia,
} from "./application/invitacion-guia";
export type {
  InvitacionEmitida,
  EstadoEnlaceGuia,
  FichaPrellenada,
  DatosWizard,
} from "./application/invitacion-guia";
export {
  TIPOS_EVENTO_ADMIN,
  CODIGOS_EVENTO_ADMIN,
  DURACION_ADMIN_MIN,
  DURACION_ADMIN_MAX,
  etiquetaEventoAdmin,
} from "./domain/evento-admin";
export type { TipoEventoAdmin } from "./domain/evento-admin";
export {
  avisarCancelacion,
  resolverCancelacion,
  cancelarPorGuia,
  cancelacionDeSesion,
  listarCancelaciones,
  SQL_SESION_CANCELADA,
} from "./application/cancelacion";
export type { Cancelacion, FilaCancelacion, EstadoCancelacion } from "./application/cancelacion";
export {
  listarLinksClub,
  crearLinkClub,
  editarLinkClub,
  eliminarLinkClub,
} from "./application/link-club";
export type { LinkClub } from "./application/link-club";
export { DIAS_SEMANA } from "./domain/link-club";
export {
  SQL_LINK_CLUB,
  SQL_EN_LISTA,
  SQL_INSCRITOS,
  SQL_EN_RESERVA,
} from "./infrastructure/scheduling-repository";
export { sesionesServicio } from "./application/servicio";
export type { SesionServicio, EstadoSesionServicio } from "./application/servicio";
export {
  agendadosWelcome,
  reagendamientosWelcome,
  welcomePorReagendar,
  pendientesWelcome,
  candidatosVideoWelcome,
  videoWelcome,
  guardarVideoWelcome,
  enviarVideosWelcome,
  MAX_VIDEOS_POR_TANDA,
} from "./application/servicio-welcome";
export type {
  AgendadoWelcome,
  EstadoWelcome,
  InasistenteWelcome,
  PendienteWelcome,
  MotivoPendiente,
  CandidatoVideo,
  ResultadoVideo,
} from "./application/servicio-welcome";
export { MAX_INTENTOS_WELCOME } from "./application/welcome";
export { colisionesDeCampania } from "./application/colisiones";
export type { Colision } from "./application/colisiones";
export {
  crearWelcome,
  editarWelcome,
  listarWelcomes,
  detalleWelcome,
  guiaDeWelcome,
  eliminarWelcome,
  marcarAsistenciaWelcome,
  welcomesDisponibles,
  reservarWelcomeTx,
  welcomeDeNino,
} from "./application/welcome";
export type {
  WelcomeResumen,
  InscritoWelcome,
  WelcomeDisponible,
  WelcomeDeNino,
} from "./application/welcome";
export {
  NIVELES_WELCOME,
  NIVEL_WELCOME_DEFECTO,
  PAISES_WELCOME,
  CURSOS_WELCOME,
  DURACION_WELCOME_MIN,
  DURACION_WELCOME_MAX,
  LIMITE_WELCOME_MAX,
} from "./domain/welcome";
export type { NivelWelcome } from "./domain/welcome";
export { DIAS_VIGENCIA_INVITACION } from "./domain/invitacion";
export { SQL_ORDINAL_CLASE } from "./domain/ordinal-sesion";
export type { EstadoInvitacion } from "./domain/invitacion";
export {
  PAISES_FERIADO,
  NOMBRE_MIN as NOMBRE_FERIADO_MIN,
  NOMBRE_MAX as NOMBRE_FERIADO_MAX,
  feriadosDelMes,
  previoFeriadoPropio,
  crearFeriadoPropio,
  quitarFeriadoPropio,
  salonesPendientesDeFeriados,
  regenerarSalonPendiente,
  type FeriadoDelMes,
  type PrevioFeriado,
  type ResultadoFeriado,
  type SalonPendiente,
} from "./application/feriados-propios";
export {
  DIAS_MAX_BUSQUEDA as DIAS_MAX_BUSQUEDA_SUSPENSION,
  MOTIVO_SUSPENSION_MIN,
  MOTIVO_SUSPENSION_MAX,
  opcionesSuspension,
  sesionesParaSuspender,
  previoSuspension,
  suspenderSesiones,
  suspensionesRegistradas,
  reactivarSuspension,
  suspenderDia,
  type ImpactoSuspension,
  type ResultadoSuspension,
  type SesionSuspendible,
  type SuspensionRegistrada,
} from "./application/suspensiones";
export {
  DIAS_FESTIVOS_DEFECTO,
  DIAS_FESTIVOS_MAXIMO,
  festivoDe,
  festivosProximos,
  ninoAfectadoPorFestivo,
  type AlumnoAfectado,
  type FestivoImpacto,
  type SalonAfectado,
} from "./application/festivos";
