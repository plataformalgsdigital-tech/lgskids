# CLAUDE.md — KIDS2026

> Este archivo debe mantenerse PRECISO. En Mosaico quedó describiendo tablas
> inexistentes y causó fallas reales. Si cambias comportamiento, actualízalo.

## Qué es

Plataforma de gestión académica de **LGS Kids** (inglés para niños 5–13
años: **JUNIOR 5–9, YOUNGSTER 10–13**). Dominio: `lgskidsplataforma.com`.
Multi-país: CL, CO, EC, PE.

**Modelo de cohortes con horario fijo**: el niño NO agenda; se matricula en
un salón y asiste a lo que el salón programe. La lista de sesión se deriva
del salón, nunca de una acción del estudiante.

## Estado actual

- **Fase 3 (identidad, acceso, auditoría) completada**: login por username
  (JWT 15 min + refresh rotativo con detección de reuso por familia), RBAC
  con alcance por país, auditoría, rate limiting persistido, UI /login y
  /panel con menú por permisos.
- **Esquema Prisma 7**: `prisma/schema.prisma` (URLs en `prisma.config.ts`,
  NO en el schema — cambio de Prisma 7). Migración inicial
  `20260723000000_identity_access_audit`. Todo instante es `timestamptz`.
- El acceso a datos usa SQL parametrizado vía `platform/db` (el client de
  Prisma se adoptará cuando aporte; CLI solo para esquema/migraciones).
- Rutas protegidas: `handlerWithAuth` + `getAccessProfile(...).requirePermission(...)`
  endpoint por endpoint. El autenticador se registra en `src/instrumentation.ts`
  (con guard `NEXT_RUNTIME === "nodejs"` — obligatorio para que el build Edge
  no intente compilar argon2/pg).
- Comandos nuevos: `pnpm seed` (países, roles, permisos, admin — exige
  SEED_ADMIN_PASSWORD), `pnpm migrate:dev|deploy`, `pnpm worker:dev`.
- **Fase 4 (`catalog`) completada**: migración `20260724000000_catalog`
  (campaña, curso, nivel, lección, cuestionario). Crear campaña genera EN
  UNA TRANSACCIÓN los cursos Junior+Youngster con **5 niveles** c/u
  (Rookie 2m · Champion 2m · Elite 3m · Legendary 3m · Ultimate Stage 2m = 12
  meses; `catalog_level.duracion_meses`), 4 lecciones por nivel (cuestionario
  de práctica c/u) y un Level Up por nivel: 2/10/40/50 filas. **Fechas (2026-08-24)**: la campaña pide `inicio`
  (comercial) + `inicio del curso`; `fin` = inicio + **12 meses** (EDITABLE
  vía `PATCH /api/catalog/campaigns/[id]` → `actualizarFechasCampania`; NO
  toca `final_curso`). `final_venta` (cierre de matrícula) = inicio del curso
  - **3 semanas**. El curso arranca en su fecha; `final_curso` = fin de campaña
    (nominal, NUNCA reescrito). Estado de campaña SIEMPRE derivado por fecha
    (nunca almacenado): **EN_MATRÍCULA** hasta `final_venta` (única visible en el
    wizard de contratos y en el intake, que ya filtran EN_MATRICULA) → **ACTIVA**
    → **CERRADA/Inactiva** al pasar `fin`. Fechas DATE puro leído con `::text`.
    Permisos: `catalogo.gestionar` (admin, coordinador) y `catalogo.ver`
    (+ guía). UI: /panel/campanias (wizard: campaña + crea JUNIOR/YOUNGSTER
    Salón 1–6 DESDE EL CATÁLOGO de horarios por número/grupo).
- **Referencia curricular (2026-08-25)**: evaluada la tabla plana `NIVELES` de
  MOSAICO; en KIDS se materializa como **tabla MAESTRA `catalog_curso`**
  (migraciones `20260825000001`/`...002`), INDEPENDIENTE de campañas: una fila
  por `(curso, nivel, unidad, leccion)` (la **unidad** agrupa las unidades del
  nivel) con `quiz` (JSONB, cuestionario, antes de `leccion`), `contenido`
  (temario md), `video`, `clubes`/`material_usuario`/`material_guia`/
  `actividades`/`recursos` (JSONB) + `orden`. El contenido de "Junior·Rookie·Lección 1" es el mismo en toda
  campaña → se carga UNA vez aquí. Es la fuente para paneles de alumno/guía y
  actividades de seguimiento (consumo aún pendiente). CRUD:
  `GET|POST /api/catalog/curso` + `GET|PUT|DELETE /api/catalog/curso/[id]`
  (`curso-referencia.ts`; único por curso·nivel·unidad·lección; ver=catalogo.ver,
  escribir=catalogo.gestionar). **Import CSV (2026-09-30: Administración ›
  Mantenimiento › "Carga catálogo Curso")**, `/panel/mantenimiento/catalogo-curso`
  (la ruta vieja `…/mantenimiento-cursos/subir-curso` redirige). Tres pasos: el
  navegador revisa el FORMATO; `POST /api/catalog/curso/bulk/validar`
  (`validarImportacionCurso`) VALIDA contra la base sin escribir y dice por fila
  Nueva / Actualiza (y QUÉ cambia) / Sin cambios / Error, con avisos; y
  `POST /api/catalog/curso/bulk` carga solo tras CONFIRMAR en un modal. Las dos
  usan la MISMA regla pura, `planificarFila` (`domain/importacion-curso.ts`), para
  que el previo no prometa algo distinto de lo que se escribe. **La carga es TODO
  O NADA** (`withTransaction`): antes iba fila por fila y un error a la mitad
  dejaba el nivel entre dos versiones del archivo. **Lo que el CSV no trae, no se
  toca**: los CUESTIONARIOS (`quiz` — la versión anterior escribía `quiz = NULL` en
  cada lección existente y se llevaba las evaluaciones de Gestión de Contenido; el
  esquema del bulk ni siquiera acepta `quiz`), las columnas AUSENTES del encabezado
  y las ZONAS de los juegos sobre la lámina, que se conservan en las actividades
  que siguen con el MISMO ENLACE (el nombre se corrige a menudo; el enlace no). Una
  columna que viene VACÍA sí borra: es lo que dice el archivo. Pruebas:
  `importacion-curso.test.ts` e `importacion-curso-integration.test.ts`.
  **Codificación (2026-10-14)**: el Excel en español guarda "CSV (delimitado por
  comas)" en ANSI (Windows-1252) y la pantalla lo leía como UTF-8, así que cada
  tilde llegaba como "�" ("Evaluaci�n", "don�t"). `decodificarCsv` (`src/ui/csv.ts`)
  prueba UTF-8 ESTRICTO y, si no lo es, decodifica Windows-1252 A MANO —el
  `TextDecoder("windows-1252")` de Node es Latin-1 y pierde ’ “ ” –—; y un "�" que
  ya venga dentro del archivo se rechaza antes de validar. **Sobrantes**: el previo
  lista las lecciones GUARDADAS de los niveles del archivo que el archivo ya no trae
  (`sobrantes`): la carga no las borra y siguen corriendo la lección de las
  sesiones (así quedó una "Leccion 1" vacía en Junior·Rookie); se borran en
  Referencia curricular. **Corrección en producción (2026-10-14)**, con respaldo en
  `respaldo-catalogo-2026-10-14.json` (Descargas) y auditoría
  `catalog.curso_referencia_corregida|eliminada` sin actor: se borró esa fila, se
  quitaron los datos de EJEMPLO de Junior·Rookie·Leccion 0 (`wordwall.net/x`,
  `materials/g1.pdf`…), se corrigieron "Evalucion" y las tildes, y **Ultimate
  Stage**, que venía numerado desde la Leccion 26, empieza en la 1 en los dos cursos.
  OJO: volver a subir el archivo VIEJO crearía de nuevo esas lecciones con su
  nombre anterior (la clave es curso·nivel·unidad·lección); el previo las mostraría
  como "Nueva" y las corregidas como sobrantes.
  **Separador autodetectado** (`detectarSeparador`
  cuenta `,` vs `;` SOLO en el encabezado: el Excel en español exporta con `;`) y
  `ULTIMATE STAGE` se acepta como `ULTIMATE`. Columnas obligatorias: **curso,
  nivel, unidad, leccion, orden**. Listas en CSV: ítems `Nombre|enlace` separados por `;`.
  La plantilla que descarga la pantalla va con `;` y BOM: el BOM se arma con
  `String.fromCharCode(0xfeff)` porque las herramientas de edición convierten el
  escape `\uFEFF` en el carácter invisible.
  **Gestión de Contenido en TRES cajas (2026-11-12)**: tras elegir curso y nivel, la pantalla separa **Contenido del curso** (título, unidad, orden, temario, video), **Evaluaciones** (cuestionarios, POR LECCIÓN) y **Actividades WordWall** (POR UNIDAD: se agrupan las lecciones de la unidad y cada actividad se guarda en la lección donde ya estaba —conserva su zona en la lámina—; las nuevas van a la primera de la unidad). Cada caja manda solo sus campos al PUT (lo ausente se conserva). **Gestión de Contenido** (`/panel/mantenimiento-cursos/gestion-contenido`, estilo
  MOSAICO): editor guiado por Curso→Nivel que edita el temario y la **evaluación de
  cada lección con VARIOS cuestionarios** (`quiz = { cuestionarios: [{titulo, minutos,
preguntas: [{tipo: opcion_multiple|verdadero_falso|respuesta_escrita, enunciado,
opciones[], correcta}] }] }`). El campo `quiz` de la API es JSON libre: cada editor
  define su forma (Referencia guarda un arreglo de preguntas; Gestión de Contenido, los
  cuestionarios). **Editar una lección (`PUT /api/catalog/curso/[id]` →
  `actualizarCursoReferencia`) NO borra lo que el editor no manda** (corregido
  2026-10-06): Gestión de Contenido envía solo temario, video, actividades y
  cuestionarios, y antes guardar dejaba en `[]` el material del guía y del alumno,
  los recursos y los clubes, y las actividades perdían su zona en la lámina (el
  esquema de la API descarta `x/y/w/h`). Usa la MISMA regla de la carga por CSV,
  `planificarFila`: campo ausente = se conserva, vacío = se borra, zonas por enlace.
  Única diferencia: aquí el cuestionario que viene reemplaza al guardado (`null` lo
  borra). Prueba: `curso-referencia-editar-integration.test.ts`. La migración `20260825000000` había puesto la
  referencia en `catalog_lesson` (por campaña) — se RETIRÓ (superada por
  `catalog_curso`); quedan como PENDIENTE (¿se necesitan?) las referencias de
  `catalog_level` (`descripcion`,`recursos`) y `catalog_quiz` (`modo`,`minutos`,
  preguntas en `contenido`) con `GET|PUT /api/catalog/{levels|quizzes}/[id]/referencia`.
- **Fase 5 (`people` + `contracts`) completada**: migración
  `20260725000000_people_contracts`. Persona (doc único por país+tipo+número,
  SIN unique de email), apoderado–niño, contrato con país (ADR-0009).
  **Vigencia: UNA función** (`contracts/domain/vigencia.ts`) + gemelo SQL
  `SQL_CONTRATO_VENCIDO` (+2 días de gracia) — NO reimplementar. Edad
  validada contra fecha de nacimiento a la fecha de inicio. **Aprobar
  contrato = ALTA ÚNICA transaccional** (credenciales autogeneradas +
  correo sintético + rol alumno por país; Fase 7 le sumará matrícula).
  OnHold/reactivar extiende `final_contrato` por los días pausados.
  **Duración fija (2026-09-21)**: `final_contrato` = inicio + **12 meses**
  (`finalDeContrato`, `MESES_CONTRATO`; el día 31 o el 29-feb caen al último día
  del mes). YA NO se recibe: el wizard de reservas dejó de pedirlo y la puerta
  del intake lo ignora (Zod descarta el campo sin error, así que LGS no se rompe
  si lo sigue mandando). La migración `20260921100000` recalculó los contratos
  vivos como inicio + 12 meses + los días que ya se habían extendido. La cuenta
  del alumno se DESACTIVA cuando vence: 12 meses + pausas + 2 días de gracia.
  **El barrido de vencidos solo mira APROBADO**: antes también tomaba ONHOLD y
  podía inactivar a un niño PAUSADO, cuyo `final_contrato` todavía no incluye los
  días que la reactivación le va a sumar.
  **Renovación (2026-09-22)**: el niño que VUELVE tras vencer (persona y cuenta
  INACTIVAS por la cascada) puede recibir un contrato nuevo —`crearContrato` ya no
  exige beneficiario activo, solo titular— y **aprobarlo lo reactiva**: persona
  ACTIVA, cuenta ACTIVA con el MISMO usuario y rol alumno del país del contrato
  nuevo (`reactivarUsuarioTx`; `aprobarContrato` devuelve `reactivado`). Antes se
  rechazaba el contrato y, aunque se forzara, la cuenta seguía apagada con el
  contrato vigente. Probado en `ciclo-contrato-integration.test.ts`.
  Inactivar = cascada sincronizada (contrato+persona+credenciales+sesiones)
  solo si no hay otros contratos vivos. Worker: barrido de vencidos cada
  6 h. Permisos: personas.gestionar/ver, contratos.gestionar/ver.
  UI: /panel/personas y /panel/contratos.
  **Contratos: lista y FICHA (2026-09-27)**. `/panel/contratos` es una TABLA
  —campaña, N° de contrato, titular, documento, fecha y estado— con filtro de
  **salón**; la fila entera abre la ficha. `/panel/contratos/[id]`
  (`GET /api/contracts/[id]` → `fichaContrato`) es el resumen de matrícula al
  estilo de LGS: el titular arriba y los **beneficiarios** en tarjetas, con sus
  **HERMANOS** —los otros contratos de KIDS salidos del MISMO N° de LGS, que se
  distinguen por el sufijo `#documento`—, y cada tarjeta actúa sobre SU contrato
  (aprobar, matricular, cambiar salón, cambiar curso, pausar/reactivar,
  inactivar).
  **INACTIVAR y ACTIVAR desde KIDS avisan a LGS (2026-11-23)**: el botón Inactivar de la ficha
  (`inactivarContratoDePanel`) y el nuevo **✔ Activar** de un contrato INACTIVO
  (`reactivarContratoInactivo`, `POST /api/contracts/[id]/activate`, misma opción
  `op.contratos.inactivar`, motivo obligatorio) llaman PRIMERO a `POST {LGS_API_URL}/api/kids-sync/estado`
  (`avisarEstadoALgs`, `{externalRef, accion: inactivar|reactivar, motivo, ejecutadoPor}`): LGS lo deja como
  con su botón Inactivar (estadoInactivo, clases futuras, login) SIN avisar de vuelta (`desdeKids`, sin eco) y
  es idempotente (`aplicado: false` si ya estaba así). Si LGS rechaza o no responde, no se cambia en ningún
  lado; un contrato sin N° de LGS no avisa. Antes inactivar en KIDS NO llegaba a LGS. Activar deja contrato
  APROBADO, persona ACTIVA y cuenta encendida, NO mueve la vigencia: si el contrato ya venció dice "usa Extender
  vigencia" (que también reactiva), porque el barrido de vencidos lo volvería a inactivar; la matrícula se
  canceló al inactivar, así que puede quedar `requiereMatricula`. El vencimiento automático y la baja desde LGS
  NO avisan (LGS ya lo sabe o lo hizo). Prueba: `ciclo-contrato-integration.test.ts`.
  **Buscar (2026-10-15)**: la lista tiene un campo "Buscar" (`GET /api/contracts?buscar=`)
  que busca POR PALABRAS en el nombre y el documento del niño Y del titular, el
  usuario, el N° de LGS (sin sufijo trae a los hermanos) y el N° interno exacto. La
  regla es la del buscador de Kids, que pasó a `src/platform/db/busqueda.ts`
  (`condicionesPorPalabras`): `contracts` no puede importar de `people` (ciclo).
  **CAMBIO DE CURSO** (`POST /api/contracts/[id]/curso` → `cambiarCursoContrato`):
  cambia `tipo_curso` del contrato **Y** mueve la matrícula en UNA transacción —de
  quedar en cursos distintos, el siguiente cambio de salón lo rechazaría
  `matricularTx` sin que nadie supiera por qué—. El par cerrar+matricular vive en
  `moverMatriculaTx` (enrollment), compartido con el cambio académico.
  **La EDAD advierte, NO bloquea**, a propósito: los rangos son disjuntos (6–9 y
  10–13) y se miden a la fecha de INICIO, así que exigirla como en el alta haría
  imposible TODO cambio de curso. Los casos reales son justo los que la regla del
  alta no contempla —el niño cumplió años, o llegó con la fecha de nacimiento mal
  y se corrigió—. El aviso viaja en la respuesta y queda en la auditoría
  (`contracts.curso_cambiado`) junto al motivo. Probado en
  `cambio-curso-integration.test.ts`.
  **NIÑO es un PAPEL, no una edad (2026-09-27)**: la sección Kids
  (`/panel/personas`, `listNinos`) filtraba por "tiene fecha de nacimiento" y
  listaba también a los APODERADOS —LGS manda también la del titular—, que
  salían sin campaña ni curso. Ahora lista a quien es beneficiario de un contrato
  o el menor de un `people_guardianship` (`ES_NINO`). Tiene además filtro de
  **salón**, derivado de la matrícula VIVA (la lista del salón sale de las
  matrículas, nunca de una tabla aparte), y cada fila muestra su salón.
  **Buscador (2026-10-13)**: el campo "Buscar" de Kids (antes solo documento)
  manda `buscar` y `listNinos` busca **por palabras** —cada una en nombre,
  apellido, usuario, N° de contrato o documento—, sin tildes ni mayúsculas y con
  el documento sin puntos ni guiones: "elysa acevedo" y "acevedo elysa" dan lo
  mismo, y el N° de LGS sin sufijo trae a TODOS los hermanos. Despliega una lista
  para elegir y abrir la ficha, con los hermanos agrupados bajo su contrato. El
  buscador global usa la misma consulta.
  **Caja "Contrato" de la ficha (2026-11-18)**: las etiquetas son **Fecha contrato (Reserva)**
  (`inicio`), **Fecha final contrato** (`finalContrato`), **Fecha de reserva**
  (`detalleNino.fechaReserva`: el día, hora de Bogotá, en que KIDS REGISTRÓ el contrato,
  `contracts_contract.created_at`) y **Fecha de aprobación** (`fechaAprobacion`: la última
  `contracts.aprobado` de la auditoría, hora de Bogotá, SIN columna nueva; "—" si no se aprobó o si se
  aprobó antes de que la auditoría la registrara). Ojo: la "Fecha contrato" es el `inicio` que se escribe
  en el wizard o manda LGS (`inicioContrato`), de la que salen los 12 meses y la edad; NO es el instante
  del registro, que puede ser posterior (en datos locales, inicio 2026-08-03 con registro 2026-11-06):
  por eso hay DOS campos.
  **Ficha del niño** (`/panel/personas/[id]`, 2026-10-02): "Datos personales" va en
  tres líneas fijas —identidad · correo (dos columnas, porque el sintético es largo
  y se montaba sobre el teléfono), teléfono y plataforma · usuario y clave—. La
  clave se ve con "Ver clave" SOLO si quien mira es superadmin o tiene
  `usuarios.ver_clave` (la respuesta trae
  `puedeVerClaves` y `userId`; la ruta de la bóveda lo vuelve a exigir). El guía
  sale por su NOMBRE (`scheduling_guia`), no por el usuario generado.
  **"✏️ Editar datos" (2026-11-11)**, junto a "Enviar acceso por WhatsApp"
  (`EditarDatosModal.tsx`, `GET|PUT /api/contracts/ninos/[id]/datos` →
  `datosNinoEditables`/`editarDatosNino` en `contracts/application/datos-nino.ts`;
  `personas.gestionar` + opción `op.kids.editar_datos`, migración
  `20261111000000`, con alcance por país). Edita del niño fecha de nacimiento,
  correo y teléfono, y de su apoderado nombre, correo, teléfono y parentesco, en UNA
  transacción con auditoría del antes y el después (`contracts.datos_nino_editados`).
  **NO se editan** (decisión del negocio; el esquema ni los recibe): nombre,
  documento, usuario y país del niño, nada académico ni del contrato, el documento
  del apoderado y el NOMBRE del apoderado que es TITULAR (es dato del contrato). Si el
  niño compartía correo/teléfono con el apoderado y solo se cambia el del apoderado,
  el niño lo sigue; uno propio no se pisa. La cuenta del niño toma el correo nuevo
  si lleva correo familiar o sintético (`actualizarCorreoFamiliarTx`). **LGS
  PRIMERO**, como el OnHold y la extensión: si el contrato viene de LGS, antes de
  guardar se llama `POST {LGS_API_URL}/api/kids-sync/datos-nino`
  (`avisarDatosNinoALgs` en `infrastructure/lgs-sync.ts`); si LGS rechaza o no
  responde, no se guarda en ningún lado. Va UNA llamada por cada niño de LGS con ese
  apoderado (allá cada hermano guarda su copia del apoderado). LGS actualiza el
  beneficiario en `PEOPLE`/`ACADEMICA` y SIEMPRE la copia del apoderado en
  `KIDS_INSCRIPCIONES` —también si es el titular: ahí solo teléfono, correo y
  parentesco, sin tocar el `PEOPLE` ni el login del titular (corregido 2026-11-12: la
  ficha de LGS seguía mostrando el teléfono viejo)—. Al revés, "Modificar apoderado"
  de LGS deja editar el teléfono y el correo del apoderado-titular y los manda a KIDS
  por `…/reservations/[ref]/apoderado` con el titular como persona (se conserva su
  nombre). Prueba (con LGS simulado):
  `contracts/tests/datos-nino-integration.test.ts`.
  **El encabezado dice dónde va (2026-10-15)**: una línea "Curso · Nivel · Lección"
  bajo la de ID/Contrato/Programa, leída del MISMO avance que Academic Info
  (`personas/[id]/ubicacion.ts`, `ubicacionActual`: primer nivel sin completar y la
  práctica que sigue, "N de 4"); sin `progresion.ver` no se muestra.
  **Siguiente clase (2026-10-16)**: arriba a la derecha del encabezado, una caja
  (`personas/[id]/SiguienteClase.tsx`) con la próxima clase del salón —fecha en el
  reloj del salón, hora de Chile y de Colombia/Ecuador/Perú, guía— y su ENLACE, con
  "Copiar enlace" y "Copiar con fecha y hora" (el texto para pegarle a la familia).
  Sale de `detalleNino.siguienteClase`: la primera sesión que aún no termina, sin
  las canceladas sin reemplazo, con el guía y la sala de ESA sesión.
  **Administrative Info (2026-12-11)**: tercera pestaña de la ficha del niño
  (`op.kids.administrative_info`, base `contratos.ver`, migración `20261211000000`).
  Lleva las cajas **Contrato** y **Apoderado** (se movieron de General Info) y el
  **Resumen de matrícula de ESE niño** (`ResumenMatricula` con `soloEste`, el MISMO
  componente de `/panel/contratos/[id]`, sin titular ni hermanos): aprobar, matricular,
  cambiar salón/curso, hold/reactivar, extender e inactivar/activar, cada una con su
  `op.contratos.*`. **Qué se refleja en LGS** (solo contratos con `external_ref`):
  hold, reactivar, extender, inactivar/activar (LGS PRIMERO, si rechaza no se guarda),
  y cambio de salón, cambio de curso y **matricular** (`sincronizarUbicacionConLgs` →
  `/api/kids-sync/matricula`, best-effort: nunca revierte lo hecho en KIDS; el de
  matricular vive en `POST /api/enrollment`). **Aprobar NO se refleja**: las reservas
  de LGS se aprueban en LGS.
  **Dos pestañas (2026-10-03): General Info** (todo lo anterior) y **Academic Info**
  (`personas/[id]/AcademicInfo.tsx`): ubicación (curso, nivel, salón, lección) con
  el botón **Academic Change**, el avance por nivel (completado / convalidado / en
  curso / pendiente) y la **tabla de asistencia** (`GET /api/attendance/children/[id]`
  → `asistenciaDeNino`): fecha, tipo, guía, nivel, lección, Zoom y asistencia, con
  filtros y acciones Asistió / No asistió / Justificar. Marcar pasa por el MISMO
  `POST /api/attendance/sessions/[id]` de pasar lista (regla 4). Solo se marca en el
  salón ACTUAL (`marcarAsistencia` exige que el niño esté en la lista); las de un
  salón anterior se ven y no se tocan. El historial respeta la VENTANA de cada
  matrícula: quien entra tarde no "faltó" a lo de antes. El guía sin
  `salones.gestionar` ve solo las sesiones que dictó.
  **Academic Change** (`AcademicChangeModal.tsx`, lee `GET /api/contracts/[id]/academico`
  → `opcionesAcademicas`): 1) **Curso**: otro salón del mismo curso
  (`/api/enrollment/[id]/move`, el avance no cambia) o **promover / degradar**
  (`/api/contracts/[id]/curso` con `ubicacion`); 2) **Ajuste**: otro nivel y/o
  lección en el mismo curso y salón (`POST /api/progression/children/[id]/ubicacion`),
  con **"Alinear con el salón"**. Siempre elegir → resumen antes/después → confirmar.
  Cada salón destino se ofrece con su **horario y su país** ("MAR-JUE 17:00-18:00
  (Chile)", hora de PARED del salón) y el resumen compara el horario de antes y el
  de después (2026-10-15); el formato vive en `src/ui/horario.ts` (`resumenHorario`),
  el mismo de la columna Horario de la ficha de campaña. **Campaña destino (2026-11-12)**: "Cambiar de salón" trae un selector de CAMPAÑA
  (por defecto la del niño; también las anteriores aún en marcha y las siguientes) y
  el salón se lista SOLO por nombre, horario y cupo. En la misma campaña va por
  `/api/enrollment/[id]/move` (el avance no cambia); en OTRA es otro curso del
  catálogo con su propio avance, así que usa `cambiarCursoContrato` con el MISMO tipo
  de curso + salón + `ubicacion` (solo rechaza "ya está en ese curso" si no viene
  salón). `OpcionesAcademicas` ganó `campaignId` (en `actual` y en cada salón).
  Prueba: `cambio-curso-integration.test.ts`. No hay restricción por
  país: un niño de Chile puede ir a un salón de Colombia (horario y feriados del salón).
  El modal NO escribe por su cuenta: cada opción usa el camino que ya cuida sus
  invariantes (reglas 4 y 5). Permiso `matriculas.gestionar` (cambiar de curso,
  además `contratos.gestionar`).
  **"En qué punto va el salón"** (`contracts/domain/punto-salon.ts`): su última clase
  empezada → la lección del catálogo (pos de total en su nivel) → prácticas sugeridas
  = ⌊(pos−1)/total × 4⌋. Hay DOS medidas de "lección": el calendario dicta las del
  catálogo Curso (18–25 por nivel) y la progresión cuenta las 4 prácticas del nivel.
- **Fase 6 (`scheduling`) completada**: migración `20260726000000_scheduling`
  (salón, slots, sesiones, feriados, suspensiones). Salón: zona operativa Y
  calendario de feriados configurables por salón; slots SESION/CLUB.
  **Generación determinística** (`scheduling/domain/generacion.ts`): conteo
  NOMINAL desde `(inicio, final_curso, díaSemana)`; feriados/suspensiones
  corren la sesión AL FINAL conservando el total; el fin real es la última
  sesión y `final_curso` jamás cambia (invariante probado: regenerar N
  veces = mismo conjunto). Feriados por CÓDIGO 4 países (computus de
  Pascua, Ley Emiliani CO, trasladables CL) + `feriados-extra.ts` curado
  que SOLO SUMA; se materializan en tabla antes de generar. Suspensión:
  motivo obligatorio, en tabla, con regeneración inmediata. Inserción de
  sesiones POR LOTES (unnest). `starts_at` = pared de reloj del salón →
  UTC (DST chileno probado). Permisos: salones.gestionar/ver.
  UI: /panel/salones (+ detalle con suspender/regenerar).
- **Fase 7 (`enrollment`) completada**: migración
  `20260727000000_enrollment_contract_numero` (matrículas + `numero` SERIAL
  en contratos). **La lista del salón se DERIVA de matrículas ACTIVAS** —
  no hay tabla de inscripciones que se desincronice. `matricularTx` es el
  núcleo único compartido por todos los caminos (matricular directo,
  aprobar contrato con salón, cambio académico): cupo con `FOR UPDATE`
  (sin carreras), tipo de curso validado, una ACTIVA por contrato.
  Cambio académico: cierra con motivo (historial) + crea nueva validando
  cupo, en una transacción.
  **Reserva ≠ inscrito (2026-12-03, decisión del negocio)**: la matrícula
  RESERVADA (contrato sin aprobar) OCUPA CUPO pero NO está en la lista de la
  sesión, no se le pasa asistencia (`getRosterConPais` y `marcarAsistencia`
  solo ACTIVA) ni se le reporta caso desde la sesión; entra al aprobar. La
  cuenta se dice "8 inscritos + 2 en reserva": `SQL_EN_LISTA` (cupo) =
  `SQL_INSCRITOS` (aprobados + agendados) + `SQL_EN_RESERVA` (scheduling); la
  agenda manda `ocupados` y `enReserva`, `getSessionInfo` `enReserva`, el
  Tablero `inscritos`/`enReserva`, y el texto sale de `src/ui/inscritos.ts`.
  Prueba en `reserva-lgs-integration.test.ts`. La cascada de inactivar contrato CANCELA la
  matrícula. Aprobar contrato acepta `classroomId` opcional (alta única
  completa). **Buscador global** en el panel (`/api/search` + /panel/buscar):
  N° de contrato, documento, nombre, apellido o username, respetando
  alcance por país. Permisos: matriculas.gestionar/ver (guía ve).
  **Desde 2026-10-03 los NIÑOS salen primero y con su programa** —la misma línea
  del encabezado de su ficha: ID, contrato, programa (campaña y curso) y estado—,
  vía `listarNinos({ buscar })`, que busca también por N° de contrato (interno o de
  LGS). Las demás personas (apoderados, titulares) y los contratos van debajo SIN
  repetir a esos niños.
- **Fase 8 (`attendance` + `assessment`) completada**: migración
  `20260728000000_attendance_assessment`. Asistencia: UNA marca por
  (sesión, niño) con UPSERT — individual y masiva pasan por el MISMO
  camino (`marcarAsistencia`); JUSTIFICADO exige justificación; la lista
  muestra AVISO cuando la fecha es feriado en el país del NIÑO (política
  de docs/operacion/politica-feriados-asistencia.md). Cuestionarios:
  intentos con umbral 70/100 (PROVISIONAL — `assessment/domain/calificacion.ts`,
  reintentos ilimitados), validando matrícula activa en el curso del quiz.
  **Hooks de Fase 9**: `marcarAsistencia` y `registrarIntento` son LOS DOS
  únicos caminos que dispararán la función central de progresión.
  UI: clic en una sesión del salón → página de asistencia con quiz inline.
  `ver-base-datos.bat` abre Prisma Studio (puerto 5555). Permisos:
  asistencia.gestionar/ver, evaluaciones.gestionar/ver (guía gestiona).
- **Fase 9 (`progression`) completada**: migración `20260729000000_progression`.
  **LA FUNCIÓN CENTRAL** (`progression/application/recalcular.ts`):
  4 prácticas aprobadas + Level Up aprobado ⇒ nivel COMPLETADO ⇒ MEDALLA;
  TODOS los niveles del curso completados ⇒ DIPLOMA (derivado de los niveles
  reales del curso, agnóstico al conteo — hoy 5). DERIVADA de assessment (nada se edita a mano),
  IDEMPOTENTE (premios una sola vez) y RECUPERABLE (cualquier invocación
  re-deriva todo). NO cuenta sesiones asistidas. **Caminos que la
  disparan** (verificados por `progression/tests/caminos-progresion.test.ts`
  — agregar un camino nuevo EXIGE sumarlo ahí): 1) marcarAsistencia, 2) registrarIntento, 3) worker recalculo_global cada 12 h (red de
  seguridad), 4) `ubicarNino` (Academic Change › Ajuste) y 5) `cambiarCursoContrato`
  (promover/degradar: cada curso tiene su propio avance).
  **UBICACIÓN ACADÉMICA (2026-10-03, migración `20261003000000_ubicacion_academica`)**:
  el punto de partida que fija coordinación —un nivel y cuántas de sus lecciones se
  dan por cursadas— para el niño que entra tarde o cambia de curso. NO edita el
  avance: `progression_ubicacion` (una por niño y curso) es una ENTRADA más de la
  función central, y la regla vive pura en `progression/domain/nivel.ts`
  (`estadoNivel`, con pruebas). Los niveles anteriores quedan COMPLETADOS por
  convalidación (`progression_level_progress.convalidado`) **sin medalla** —la
  medalla dice "lo lograste"—; el nivel de la ubicación arranca con esas lecciones;
  el **Level Up no se convalida**. Es un **PISO**: nunca resta lo que el niño aprobó.
  Ubicar en el primer nivel con 0 lecciones BORRA la ubicación (es lo que la
  derivación hace sola), y el avance vuelve a lo ganado. `ubicarTx` lo comparte el
  cambio de curso, en la MISMA transacción que mueve la matrícula: si el nivel no es
  del curso nuevo, no se mueve nada. Pruebas: `nivel.test.ts` y
  `ubicacion-integration.test.ts` (el actor es `sistema-lgs`: `ubicado_por` es FK). Awards con `notificado_en` NULL hasta que Fase 10 envíe por
  WhatsApp. UI: /panel/progreso/[childId] (enlace 📈 en el roster).
  Permiso: progresion.ver.
- **Fase 10 (`reporting` + `notifications` + `files`) completada**:
  migración `20260730000000_notifications_files`. Notifications: patrón
  OUTBOX (encolar barato; el worker despacha cada 5 min con reintentos,
  máx 5) — LogSender sin credenciales, WhatsAppCloudSender (Meta) cuando
  existan WHATSAPP_TOKEN/PHONE_ID; `notificarPremiosPendientes` cada 15
  min arma el mensaje de medalla/diploma al WhatsApp REAL del apoderado.
  Files: StoragePort + LocalStorage (STORAGE_DIR) — PRIVADO por defecto,
  **optimización al subir (2026-09-11)**: toda imagen pasa por `sharp` en
  `files/infrastructure/optimizar-imagen.ts` → WebP q82 acotado a 1600 px
  (`LADO_MAXIMO`). NUNCA lanza: si falla, guarda el original — perder la subida
  por no poder encogerla sería cambiar peso por pérdida de datos. Conserva ALFA
  (los premios y el VoBo son PNG transparentes) y no agranda lo pequeño. El tope
  de 10 MB se mide sobre lo que sube el usuario, no sobre lo que queda en disco.
  Backfill: `pnpm imagenes:optimizar [--aplicar]` (`reoptimizarImagenes`)
  reescribe el MISMO archivo —mismo id y clave— porque las URLs ya están
  repartidas por los paneles y los hotspots cuelgan de ellas. La primera pasada
  dejó **86 MB en 14 MB (−84 %)** en 44 imágenes.
  El arte se sirve con `Cache-Control: private, max-age=31536000, immutable`:
  los bytes de un id no cambian nunca (subir arte nuevo crea otro archivo y
  otra URL), y los 5 minutos de antes hacían rebajar megas en cada visita.
  descarga solo autenticada, MIME allowlist (pdf/jpg/png/webp + **mp3/m4a**
  desde 2026-09-11, para narración de material; el VIDEO queda
  fuera a propósito: los del cuadernillo llegan a 47 MB y eso es trabajo de un
  CDN, no de una ruta autenticada de Node), 10 MB máx (quien llama puede pasar su
  propia `PoliticaArchivo`: el material del alumno admite HTML y 80 MB),
  claves impredecibles. **El adaptador de Spaces ya está** (2026-09-24,
  `infrastructure/spaces-storage.ts`): `getStorage()` lo elige cuando hay
  credenciales, así que producción guarda ahí y desarrollo/CI siguen en disco.
  Reporting:
  asistencia por salón/mes con `AT TIME ZONE cl.timezone` EN SQL,
  ocupación de salones, contratos por país (con alcance). UI:
  /panel/reportes. Permisos: reportes.ver, archivos.gestionar/ver.
- **Fase 11 (despliegue) completada (2026-09-24)**: la plataforma CORRE en
  DigitalOcean. App Platform `lgskids` (región nyc) con tres componentes —`web`,
  el worker `tareas` y el trabajo de pre-despliegue `migrar`—, base `kids2026`
  dentro del clúster `lgs-db` (PostgreSQL 18, usuario propio `kids2026_app`) y
  archivos en **Spaces `lgs-kids`** (nyc3, llave acotada a ese bucket). En
  `https://app.lgskidsplataforma.com` (CNAME desde Hostinger, que sigue sirviendo
  la landing en la raíz del dominio). **Detalle, comandos y trampas: `docs/runbooks/despliegue.md`** —
  leerlo ANTES de tocar el despliegue. Lo esencial:
  - **La imagen se construye AQUÍ y se sube al registro** (`registry.digitalocean.com/lgskids/web`),
    no en DigitalOcean: su integración con GitHub no tiene acceso al repositorio de
    la organización. Empujar la etiqueta `latest` dispara el despliegue solo.
  - **El disco del contenedor es EFÍMERO**: por eso `files` usa Spaces en
    producción (`SPACES_*`, las cuatro o ninguna). Sin ellas la app arranca
    guardando en un disco que se borra en el siguiente despliegue.
  - **La base exige TLS con SU CA** (`DATABASE_CA_CERT`) y filtra por fuentes
    confiables: una app nueva hay que AGREGARLA (`firewalls append`), o falla con
    `P1001` como si la base estuviera caída.
  - El seed se corrió UNA vez a mano; `admin` y `superadmin` nacieron con
    "cambiar clave al entrar".
- Plan de fases: ver `PROMPT_KIDS2026.md` sección 11.

## Gestión de roles y permisos (2026-07-23)

- **Rol = conjunto de permisos marcables** (RBAC editable desde el panel).
  UI /panel/usuarios con 2 pestañas: Usuarios (crear staff —usuario y clave
  GENERADOS, ver "Cuentas de usuario"— + asignar roles con alcance por país) y Roles (crear rol + marcar
  sus permisos con checkboxes). `superadmin` es INTOCABLE (siempre todos
  los permisos; la app y el seed lo fuerzan). El seed llena permisos de un
  rol NO-superadmin solo si está vacío → respeta ediciones del panel.
  Editar permisos de un rol invalida toda la caché de perfiles.
- Desde 2026-08-26 el árbol de permisos incluye los del MENÚ (`seccion.*` y
  `menu.*`), separados de los funcionales — ver "Menú por secciones y Tablero".

## Cuentas de usuario (2026-09-21)

Migración `20260921100000_cuentas_usuario`.

- **Usuario y clave se GENERAN, nunca se reciben**, para el alumno y para el
  staff. El alta de ambos pasa por `crearCuentaTx` (`application/alta-cuenta.ts`),
  que es el ÚNICO camino:
  - usuario = inicial del nombre + primer apellido + 4 dígitos (`baseUsername`;
    respaldo `alumno` o `staff`);
  - clave = `generarPasswordInicial` (4 sílabas + 2 dígitos, se puede dictar por
    teléfono);
  - la unicidad la resuelve `INSERT … ON CONFLICT (username) DO NOTHING RETURNING`
    con hasta 25 intentos: dos altas simultáneas con el mismo nombre no chocan.
    La clave se devuelve UNA vez (`Cache-Control: no-store`) y la cuenta nace con
    `debe_cambiar_password`, **salvo la del ALUMNO** (2026-10-27, decisión del
    negocio: entra con la clave que recibe; `provisionarUsuarioAlumno` pasa
    `debeCambiarClave: false`). La migración `20261027100000` apagó la marca en
    todas las cuentas de alumno existentes (ligadas a una persona y sin otro rol).
    Restablecer la clave desde el panel la sigue encendiendo, también al alumno.
- **Dónde van los demás datos de cada tipo de usuario** (`identity_user` solo
  guarda la cuenta):
  - **alumno** → `people_person` (lo llena el contrato);
  - **guía** → `scheduling_guia` (su ficha por enlace, ver "Alta del guía por
    enlace");
  - **staff** (admin, coordinador…) → `identity_perfil`, con nombres, apellidos,
    teléfono y número de identificación (`doc_numero`, desde 2026-09-22). Es
    nueva: antes el staff no tenía dónde guardar su nombre.
    `listarUsuarios` toma el nombre de la primera que tenga (`COALESCE`), y el
    buscador también busca por nombre.
- **Bóveda de claves: el superadmin PUEDE VER cualquier clave.** Lo decidió el
  negocio sabiendo el costo: con el hash solo, una fuga de la base no entrega
  claves; con la copia, las entrega si además se filtra la llave. Mitigaciones:
  - la copia (`password_cifrada`) va cifrada con **AES-256-GCM**, con el `userId`
    como dato autenticado (AAD), en `infrastructure/boveda-claves.ts`. Una copia
    movida a la fila de otro usuario no se descifra;
  - la llave `PASSWORD_VAULT_KEY` (base64, 32 bytes) vive FUERA de la base, en el
    entorno: robar la base no alcanza. Sin llave, la bóveda queda apagada: no se
    guardan copias y "Ver clave" responde `BOVEDA_APAGADA`;
  - el login SIGUE verificando contra el hash argon2id; la copia nunca autentica;
  - consultarla exige el ROL superadmin **o el permiso `usuarios.ver_clave`**
    (`profile.puedeVerClaves`; desde 2026-10-27, migración `20261027000000`, que lo
    da SOLO al superadmin; la matriz del seed no se lo da al admin). Para que nadie
    se lo dé a sí mismo hay tres frenos: solo un superadmin lo MARCA o lo QUITA en un
    rol (`actualizarPermisosDeRol`), solo un superadmin OTORGA o quita un rol que lo
    tenga (`exigirPuedeOtorgarRol`, que usan todas las puertas que dan roles), y la
    CUENTA de quien lo tiene solo la administra un superadmin
    (`requirePuedeGestionarCuentaDe(otro)`: si no, restablecerle la clave y entrar
    como él daría el permiso). Sin marcarlo, un admin con todos los demás permisos
    sigue sin ver claves. Pruebas: `otorgar-roles.test.ts` y
    `ver-clave-integration.test.ts`;
  - cada consulta queda en la auditoría (`identity.clave_consultada`);
  - se guarda copia en el alta, en el restablecimiento y cuando el usuario cambia
    su propia clave (`changePassword`, vía `BovedaClavesPort`).
    **Las cuentas anteriores a esta migración NO tienen copia** (`SIN_COPIA`) hasta
    que se les restablezca la clave o la cambien.
    **Rotar la llave** deja ilegibles las copias existentes (`ILEGIBLE`); todavía no
    hay script de recifrado.
    **Recuperar la copia desde LGS SIN cambiar la clave (2026-11-12)**: LGS guarda la
    clave INICIAL de cada niño que matriculó (`KIDS_INSCRIPCIONES.kidsPassword`) y la
    entrega a KIDS por `POST {LGS_API_URL}/api/kids-sync/claves-iniciales` (con la
    clave de servicio; `clavesInicialesDeLgs`). `recuperarClavesDesdeLgs`
    (`contracts/application/recuperar-claves.ts`) toma los niños con cuenta SIN copia
    y contrato de LGS, y `guardarCopiaSiCoincide` (identity) la verifica contra el
    hash: SOLO si abre la cuenta guarda la copia cifrada (el hash va en el `WHERE`,
    por si cambió entretanto); si el niño ya la cambió → `NO_COINCIDE` y no se toca.
    No cambia hash, marca ni sesiones. Dos puertas, ambas para quien puede ver claves
    (`puedeVerClaves`): el botón **"↻ Recuperar copia desde LGS"** junto al aviso "Sin
    copia" de la ficha del niño (`POST /api/contracts/ninos/[id]/recuperar-clave`) y la
    tarjeta **"🔑 Claves Sin copia de niños de LGS"** en Usuarios y roles › Consultar
    (`POST /api/contracts/recuperar-claves-lgs` con `aplicar: false` = revisar, sin
    guardar; `true` = recuperar). Ninguna devuelve claves; auditoría
    `identity.copia_clave_recuperada_lgs` con QUIÉNES, nunca cuáles. Prueba:
    `contracts/tests/recuperar-claves-integration.test.ts` (LGS simulado).
- **"Cambiar clave al entrar" se hace cumplir en el SERVIDOR**: con la marca
  encendida, el autenticador responde **403 `DEBE_CAMBIAR_PASSWORD`**
  (`DebeCambiarPasswordError`) a toda ruta salvo `/api/auth/me` y
  `/api/auth/change-password` (`PERMITIDAS_CON_CLAVE_PENDIENTE`). Frena también
  una sesión YA abierta: el access token sigue vivo sus 15 minutos, pero no le
  sirve de nada. En el cliente, `apiFetch` (`irACambiarClaveSiCorresponde`), el
  layout del panel y `/mi-panel` llevan a `/panel/cambiar-password`.
  El panel de usuarios la PRENDE y la APAGA (`PATCH /api/identity/users/[id]`).
  **Con la marca encendida el layout del panel NO dibuja el menú**: solo el
  formulario, un aviso que explica por qué (y que en "Contraseña actual" va la
  clave con la que acaba de entrar) y "Cerrar sesión". Con el menú a la vista,
  cada opción rebotaba al cambio de clave sin explicación y parecía que
  "Usuarios y roles no funciona". Al guardar se va a `/login?clave=cambiada`,
  que lo confirma: las sesiones se cierran y hay que volver a entrar.
- **Olvidé mi clave = solicitud registrada + enlace por WhatsApp** (no por correo:
  la plataforma no envía correo). Hasta 2026-10-21 era solo la solicitud al equipo.
  - `POST /api/public/olvido-clave` (sin sesión) registra en
    `identity_solicitud_clave` y responde SIEMPRE lo mismo (202), exista o no el
    usuario, para que no sirva para descubrir cuentas;
  - como mucho **5 por IP y hora** (`MAX_SOLICITUDES_POR_IP_HORA`);
  - hay UNA pendiente por cuenta (índice único parcial): pedirla otra vez
    actualiza el contacto;
  - el panel las lista arriba de Usuarios y marca la cuenta con 🔔.
    **Restablecer** (`POST /api/identity/users/[id]/restablecer-clave`) hace todo
    en una transacción: clave nueva generada, marca de cambiarla encendida,
    sesiones revocadas, enlace de clave vivo revocado y solicitud ATENDIDA.
  - **Por WhatsApp (2026-10-21, migración `20261021000000_clave_por_whatsapp`)**:
    además de registrarse, si la cuenta existe y está ACTIVA le llega un ENLACE
    de un solo uso (`/restablecer-clave/<token>`, vence en **24 h**, de la base
    solo sale el hash, uno vivo por cuenta, máx. **3 por cuenta en 24 h**) al
    teléfono YA REGISTRADO: el del **apoderado** si es un niño; el de su ficha si
    es **guía**; el de su perfil si es **administrativo** (el país del indicativo
    sale del alcance de su rol; sin país, el número tiene que venir completo).
    Plantilla `restablecer-clave` (`{{enlace}}` es secreto: sale al momento y el
    historial lo guarda tapado). La puerta (`POST /api/public/olvido-clave`) la
    sirve **`notifications`** (`olvido-clave.ts`), que compone la solicitud de
    `identity` con el envío —`identity` no puede importar `notifications`—, y
    manda DESPUÉS de responder (`after()`), para que el tiempo de respuesta no
    delate qué usuarios existen. La página pública (`GET|POST
/api/public/restablecer-clave` → `fichaPorEnlaceClave`/`usarEnlaceClave`)
    pide 8+ con letras y números al niño y la política de 10 al resto, deja la
    clave con "cambiar al entrar" APAGADO, cierra sesiones y da la solicitud por
    ATENDIDA "por el enlace". **La solicitud sigue siendo el REGISTRO**: guarda a
    qué número (tapado) salió el enlace o por qué no (sin teléfono, tope, falla),
    y el panel muestra las pendientes con eso y un **registro de 60 días**
    (`?historial=1`). Sin teléfono, la atiende el equipo como antes. Prueba:
    `notifications/tests/olvido-clave-integration.test.ts`.
- **Contacto del niño = el del apoderado (2026-10-21)**: la reserva
  (`crearReservaBeneficiario`) copia al registro del niño el correo y el celular
  del apoderado si no trae propios (así vienen de LGS), y el alta
  (`provisionarUsuarioAlumno` con `correoFamiliar`) pone en su cuenta el correo de
  la familia en vez del sintético. La migración hizo lo mismo con los niños ya
  existentes. `exigirCorreoLibre` y el índice `identity_user_email_real_unico`
  ignoran los correos `email_familiar`: el correo único sigue valiendo para el
  personal y los guías. **Cambio de apoderado desde LGS** (`…/reservations/[ref]/apoderado`
  → `cambiarApoderadoPorExternalRef`, 2026-10-23): el niño toma el correo y el
  celular del apoderado nuevo y su cuenta el correo familiar nuevo
  (`sincronizarContactoDelNino` + `actualizarCorreoFamiliarTx`, que no pisa un
  correo propio). **Un apoderado o titular NUNCA es un niño** (`exigirNoEsNino`, en
  la reserva y en el cambio de apoderado, 2026-10-23): en el contrato de empresa
  01-16158-26 se escribió en LGS como documento de la apoderada el del OTRO niño;
  KIDS lo encontró por documento, lo dejó de "apoderado" y le copió encima el
  contacto de la mamá. Ahora responde 400 y LGS muestra "KIDS no aceptó el cambio".
  **LGS guarda los teléfonos con indicativo desde 2026-10-21**
  (`normalizarTelefono`: solo dígitos, `573001234567`); `telefonoWhatsApp` los
  acepta tal cual. Lo que LGS cambia en el TITULAR fuera del formulario Kids
  (editar el contrato) NO viaja a KIDS: solo la reserva y el cambio de apoderado.
- **Quién administra la cuenta de quién** (`requisitoParaGestionarCuenta`): hace
  falta tanto como para otorgar el rol MÁS ALTO de esa cuenta
  (`requisitoParaOtorgar`):
  - `superadmin` → solo otro superadmin;
  - `guia` → `usuarios.gestionar`;
  - cualquier otro rol → `roles.asignar`.
    Rige al crear con rol inicial, al asignar rol, al restablecer y al tocar la
    marca de cambiar clave.
    **Trampa ya pagada**: antes, `usuarios.gestionar` bastaba para crear un admin o
    un superadmin, y `roles.asignar` bastaba para dar la llave maestra. Así un
    coordinador podía fabricarse un admin, o restablecer la clave de uno y entrar
    como él.
- Endpoints nuevos:
  - `POST|GET /api/identity/users`;
  - `PATCH /api/identity/users/[id]`;
  - `POST …/[id]/restablecer-clave`;
  - `GET …/[id]/clave` (solo superadmin);
  - `GET /api/identity/solicitudes-clave` y
    `POST /api/identity/solicitudes-clave/[id]/descartar`.
    Auditoría: `identity.usuario_staff_creado`, `identity.clave_restablecida`,
    `identity.clave_consultada`, `identity.debe_cambiar_encendido|apagado`,
    `identity.clave_solicitada` e `identity.solicitud_clave_descartada`.
- **Pruebas locales de la bóveda**: `cuentas-integration.test.ts` salta los casos
  de la bóveda si falta `PASSWORD_VAULT_KEY`, como la prueba de sesión con
  `AUTH_JWT_SECRET`. CI define las dos con valores SOLO de prueba.
- **El seed crea `admin` y `superadmin` con "cambiar clave al entrar"** y con la
  clave que dan las variables `SEED_*`, así que sin copia en la bóveda. En su
  primera entrada van a `/panel/cambiar-password`: no es un fallo. Al cambiarla,
  les queda copia.

## Gestión de usuarios por tipo (2026-09-22, estilo MOSAICO)

Migración `20260922000000_ficha_administrativo`. `/panel/usuarios` dejó de ser una
lista con un alta genérica: la pestaña Usuarios es un **tablero con una tarjeta
por tipo** y un enlace a la consulta. Cada alta llena la cuenta Y la tabla donde
vive la ficha de ese tipo. **Sin tarjeta Comercial**: en KIDS no hay equipo
comercial (vende LGS y llega por Reservas); lo decidió el negocio.

- **Estudiante** (`/panel/usuarios/estudiante`): NO crea cuentas a mano (regla 5).
  Busca al niño (`GET /api/contracts/estudiantes?q=` → `buscarEstudiantes`: N° de
  contrato o LGS, documento, nombre o usuario, con alcance por país) y muestra su
  ficha, apoderados, contratos y el estado de su cuenta: "Ya tiene cuenta… no se
  puede duplicar", "INACTIVA: se reactiva al aprobar la renovación" o "aún no
  tiene: nace al aprobar su contrato". La acción es **Aprobar contrato** —el MISMO
  alta única de `/api/contracts/[id]/approve`—, más restablecer y ver clave.
  `searchContracts` ganó documento de niño y titular, y `ContractListItem` ganó
  `userId`, `cuentaEstado` y `beneficiarioEstado`; lista y búsqueda comparten
  ahora las columnas en `SELECT_ITEM` (antes estaban copiadas).
- **Administrativo** (`/panel/usuarios/administrativo`): rol* (de la matriz,
  menos alumno/guía/apoderado, que tienen su propia puerta; superadmin solo se
  ofrece a un superadmin), plataforma (alcance del rol), nombre*, apellido*,
  correo*, celular y N° de identificación. `POST /api/identity/users` ahora EXIGE
  rol y correo y rechaza guía/alumno/apoderado.
- **Guía** (`/panel/usuarios/guia` → `POST /api/scheduling/guias/alta`, multipart,
  `crearGuia` en `scheduling/application/alta-guia.ts`): cuenta + rol `guia`
  GLOBAL + ficha `scheduling_guia` + foto, en UNA transacción (una sala de Zoom
  ajena deshace todo). Dos modos: **completo** (foto y documento obligatorios,
  como MOSAICO) o **con enlace** (basta nombre, apellido y correo; se emite el
  enlace de `/nuevo-guia` y él completa el resto). La foto se sube ANTES con el id
  de la cuenta reservado (`crearCuentaTx` acepta `id`) y se suelta si la
  transacción falla. La cuenta la arma `crearCuentaStaffTx` (identity), el mismo
  núcleo del administrativo, que `scheduling` compone dentro de su transacción.
- **Consultar** (`/panel/usuarios/consultar`): filtros por tipo (derivado en SQL:
  persona → estudiante; rol guía → guía; otro rol → administrativo) y estado,
  buscador por usuario/nombre/correo/documento, hasta 500 filas
  (`MAX_USUARIOS_LISTA`) y **exportar CSV** (`;` + BOM para el Excel en español;
  **sin claves**, a propósito: un archivo con todas las claves es una fuga lista
  para mandar). Por cuenta: cambiar clave al entrar, restablecer, ver clave,
  asignar y **quitar rol**, editar (el administrativo en línea; alumno y guía
  enlazan a su ficha en Kids y Guías), **inactivar/reactivar** y **eliminar**.
- **Correo real único**: índice `identity_user_email_real_unico` sobre
  `LOWER(email)` de los no sintéticos; `exigirCorreoLibre` contesta antes con el
  usuario que ya lo tiene. Los hermanos siguen compartiendo el correo del
  apoderado, que vive en `people_person`, no en la cuenta.
- **Inactivar/reactivar** (`PATCH …/users/[id]` con `estado`, `cambiarEstadoCuenta`):
  solo staff y guías. La del ALUMNO sigue a su contrato —si el panel la
  reactivara, un niño con contrato vencido volvería a entrar—. Nadie se inactiva
  a sí mismo ni a `sistema-lgs`.
- **Eliminar** (`DELETE …/users/[id]`, `eliminarCuenta`): SOLO una cuenta sin
  historia. Borrar arrastraría en cascada la estadística mensual del guía y
  dejaría sesiones y eventos sin autor, así que `SQL_MOTIVOS_NO_BORRAR` lista lo
  que lo impide (ya entró, es alumno, tiene salones, dictó o cerró sesiones,
  tiene estadística, creó eventos/refuerzos/enlaces) y la lista usa ese MISMO
  fragmento para pintar el botón. Con historia: 409 y se inactiva. Suelta la foto
  del guía, que no cuelga de la cuenta por clave foránea.
- **Quitar rol** (`DELETE /api/access/user-roles`, `quitarRol`): hace falta lo
  mismo que para otorgarlo y para administrar esa cuenta. Nunca el propio, nunca
  el de alumno (lo pone el contrato) y nunca el último superadmin ACTIVO.
- **Editar la ficha del guía ya no borra su foto**: `guardarFichaGuia` escribía
  `foto_file_id = NULL` cuando no se la mandaban, y el PUT de `/panel/guias` no la
  manda. Ahora "no vino" = no se toca.
- **La foto del guía SÍ se ve (2026-09-27)**: se pedía en el alta y no se mostraba
  en ninguna pantalla, porque no había ruta que la sirviera.
  `GET /api/scheduling/guias/[guiaUserId]/foto` (`fotoDeGuia`) va por el id del
  **GUÍA, no por el del archivo**: una ruta que sirviera cualquier id de `files`
  entregaría también fotos de NIÑOS —es la trampa ya pagada con
  `/api/catalog/imagen-curso/[id]`— y además comprueba que el archivo sea una
  imagen. La ven el propio guía y quien administra fichas (`usuarios.gestionar`);
  no es arte curricular, es la cara de una persona. Caché de **una hora, NO
  inmutable**: al reemplazar la foto el guía conserva su id, así que la URL no
  cambia. Se pinta en la lista de Guías, en el encabezado de su ficha y en la
  barra del panel; sin foto, la inicial de siempre.
- **El panel dice quién entró, por su NOMBRE**: mostraba el usuario generado
  (`vespinosa7913`) porque el nombre no está en la cuenta — vive en la ficha de
  cada tipo de usuario. `GET /api/auth/me` devuelve `nombre` y `tieneFoto`
  (`quienEntro`, con el mismo COALESCE de las tres fichas que ya usaba
  `listarUsuarios`), y debajo del nombre va el usuario: es el que se dicta por
  teléfono para entrar.
- Pruebas: `identity/tests/gestion-usuarios-integration.test.ts`,
  `scheduling/tests/alta-guia-integration.test.ts` y la renovación en contratos.
  **Trampa para quien pruebe el enlace**: `scheduling_guia_invitacion.creado_por`
  es clave foránea, así que emitirlo exige un actor REAL (el UUID de ceros de las
  pruebas no sirve), y una cuenta que emitió enlaces no se puede borrar sin
  quitarlos antes.

## Panel del alumno (2026-07-23)

- **Interfaz propia del niño** en `/mi-panel` (layout separado del /panel
  administrativo, decisión de diseño). `GET /api/student/dashboard` deriva
  TODO del usuario logueado (findPersonByUserId) — un niño solo ve SUS
  datos; compone people+enrollment+attendance+progression en la capa app.
  Muestra: próxima clase (con botón "Entrar a clase" si hay meeting_url),
  salón/guía/campaña, resumen de asistencia (asistidas/ausentes/
  justificadas/total), progreso por nivel con medallas y diploma, y agenda
  de próximas sesiones. Requiere permiso `panel.alumno`. El login enruta a
  /mi-panel si el usuario es alumno (y no staff), al /panel en otro caso.
- **Diseño (2026-08-25, estilo MOSAICO)**: /mi-panel a 2 columnas — izquierda:
  banner del curso + info + sesión próxima (link Zoom); derecha: Sesiones (tiles)
  - progreso + nivel anterior/actual/próximo + "¿Cómo voy?". **Imagen de portada
    por (curso, nivel)** (`/panel/mantenimiento-cursos/imagenes`): reutiliza el
    módulo `files` (entidad `catalog_imagen_curso`, entidadId `CURSO:NIVEL`, la
    última subida es la vigente); subir=`catalogo.gestionar`, servir=cualquier
    autenticado (arte curricular, no dato de menores). El dashboard resuelve
    `imagenCursoUrl` según el nivel actual; si falta, banner de color por nivel.
- **Nav superior + modales (2026-08-26, estilo MOSAICO)**: bajo el encabezado hay
  una barra (`NAV_ITEMS`) con botón verde **Inscripción Clubes** (abre la
  inscripción a los clubes de la semana desde 2026-10-29, ver "Agendar desde la
  ficha") y accesos
  Actividades/Recursos/Material/**Historial**/**Avance**/**¿Cómo voy?**/Instructivos/
  Perfil. **¿Cómo voy?**, **Historial**, **Avance** y **Material** abren MODAL (no viven
  en el cuerpo); el resto es acceso futuro. "¿Cómo voy?" = progreso del nivel + acordeón
  de niveles→Stages. El banner del curso ya no lleva texto (va en un encabezado
  aparte, 16:9) y hace lightbox al clic. **Mis próximas clases** vive en la columna
  derecha y muestra la **ventana de 14 días** (`agendaProximas(classroom, dias=14)`,
  incluye clubes). **La clase EN CURSO sigue en la agenda hasta que TERMINA**
  (2026-10-27, `starts_at + duracion_min > now()`): antes salía al empezar y el niño
  perdía el enlace de Zoom en plena clase —"Sesión próxima" saltaba a la siguiente—;
  prueba `attendance/tests/agenda-alumno-integration.test.ts`. **Pie** con soporte por WhatsApp (Soporte Usuario/Académico/
  Finanzas; números en la constante `SOPORTE`, hoy placeholder). El rótulo de arriba a
  la derecha dice **nivel · unidad · lección** (2026-09-23): las dos últimas van a la
  par —el nivel tiene 4 lecciones y el mapa 4 unidades, y la isla ya marca como vistas
  tantas unidades como lecciones lleva—, así que se derivan del MISMO número.
- **Arte curricular por TIPO (2026-08-26)**: `imagen-curso.ts` se generalizó a
  `subirArte`/`arteId` con tipos **banner** (`catalog_imagen_curso` por CURSO:NIVEL,
  admite `NIVEL_TODOS`), **premio** (`catalog_premio_nivel` por CURSO:NIVEL),
  **mapa** (`catalog_mapa_curso` por curso) y **vobo** (`catalog_vobo`, GLOBAL).
  Todo se sirve por `/api/catalog/imagen-curso/[id]`, que desde 2026-09-19 **solo sirve
  imágenes** (`descargarImagenCurso` mira el MIME con `metaArchivo` antes de leer): servía
  CUALQUIER id de `files` en línea, y con el HTML del libro interactivo guardado eso era
  ejecutarlo fuera de su caja, con la sesión de quien abriera el enlace. **`subirArte` acota a JPG/PNG/WebP**
  (2026-09-11): antes no restringía nada y `files` ya acepta audio, así que un mp3 guardado
  como banner no fallaba al subirse sino al pintarse. UI `/panel/mantenimiento-cursos/imagenes`
  gana selector de Tipo (previo cuadrado con tablero para PNG transparentes).
  **Descargar (2026-10-15)**: "⬇ Descargar" baja la imagen que se está viendo y
  "⬇ Descargar todas (ZIP)" baja TODO el arte vigente (`GET
/api/catalog/imagen-curso/asignadas` → `arteAsignado`, `catalogo.ver`; recorre las
  mismas claves que se suben, sin el aviso de login) en carpetas por tipo y curso.
  El ZIP se arma en el navegador SIN compresión (`src/ui/zip.ts`: las imágenes ya
  vienen comprimidas, y así no hay dependencia nueva). En
  "¿Cómo voy?" el premio de cada nivel se muestra como imagen (respaldo emoji),
  sombreado→a color al completar.
- **Pantalla "Avance" + hotspots (2026-08-26, Fase B)**: migración
  `20260826000000_catalog_hotspots` (`catalog_arte_hotspot`, una fila por
  scope/curso/nivel, `data` JSONB con coordenadas % de unidades/premio/centro;
  scope **ISLA**=sobre el banner del nivel, **MAPA**=posición de esa isla sobre el
  mapa del curso). CRUD `GET|PUT /api/catalog/hotspots` (ver/gestionar catálogo);
  `getHotspotsCurso` alimenta el dashboard. **Editor** `/panel/mantenimiento-cursos/mapa`:
  clic sobre la imagen para marcar cada unidad 1–4 y el premio (ISLA) o el centro
  (MAPA). El **modal Avance** (ítem del nav) muestra el mapa del curso con VoBos en
  unidades vistas y VoBo grande en el centro de islas completas; clic a una isla la
  abre grande (bloqueada=sombreada, actual=VoBos en lo visto, completa=VoBo sobre el
  premio). El VoBo usa la imagen `vobo` (respaldo: check verde). Movimiento = CSS
  sobre los marcadores (no se anima el raster).
  **Niveles superiores bloqueados (2026-11-12)**: en el modal Avance, el botón de un nivel POSTERIOR al actual ya NO abre su isla (el estado EN_CURSO se guarda para TODO nivel sin completar, así que no sirve para decidirlo: el corte es posicional, como `alcanceDelAlumno`; corregido el mismo día porque un niño de Elite veía Legendary): sale `NivelBloqueado.tsx` con un personaje (Simba en Junior, Emma en Youngster) que dice —burbuja y voz— «Aún no puedes acceder a este mapa, pero ya pronto podrás. Solo esfuérzate un poco más.». La voz es la del personaje con **ElevenLabs** (Simba = Paula Paw, Emma = Yuria, las de `VOZ_PERSONAJE`): `GET /api/student/aviso-voz?quien=simba|emma` (`panel.alumno`, `catalog/application/aviso-voz.ts`) genera el MP3 la PRIMERA vez, lo guarda en `files` (entidad `aviso_voz`, clave `NIVEL_BLOQUEADO:<PERSONAJE>:<VERSION>`) y de ahí en adelante sirve el archivo, sin volver a pagar. Si ElevenLabs no responde (sin clave, sin créditos, voz que el plan no permite) devuelve 404 y el panel habla con la voz en español del dispositivo. El texto está en dos lugares (`NivelBloqueado.tsx` y `TEXTO_NIVEL_BLOQUEADO`): al cambiarlo, subir `VERSION`. El nivel actual y los anteriores se abren igual. Prueba: `aviso-voz-integration.test.ts`.
  **VoBo (2026-08-29)**: el sello dejó de ser un cuadrado (250×250) y pasó a ser el
  personaje con el visto verde, VERTICAL (2:3). Como se pinta con `objectFit: contain`
  en caja cuadrada, los tamaños de `voboEl(...)` en /mi-panel se subieron ~1,35×
  (2.2/4.2rem en el mapa, 2.8/3.8rem en la isla) para conservar la misma presencia.
  El PNG original traía el tablero de transparencia INCRUSTADO (colorType 2, sin
  alfa): se recortó por relleno desde el borde (candidato = min canal ≥ 232 y
  max−min ≤ 16, que puentea los dos grises del tablero sin comerse la ropa).
- **Mis talleres (2026-09-09)**: caja bajo "Sesión próxima" con los TALLERES del
  salón en la ventana de 14 días. El taller se crea como **evento ACADÉMICO** y dura
  **una o dos horas** (`DURACIONES_TALLER`, validado en `crearEvento`); sesiones y
  clubes conservan el rango abierto porque los fija el horario del salón. El modal
  cambia el campo de duración a un desplegable cuando el tipo es Taller.
  `agendaProximas` gana `observaciones`, `nivel` y `esEvento`; el dashboard expone
  `talleres`. Las dos columnas pasan a 5/4 por CSS (`.lgs-dos-col`, apiladas bajo
  62rem) y la última caja de la derecha lleva `flex: 1` para que ambos extremos
  inferiores coincidan. **Pendiente**: el alumno NO se inscribe — ve los talleres de
  su salón. La inscripción por el propio alumno chocaría con el modelo de cohortes
  ("el niño no agenda"); si el negocio la quiere, es decisión aparte.
- **Lámina y juegos por UNIDAD (2026-09-10)**: al tocar "Unidad N" sobre la isla se
  abre un modal con la **lámina** de esa unidad y sus **enlaces de juegos**. Antes los
  marcadores de unidad eran decorativos (`marca` pone `pointerEvents:none`); ahora el
  contenido es un botón que lo repone, y se pintan las 4 unidades —las vistas con
  VoBo, las que faltan con un aro punteado— porque la lámina se consulta aunque no se
  haya llegado.
  - **Arte tipo `unidad`** (`catalog_imagen_unidad`, clave `CURSO:NIVEL:N`) con su
    selector en `/panel/mantenimiento-cursos/imagenes`.
  - **Los juegos SON las actividades de la lección** (2026-09-11): se cargan UNA vez
    en Gestión de Contenido o por CSV (`catalog_curso.actividades`) y de ahí se leen.
    La tabla `catalog_unidad_juego`, que los guardaba por segunda vez, se eliminó
    (migración `20260911000000`): el mismo enlace en dos lugares era pedir que se
    desincronizaran. El editor `/panel/mantenimiento-cursos/juegos`
    (`catalogo.gestionar`, `GET|PUT /api/catalog/unidad-juegos`) ya no crea ni edita
    nada — solo decide DÓNDE va cada actividad sobre la lámina.
  - **De la unidad de texto a la PARADA**: `catalog_curso.unidad` es texto libre y
    trae "Unidad 0", "Repaso 3" y erratas como "Evalucion 6". `unidadMapa`
    (`catalog/domain/unidad-mapa.ts`, con pruebas) es LA regla. **Desde 2026-09-11 la
    isla tiene CINCO paradas**: el **Welcome (parada 0)** y las unidades 1–4 — así está
    dibujado el mapa nuevo ("Welcome", "1 All about me", …) y así premia el libro, que
    entrega DOS insignias en el cuadernillo `UNIT 0-1`. Antes la "Unidad 0" se
    descartaba por considerarse solo un cartel. Repasos y evaluaciones siguen sin
    parada; lo que no mapea no se pierde —sigue en su lección—, solo que no se abre
    desde el mapa. Constantes: `PARADA_WELCOME = 0`, `UNIDADES_MAPA = 4` (la unidad
    NUMERADA más alta), `PARADAS_MAPA = 5` y `PARADAS = [0..4]`; `paradaValida` y
    `etiquetaParada` (la 0 se muestra "Welcome", nunca "Unidad 0").
    **La cantidad es del NIVEL (2026-11-10)**: YOUNGSTER·ELITE trae Welcome + **CINCO**
    unidades (así lo entregó diseño: libro, cuaderno y PDF de la Unidad 0 a la 5). El
    4 de `UNIDADES_MAPA` es el valor por defecto; las excepciones van en
    `UNIDADES_ESPECIALES` (`unidad-mapa.ts`) y se leen con `unidadesDelNivel` /
    `paradasDelNivel`. `paradaValida`, `unidadMapa` y `caminoAbierto` aceptan curso y
    nivel (sin ellos, hasta `UNIDADES_MAXIMAS`); `todasLasUnidades` los EXIGE (el nivel
    completo de Elite pide la 5). Lo usan arte (lámina e insignia), juegos, material
    (casillas y PDF completo), misiones (el GET de la sesión manda las paradas de cada
    nivel; una parada que el niño no tiene vuelve `noAplica`) y el editor del mapa
    (`nUnidades` en el GET de hotspots). Las pantallas NO copian la lista: la reciben
    del servidor (`paradas`). Sumar un nivel con otra cantidad es una línea en
    `UNIDADES_ESPECIALES`. La progresión sigue contando 4 prácticas por nivel (regla 4):
    en la isla de Elite las VoBo de unidad van por prácticas y el nivel completo las
    marca todas.
  - **Libro interactivo: RETIRADO (2026-09-17)**. El visor del cuadernillo salió
    del panel del niño por decisión del negocio —el resultado no convenció— y el
    material se rehará DESDE CERO. Se fue el CÓDIGO: `application/libro.ts` y
    `libro-audio.ts`, `/api/student/libro`, `/api/catalog/libro-audio/[id]`, los
    scripts `libro:importar|paginas|audios`, la prueba de integración y las
    transcripciones de `content/libros/`. Lo reemplazó el **Material del alumno**
    (2026-09-19, ver abajo), que NO usa nada de aquello.
  - **Lo que NO se tocó**: el arte (mapas, láminas de unidad, premios, insignias,
    personajes, banners) sigue intacto en `files` y en sus tablas. Y las tablas del
    libro —`catalog_libro`, `catalog_libro_pagina`, `catalog_libro_audio`,
    `catalog_insignia`— siguen creadas CON SUS DATOS (55 páginas y 34 pistas de
    Junior·Rookie) pero sin una línea de código que las lea: están DORMIDAS a
    propósito. Borrarlas exige una migración destructiva y dejaría huérfanos en
    `files` los archivos que se pidió conservar. El material nuevo no las usa, así que
    la decisión de tirarlas sigue abierta. Las migraciones ya aplicadas (`20260911100000`, `…120000`, `…140000`,
    `20260915000000`, `20260915100000`) NO se revierten: el historial no se reescribe.
  - `files` sigue aceptando **mp3/m4a** aunque hoy nadie los sirva: el cuadernillo
    nuevo volverá a necesitar narración y el MIME vive en un módulo compartido.
  - Cómo estaba hecho —pliegos vs. `numero_impreso`, escenas por capas, audio por
    pliego, ids únicos por página— está en el commit `a400d97`. Si el diseño nuevo
    repite alguna de esas decisiones, ahí están los porqués y las trampas ya pagadas.
  - **Poses de celebración** (2026-09-16): `rocky-celebrando`, `simba-celebrando` y
    `emma-confeti` (distinta de `emma-celebrando`, que es el puño en alto). El origen está
    en `imagenes/Personajes/` y trae **transparencia real**; las 27 `ChatGPT Image…` de esa
    misma carpeta son OPACAS (tablero quemado), pero sus poses ya están limpias en
    `public/personajes/`. Se derivan recortando el borde y a 440 px de ancho, como las
    otras 19, para que `Personaje` las escale por altura igual. `Dodo_celebrando.png` es el
    pájaro de OTRO diseño que ya estaba registrado sin usar como `coco-celebrando`.
  - **Trampa del modo desarrollo**: la primera vez que se pide
    `/api/catalog/imagen-curso/[id]`, Next compila la ruta y la imagen tarda segundos. Una
    captura de pantalla inmediata muestra la portada sin mapa aunque el dato esté bien.
  - **Insignia por parada** (arte tipo `insignia`, `catalog_insignia_parada`, clave
    `CURSO:NIVEL:PARADA`): la que se gana al cerrar cada parada ("Let's chat about me",
    "Let's explore"…). Es DISTINTA del `premio`, que es uno por NIVEL y corona el LEVEL
    UP. Se enciende con lo mismo que ya enciende el VoBo — NO tiene estado propio.
  - **El Welcome del hotspot va en `data.welcome`, NO al inicio de `unidades[]`**: ese
    arreglo es posicional (`unidades[0]` = Unidad 1) y los hotspots de Junior ya están
    marcados; meterlo dentro correría todos los marcadores una posición en silencio.
    Solo aplica al scope ISLA (en el MAPA cada isla es un punto único).
  - **El enlace ES el cartel dibujado (2026-09-11)**: no se marca un punto sino una
    ZONA — `x`/`y` del centro más `w`/`h` del recuadro, todo en % de la imagen y
    guardado DENTRO de la actividad. El cartel ya está pintado en la lámina, así que
    ponerle encima un botón 🎮 tapaba el dibujo: ahora la zona va **transparente** y
    solo se enciende al pasarle por encima o enfocarla con el teclado (`.lgs-cartel`,
    un halo que late para decir "esto se toca", apagado con `prefers-reduced-motion`).
    En el editor se ARRASTRA sobre el cartel; un clic simple (< 1,5 % en cualquier eje)
    usa el tamaño estándar. Ese estándar (`ANCHO_ZONA`/`ALTO_ZONA`) viaja RESUELTO en
    la respuesta del GET y lo aplica el servidor al guardar, para que el cliente no
    copie la cifra.
  - El PUT recibe `posiciones` y reescribe `actividades` conservando nombre y enlace
    TAL CUAL, para que este editor no pueda estropear lo que se carga en Gestión de
    Contenido. Las dos coordenadas van juntas o ninguna, y un tamaño sin posición se
    RECHAZA: la ruta lo pasa todo tal cual para que la regla del dominio pueda
    contestar 400 — sanearlo en el borde perdía la zona en silencio. Quitar la zona
    borra las cuatro cifras, no solo el punto. En la lista de abajo del panel del niño
    quedan SOLO los juegos sin zona.
  - **El GET devuelve también `sinCasilla`**: las lecciones del nivel que TIENEN
    actividades pero cuya unidad no es casilla del mapa. Sin eso, cargar cinco juegos
    en una lección de "Unidad 0" y no verlos parecía un fallo — el editor solo podía
    decir "esta unidad no tiene juegos", que es cierto y no ayuda. Ahora los nombra y
    dice dónde cambiarlos.
  - Reimportar por CSV esa lección ya NO se lleva las posiciones (2026-09-30): la
    carga conserva la zona de cada juego que sigue con el mismo enlace, y el previo
    AVISA cuántas se pierden por juegos que desaparecen del archivo.
  - El dashboard expone `unidades` y `juegosUnidad` por nivel.
- **Material del alumno (2026-09-19)**: el botón **Material** de `/mi-panel` abre un
  modal con, por cada nivel ALCANZADO (el actual primero, más los completados), TRES
  materiales: el **libro interactivo** (uno por nivel), el **libro para descargar** (un
  PDF **por UNIDAD** desde 2026-09-23) y el **libro de actividades** (PDF por unidad Y,
  además, uno del NIVEL COMPLETO). Diseño los entrega hechos: un HTML autocontenido
  (imágenes en base64, un solo `<script>`) y los PDF. Desde 2026-09-21
  los VIDEOS no van dentro del HTML: se suben aparte (ver "Videos del libro" abajo).
  La plataforma NO transforma el libro: lo guarda y lo sirve con el puente inyectado.
  - **Carga**: `/panel/mantenimiento-cursos/material` (tarjeta "Material del alumno"),
    tabla curso × nivel × tipo con Subir/Reemplazar/Ver/Quitar; los dos PDF llevan una
    casilla por unidad. `application/material.ts` los guarda en `files` con entidad
    `catalog_material_interactivo|imprimible|actividades` y clave
    `CURSO:NIVEL` para el libro y **`CURSO:NIVEL:PARADA`** para cada PDF (solo niveles
    reales, sin "TODOS"). **Quién lleva unidad lo decide `exigirParada`**: el
    interactivo NUNCA (por unidad aparecería cinco veces) y **los dos PDF las DOS
    cosas** — por unidad y, sin unidad, el del NIVEL COMPLETO, que se le habilita al
    niño con las cuatro unidades abiertas. El de actividades lo admite desde
    2026-09-23 y el de descargar desde **2026-09-24**: antes este último exigía
    unidad, y los de nivel entero cargados de antes se mostraban en ámbar como
    "ya no se entrega"; ahora esa casilla es normal y sí se sirve.
    **Reemplazar suelta el anterior**
    DESPUÉS de subir el nuevo: un fallo a medias deja el viejo, no el nivel vacío. El
    tipo lo decide el CONTENIDO (`esHtml`/`esPdf` en `domain/libro-interactivo.ts`), no
    la extensión ni el MIME del navegador — en Windows un .html puede llegar sin tipo.
  - **Revisar antes de reemplazar (2026-12-03)**: subir sobre una casilla que YA tiene
    archivo no la reemplaza: queda como **BORRADOR** (entidad `<entidad>_borrador` en
    `files`, uno por casilla; `subirMaterial({ borrador })`, `revisar=1` en el POST). Los
    niños siguen viendo el vigente; el equipo lo abre con "Ver nuevo" (la misma caja,
    videos y voces) y lo **Publica** (`publicarBorrador`: el MISMO archivo cambia de
    etiqueta con `reasignarArchivo` y el anterior se suelta) o lo **Descarta**
    (`POST /api/catalog/material/borrador`, mismos permisos que subir). La ruta del niño
    rechaza un borrador (`ArchivoMaterial.borrador`). "Voces del libro" lee el libro EN
    REVISIÓN si hay uno, para generar y escuchar sus frases antes de publicarlo. Una
    casilla vacía se sigue publicando directo. Auditoría
    `catalog.material.publicado|borrador_descartado`. Prueba en `material-integration.test.ts`.
  - **Política de subida por llamada** (`PoliticaArchivo` en `files`): el material admite
    HTML y hasta **80 MB** (`TAMANO_MAXIMO_MATERIAL`) SIN ampliar la lista global —
    contratos, fotos y arte siguen en PDF/imagen/audio y 10 MB—. No hay proxy, así que el
    tope de 10 MB de `proxyClientMaxBodySize` no aplica a las subidas.
  - **La caja** (lo esencial): el HTML trae su propio JavaScript y servido desde el
    origen de la plataforma podría leer la sesión del niño. Se sirve con `cspLibro(base)`:
    `sandbox` SIN `allow-same-origin` (origen opaco "null"), `connect-src 'none'`,
    imágenes solo `data:`/`blob:`, `frame-ancestors 'self'`, y `media-src`/`base-uri`
    abiertos SOLO a `<origen>/api/material/<id>/` (los videos de ESE libro; el `origen`
    es el de la petición). El iframe lleva el mismo `sandbox` (`SANDBOX_LIBRO`, que
    viaja en la respuesta para que el panel no lo copie).
    Cada permiso responde a algo que el libro usa: `allow-forms` porque el examen es un
    `<form>` (sin él ni se dispara `submit`), `allow-modals` por `alert`/`confirm`,
    `allow-downloads` por "Exportar resultados". `next.config.ts` abre `SAMEORIGIN` SOLO
    para `/api/(catalog|student)/material/:id` — gana la última regla que coincide.
  - **El puente de almacenamiento**: en origen opaco el libro pierde su `localStorage`,
    que es donde guarda el progreso. `inyectarPuente` mete como PRIMER script del
    `<head>` un sustituto en memoria que manda cada cambio al panel por `postMessage`;
    el panel lo guarda en SU `localStorage` con clave `lgs-material:<personaId>:<nivel>`
    (dos hermanos en la misma tableta no se pisan) y al abrirlo se lo devuelve por el
    `name` de la pestaña — `window.name` es lo único que un documento aislado lee de
    forma síncrona antes de que corra su script. Formato `lgs-material:{v:2, datos,
videos}` (`videos` = base con token de sus videos; el formato viejo, solo `datos`, se
    sigue entendiendo). El panel acepta solo mensajes de una ventana que él abrió
    (compara la VENTANA: el origen es "null") y solo pares texto→texto. El progreso vive
    en el dispositivo, igual que en el HTML original; llevarlo al servidor es otra decisión.
  - **En SU PROPIA PESTAÑA (2026-09-22)**: "Libro interactivo" hace `window.open`; antes
    se abría dentro del panel, en un iframe a pantalla completa. Un solo módulo,
    `src/ui/libro-pestana.ts` (`abrirLibroEnPestana`), lo usan el niño y el "Ver" del
    equipo, para que el equipo vea EXACTAMENTE lo que ve el niño; el progreso del equipo
    va aparte (`lgs-material:equipo:<id>`). Lo que cambia con la pestaña:
    - el puente ya no tiene `parent`: le habla a **`window.opener`**, así que el panel
      tiene que seguir abierto para que se guarde. Si se cerró, el libro no se cae y su
      progreso sigue en su `window.name`, que sobrevive a recargar ESA pestaña;
    - el `name` lleva el progreso, que es texto libre (el diario del niño): **los
      espacios van escapados** como ` `, porque el nombre de una ventana no debe
      llevar espacios;
    - reabrir el mismo libro REUTILIZA su pestaña (mismo `name`), no acumula copias;
    - el `window.open` tiene que ocurrir EN EL CLIC. Por eso la lista del equipo
      (`GET /api/catalog/material`) ya trae la caja y la base de videos de cada libro:
      pedirlas antes de abrir convertía la pestaña en ventana emergente y el navegador
      la bloqueaba. Por lo mismo se retiraron `/api/catalog/material/[id]/visor` y la
      página `…/material/ver/[id]`, que existían solo para el visor en iframe.
  - **Verificado en Chrome real** (CDP, con el libro real, en pestaña): `self.origin`
    `null`, `document.cookie` → SecurityError, `fetch` a la API bloqueado por la CSP,
    `<base>` de videos puesta, y el progreso del libro aparece en el `localStorage` del
    panel. **Dos trampas para quien lo pruebe**: `location.origin` devuelve la URL
    (`http://localhost:3000`) aunque el documento esté en origen opaco — el que vale es
    `self.origin`; y con el visor en iframe, Chrome lo corría en OTRO proceso, fuera de
    `Page.getFrameTree` (hacía falta `Target.setAutoAttach`), mientras que la pestaña sí
    aparece como un target normal.
  - **VISTA PREVIA del equipo y del advisor (2026-11-24)**: el "Ver" del libro interactivo
    (Material del alumno) y el botón "📚 Libros" del panel de la sesión abren el libro con TODAS
    las unidades abiertas, sin las reglas del alumno, y se puede rendir la evaluación y el juego
    (todo LOCAL: el progreso va a `lgs-material:equipo:<id>` y NO se sincroniza al servidor).
    La lista de unidades la arma el servidor POR LIBRO (`autorizacionPreviaDelLibro(curso, nivel)`
    → `interactivo.autorizacion` en `GET /api/catalog/material`): **cada libro descarta la lista
    ENTERA si trae una unidad que no tiene** (los de cuatro unidades validan `<= 4`; Rookie,
    `< D.units.length`; Youngster·Elite, `<= 5`) y entonces vuelve a su regla secuencial de
    alumno ("Completa el cierre anterior"). Desde 2026-11-10 se mandaba una lista única 0..5
    (por la Unidad 5 de Elite): todos los libros menos Youngster·Elite quedaban bloqueados
    desde la Unidad 2 para el equipo y para el advisor (el PDF no tiene ese candado). La
    prueba `libro-interactivo.test.ts` exige que ninguna lista pase de las unidades del nivel.
    **Sumar un nivel con más unidades = una línea en `UNIDADES_ESPECIALES`**, y el libro nuevo
    debe aceptar esa cantidad en su validación. El libro de YOUNGSTER Rookie que diseño entregó NO trae la
    clave `lgs-autorizaciones` (su regla fija era `u<=1||complete(u-1)`, así que quedaba bloqueado desde la
    Unidad 2 en la vista previa y no obedecía al guía). Se generó `Libros/Youngster/Rockie/Interactivo/
LGS_YOUNGSTER_Rookie_Interactivo_Autorizacion.html` (2026-11-23): MISMO código que los otros libros (`auth()`
    con tope 0..4 + `allowed()` + aviso al cambiar la clave); hay que SUBIRLO en Material del alumno (Reemplazar).
    Verificado: sintaxis del script y `allowed()` con y sin clave, lista inválida y lista vacía.
  - **Quién ve qué**: el niño por `/api/student/material` (lista) y
    `/api/student/material/[id]` (sirve), que exigen que el archivo SEA material
    (`archivoDeMaterial`) y que sea de SU curso y de un nivel ALCANZADO (`alcance.ts`, la
    misma regla de nivel que el dashboard); si no, 404. **Los PDF suman una tercera
    condición**: que su guía haya abierto esa unidad O una POSTERIOR (`caminoAbierto`:
    quien va en la 3 conserva la 1 y la 2; el Welcome va siempre, como en el libro) y,
    para los dos del nivel completo, haber llegado a la CUARTA (`todasLasUnidades`). La lista manda SIEMPRE las cinco casillas de cada PDF —abierta
    con enlace, cerrada con candado y sin enlace, y "todavía sin cargar"— para que el
    niño vea el camino entero; la ruta que los sirve lo vuelve a comprobar, así que
    revocar una unidad vuelve a cerrar lo que ya se listó. El equipo, por
    `/api/catalog/material/[id]` con `catalogo.ver`. Caché inmutable: los bytes de un id
    no cambian, así que los 30 MB se bajan una vez por dispositivo.
  - Las pruebas de integración usan `setPrefijoMaterialParaPruebas`: la clave
    `JUNIOR:ROOKIE` es la del libro REAL en la base de desarrollo y "reemplazarlo" en una
    prueba lo borraría.
  - **Contenido a revisar con diseño**: el libro de Rookie trae dentro un desplegable
    "Respuestas y pistas para el docente" que el niño también puede abrir.
- **La misión la abre el GUÍA (2026-09-23)**: migración `20260923000000_mision_autorizada`.
  El libro abría sus unidades solo con SUS reglas (la 1 siempre; la siguiente al
  completar la anterior). Ahora manda la clase: el guía abre en el modal de la sesión
  la unidad que están trabajando —evaluación, juego y souvenir— y el libro la abre.
  - **Contrato con diseño** (`CLAVE_AUTORIZACIONES_LIBRO` en `domain/libro-interactivo.ts`):
    el libro lee de su almacenamiento `lgs-autorizaciones` = `{"v":1,"unidades":[0,1]}`
    (mismos números del mapa: 0 = Welcome). Si la clave NO está, se comporta como antes
    —así el archivo sigue sirviendo suelto, fuera de la plataforma—; si está, el Puerto
    queda abierto y las demás solo si figuran en la lista. Lista vacía = todo cerrado
    salvo el Puerto, que es el estado de partida de cualquier niño.
  - **El permiso viaja por el puente**, en el mismo paquete que el progreso y los
    videos: el servidor manda el valor YA armado (`autorizacionParaLibro`) y el panel
    lo mete tal cual, pisando lo que hubiera guardado de la vez anterior.
  - **`catalog_mision_autorizada`**: una fila por (niño, curso, nivel, parada), con quién
    la abrió y desde qué sesión. Es un PERMISO, no progresión (regla 4): no lo deriva
    nadie y no mueve medallas. Abrir dos veces no duplica; se puede cerrar lo abierto
    por error (`revocarMision`).
  - **Lo abierto es un RECORRIDO, no casillas sueltas** (2026-09-24): `caminoAbierto`
    (dominio) devuelve el Welcome más TODAS las unidades hasta la más alta autorizada,
    y `misionesAutorizadas` ya entrega eso — la tabla guarda lo que el guía abrió
    explícitamente, pero quien pregunte "¿puede ver esto?" recibe el recorrido. El
    curso no vuelve atrás: el niño que va en la Unidad 3 conserva el libro y el
    cuaderno de la 1 y la 2 sin que haya que abrírselos de a uno. Revocar la 3 lo
    devuelve al punto de partida (se cierran también 1 y 2), porque el tope baja.
  - **EL NIVEL IMPORTA, y por eso se elige**: el libro es uno por nivel. La primera
    versión abría la unidad en el nivel que el niño tenía EN CURSO, y la prueba lo
    destapó: un alumno con Champion en curso abre el libro de Rookie (su nivel
    alcanzado) y la autorización caía en un libro que no estaba mirando. El guía elige
    el nivel de la CLASE (se sugiere el más repetido del grupo, `?conNiveles=1`) y la
    pantalla avisa "⚠ va en …" de quien esté en otro.
  - Endpoints: `GET|POST|DELETE /api/scheduling/sessions/[id]/misiones`, con
    `asistencia.gestionar` + `verificarAccesoGuia` (el mismo alcance que pasar lista) y
    validando que los niños sean de ESA sesión. Auditoría:
    `catalog.misiones_autorizadas` y `catalog.mision_revocada`.
  - El panel del niño muestra por nivel "🔓 Abiertas: …" o "🔒 Tu guía abrirá las
    misiones en clase"; la vista previa del EQUIPO abre todas las unidades, porque es
    una revisión y no una clase.
  - Probado en Chrome con el libro real: sin permiso la Unidad 1 está cerrada, tras
    autorizarla queda abierta y la 2 sigue cerrada. **Trampa al probarlo**: la pestaña
    anterior del libro sigue viva con el permiso que tenía; hay que cerrarla antes de
    reabrir, o se lee un estado viejo.
- **Videos del libro (2026-09-21)**: los videos incrustados en base64 llevaban el libro
  de Rookie a 105 MB y el niño bajaba 11 minutos de canciones antes de ver la página 1.
  Sin ellos, el mismo libro (CON_PASSPORT) pesa **22,6 MB** y cada video se baja al darle
  play. Guía para diseño y para quien carga: `docs/operacion/libro-interactivo-videos.md`.
  - **Contrato con diseño**: el libro pide cada video por RUTA RELATIVA
    `videos/<página>-<n>.mp4`. La **página es la que VE el niño** ("Página 10 / 28"),
    NO el índice del código del libro (`openPage(9)`, clave `"9"` de `LESSON_VIDEOS`),
    que va uno por detrás. Se comprobó en el libro: con los dos números en juego, quien
    carga miraría "Página 10" y pondría el video en la 9. Diseño lo prueba en su equipo
    con una carpeta `videos/` junto al HTML: es cómo funciona cualquier sitio web.
  - **Carga**: `/panel/mantenimiento-cursos/videos` (tarjeta "Videos del libro"): curso,
    nivel, página, n° en la página y archivo (con previo local) → **Subir y comprimir** →
    queda "Por revisar" con el previo YA comprimido y el antes/después → **Confirmar y
    publicar**. Publicados: Ver / Reemplazar / Borrar. Tabla `catalog_material_video`
    (migración `20260921000000`), estados PROCESANDO → BORRADOR → PUBLICADO | ERROR, índice
    único parcial: UN publicado por (curso, nivel, página, n). La casilla es del LIBRO, no
    del HTML: reemplazar el HTML no toca los videos. Un BORRADOR nunca se sirve al niño.
  - **Confirmar reemplaza en una transacción** (borra la fila publicada vieja y publica la
    nueva; el niño nunca ve la casilla vacía) y el archivo viejo se suelta DESPUÉS.
  - **Compresión** (`infrastructure/comprimir-video.ts`, `ffmpeg-static`): 360p, H.264
    Main, CRF 28 con techo 400 kb/s, AAC 64 kb/s, `faststart`, sin metadatos. Validada a
    ojo contra el original: los 5 videos de 720p de Rookie pasaron de 63,2 a 22,1 MB.
    **Nunca agranda**: si el video ya viene ligero (H.264/AAC, ≤360p, ≤800 kb/s) se
    REEMPAQUETA sin recodificar —los 12 de CON_PASSPORT se procesan en 10 s en vez de 7
    min—, y si recodificar lo agrandara, se queda el original (recodificar los de
    CON_PASSPORT daba +50 a +90 %).
  - **Se comprime DESPUÉS de responder** (`after()` de Next): la subida responde 202 y la
    pantalla consulta el estado cada 2,5 s. **De a uno** (`procesarVideoLibro` encadena
    una cola): ffmpeg usa todos los núcleos y la plataforma debe seguir respondiendo a los
    niños en clase. Lo que lleva >20 min PROCESANDO (el servidor se reinició a mitad) se
    marca ERROR al listar; el plazo cuenta desde que EMPIEZA a comprimir, no desde la cola.
  - **Servir sin cookie, con token**: PROBADO en Chrome — las peticiones que salen del
    libro aislado llegan al servidor SIN la cookie de sesión (SameSite no aplica a un
    origen opaco). El panel entrega al libro, por `window.name`, la base
    `/api/material/<id>/t/<token>/`; el puente la pone como `<base>` y la ruta relativa
    `videos/7-1.mp4` sale sola hacia la ruta autorizada. Token = HMAC-SHA256 (con
    `AUTH_JWT_SECRET`) de libro + vencimiento (12 h); lo emiten SOLO
    `/api/student/material` (tras comprobar el alcance) y el visor del equipo. La ruta
    `/api/material/[id]/t/[token]/videos/[archivo]` NO usa sesión a propósito, sirve solo
    lo PUBLICADO y responde 404 a todo fallo. El HTML sigue siendo el mismo para todos y
    su caché inmutable vale: el token viaja en `window.name`, no en el HTML.
  - **Rangos** (`platform/http/rango.ts`): el video se sirve con 206 y `Content-Range`.
    Sin eso Safari/iPad NO reproduce (sondea con `bytes=0-1`). Hoy se lee el archivo
    entero y se recorta (videos de 1–5 MB); con Spaces conviene leer solo el tramo.
  - **`ffmpeg-static`**: en `allowBuilds` (descarga el binario de su plataforma al
    instalar: Windows en desarrollo, Linux en CI y servidor) y en
    `serverExternalPackages` de `next.config.ts` (calcula la ruta al binario con
    `__dirname`; empaquetado por Next apuntaría a una carpeta que no existe).
  - Pruebas: `video-libro.test.ts` (casilla y token), `rango.test.ts`, y
    `video-libro-integration.test.ts` con ffmpeg REAL y clips sintéticos (compresión,
    publicar, reemplazar soltando el archivo, nunca agrandar, error legible, interrumpido).
    Usa YOUNGSTER·ULTIMATE y páginas ≥ 900 para no tocar material vivo.
- **Voces del libro (2026-10-28, ElevenLabs)**: los libros de diseño leen en voz alta
  con `speechSynthesis` y SOLO con "Microsoft Zira" (política `zira-only-v1`), que
  existe únicamente en Windows: en iPad, Android o Mac no sonaban. Ahora cada frase se
  genera UNA vez con ElevenLabs con la voz de quien la dice y el libro la reproduce
  como MP3. Migración `20261028100000_voces_libro`; reglas en `catalog/domain/voz-libro.ts`.
  - **Voces** (`VOZ_PERSONAJE`): guía/Emma = `vGfq3y2g8QTWjuUhrNYc` (Yuria, la que
    pidió el negocio); Simba = Paula Paw `iukn3a1vSSNFmdi5NZS4`; Rooky = Teddy Twinkle
    `XjGYkUkzth8BPs29fmcV`; Dodo = Berty `VE5rsMNTeE1frCCSXNIC`. Yuria y Berty NO están
    disponibles en el plan Free. Cambiar una voz exige regenerar sus audios.
    `ELEVENLABS_API_KEY` (secreto) y `ELEVENLABS_MODELO` (por defecto
    `eleven_multilingual_v2`) en el entorno; sin clave no se genera nada.
  - **Qué se genera** (`frasesDelLibro`): se evalúa el objeto `D` del libro en un
    contexto VACÍO con tope de 2 s. JUNIOR (`D.units`+`D.pages`): la historia de cada
    unidad entera y frase por frase (la escena la dice de a una), el `lead` de cada
    página con la voz de su `who` (guide/simba/rooky/dodo), el "Say it!" y las tarjetas;
    YOUNGSTER (`D.lessons`): vocabulario, diálogo sin nombres, lectura y `D.listening`.
    Más los `speak('…')` escritos a mano. Lo que el libro arma en tiempo de ejecución
    (`speak(word)`) no se genera y lo dice la voz del dispositivo. Rookie: Junior 233
    frases/3.669 caracteres (+ intervenciones), Youngster 225/7.566.
  - **Tablas**: `catalog_libro_voz` (una fila por curso·nivel·clave: personaje, texto,
    origen LIBRO|INTERVENCION, estado PENDIENTE|GENERADO|ERROR, `file_id`, voz y modelo)
    y `catalog_libro_intervencion` (frases EXTRA de los personajes por página, sembradas
    para JUNIOR·ROOKIE: 25 de instrucciones y ánimo en inglés A1).
  - **La clave** de cada audio sale del TEXTO normalizado (FNV-1a ×2 → 16 hex,
    `FUNCION_CLAVE_ES5`): la MISMA función, en ES5, la ejecutan el servidor (vía `vm`) y
    el libro, así que no pueden separarse. Una frase repetida se genera una vez, con la
    voz de quien aparece primero (los personajes van antes).
  - **Dentro del libro** (`PUENTE_VOZ`, corre en el puente con `voces` del
    `window.name`): sustituye `speechSynthesis` y `SpeechSynthesisUtterance`; si la
    frase tiene audio suena `audios/<clave>.mp3` (la `<base>` con token de los videos lo
    autoriza: `GET /api/material/[id]/t/[token]/audios/[clave].mp3`, sin sesión, mismo
    token), si no, la voz en inglés del DISPOSITIVO. `getVoices()` presenta una voz
    llamada "Microsoft Zira" porque es lo único que los libros aceptan: es un disfraz.
    **Intervenciones**: envuelve `openPage` (la función de los libros de Junior) al
    cargar y, en la página (la que ve el niño = índice + 1), dibuja al personaje bajo el
    `.content h2` con su dibujo de `D.assets` (la caja no admite imágenes de fuera) y
    dice la frase. YOUNGSTER no tiene `openPage`: ahí solo cambia la voz.
  - **`VERSION_PUENTE`** (`?p=` en la URL del libro, `urlLibroConPuente`): el HTML se
    sirve con caché INMUTABLE, así que un puente nuevo no le llegaría al niño que ya
    abrió el libro. **Súbela cada vez que cambie `PUENTE_ALMACEN`.**
  - **Pantalla** Mantenimiento Académico › **Voces del libro**
    (`/panel/mantenimiento-cursos/voces`; `op.mant.voces` con `catalogo.ver`, generar y
    editar con `op.mant.voces_generar` + `catalogo.gestionar`): voces por personaje,
    "Revisar el libro (sin gastar)" que registra lo que falta y dice cuántos caracteres
    costará, "Generar voces" (`POST /api/catalog/material/voces`, `after()`, DE A UNA),
    escuchar y ↻ regenerar cada audio, y el CRUD de las frases de los personajes
    (`/api/catalog/material/intervenciones`). Lo GENERADO no se vuelve a pagar; si
    ElevenLabs dice que no hay créditos, clave mala o voz no permitida, se DETIENE
    (`ErrorElevenLabs.detener`) en vez de fallar frase por frase.
  - Pruebas: `voz-libro.test.ts` (clave, frases, y la voz ejecutada sobre una ventana
    falsa: MP3, respaldo del dispositivo, intervención) y `voz-libro-integration.test.ts`
    (preparar, generar con la voz de cada uno, no repagar, cortar sin créditos).
    Verificado con el libro REAL de Junior en Chrome: voz reconocida, burbuja de Rooky
    en la página 1, MP3 del lead al pulsar "Escuchar", sin errores.
- **Proyectos del libro con revisión del guía + el libro en el SERVIDOR (2026-11-06)**:
  contrato con diseño `Integracion_Proyectos_LGS.md` (libros JUNIOR Rookie/Champion/
  Elite/Legendary "…_Interactivo_Proyectos.html", en `Libros/Junior/<Nivel>/Interactivo/`).
  Cada unidad 1–4 tiene un proyecto escrito que el niño ENTREGA y el guía REVISA (rúbrica
  de 4 criterios 0–2; aprueba con ≥6/8 y sin ceros; 3 entregas salvo autorización).
  Migración `20261106100000_libro_proyectos`; reglas puras en
  `catalog/domain/proyectos-libro.ts`, servidor en `catalog/application/libro-alumno.ts`.
  - **Claves del libro** (`clavesLibro`): `lgs-<nivel>-assessments-v2` y `lgs-<nivel>-v1`
    (avance, sin cambios), `lgs-<nivel>-projects-v1` (entregas y borradores, las escribe
    el libro) y `lgs-<nivel>-project-reviews-v1` (revisiones y autorizaciones, SOLO la
    plataforma). Identidad: `lgs-student-context` = `{v:1,course,level,student:{id,name,
username}}` con id = DOCUMENTO del niño; Champion/Elite/Legendary reciben la MISMA en
    `lgs-<nivel>-passport`.
  - **Pasaporte de Rookie (2026-11-07, decisión del negocio)**: Rookie SOLO lo emite con
    una confirmación de la plataforma (`setPassportContext`). El servidor la arma
    (`contextoPasaporteRookie`, `DatosLibroAlumno.pasaporte`): identidad, `award_id:
"rookie_compass"`, las 4 unidades con lo que REPORTÓ el libro (puntaje, evaluación,
    juego, souvenir) y `verified: true` SOLO con los 4 proyectos aprobados por el guía en
    el servidor —lo único que el navegador no puede fabricar—. Viaja en el `window.name`
    (`pasaporte`) y el puente lo pone en `window.LGS_KIDS_PASSPORT_CONTEXT` ANTES de que
    corra el libro, que lo lee al arrancar; en una actualización lo pasa por
    `LGSKidsPassport.setPlatformContext`. Verificado ejecutando el código REAL del libro
    (`setPassportContext` + `passportStatus`): emite con 4 proyectos, no con 3.
    **Trampa**: manejar el libro de Rookie (75 MB) con Playwright cuelga la herramienta.
  - **Puente v4/v5** (`VERSION_PUENTE = "5"`): el `window.name` trae `soloLectura` (identidad,
    revisiones, pasaporte) y el puente IGNORA `setItem/removeItem/clear` sobre ellas. Y
    escucha `MENSAJE_ACTUALIZAR_LIBRO` SOLO de la ventana que lo abrió: aplica las claves
    nuevas sin reenviarlas (si no, panel y libro se reenviarían lo mismo sin fin) y, si
    cambió una de solo lectura, dispara `lgs:project-review-updated` (el libro vuelve a
    "Mis proyectos").
  - **Panel del niño** (`src/ui/libro-pestana.ts`): al abrir, `restaurar` (avance del
    servidor si el dispositivo no lo tiene: cambio de tableta) e `inyectar` (identidad,
    entregas REGISTRADAS y revisiones; pisan lo local). Cada cambio del libro va, con 2 s
    de espera, a `POST /api/student/libro` (`sincronizarLibroAlumno`; el niño sale de la
    sesión y el nivel tiene que ser alcanzado), y además se consulta cada 90 s mientras el
    libro está abierto: la revisión del guía le llega al libro SIN recargarlo.
  - **El servidor no confía en el navegador**: `catalog_libro_estado` guarda solo las
    claves que el libro puede escribir (registro, no progresión — regla 4); cada entrega
    se registra una vez por `submission_id` y solo si cumple `planificarEntregas` (unidad
    abierta por el guía, texto 1–8000, intento siguiente, dentro del límite, sin otra
    esperando revisión, unidad sin aprobar), con candado por niño y nivel y la hora del
    servidor (`recibido_en`). Una entrega rechazada desaparece del libro al sincronizar.
    La revisión va SOLO sobre la última entrega de la unidad, y `approved` sin el puntaje
    se rechaza (`problemaRevision`). Auditoría `catalog.proyecto_entregado|rechazado|
revisado|entrega_autorizada`.
  - **Guía › Mis alumnos** (`/panel/mis-ninos`, antes "Mis niños"; como el "Mis alumnos"
    de MOSAICO): pestañas por salón, cifras (alumnos, con alertas, asistencia media, avance
    del curso, proyectos por revisar, casos) y por niño asistencia, faltas recientes (de las
    últimas 4 marcadas), casos abiertos, libro y alertas (`alertasDeAlumno`: proyecto por
    revisar, caso abierto, ≥2 faltas recientes, asistencia <80 % con ≥3 marcas), con CSV.
    `GET /api/guia/alumnos` (`misAlumnos`, en `reporting`); coordinación
    (`salones.gestionar`) elige guía con `?guia=`. "📘 Libro" abre `LibroAlumnoModal`:
    evaluaciones/juegos/souvenirs que REPORTÓ el libro (`resumenEvaluacionesLibro`, entiende
    las dos formas: Rookie marca con `completed_at`/`delivered_at`, los demás con bandera)
    y los proyectos con la rúbrica (cada criterio arranca SIN valor: el guía elige) y
    "Autorizar una entrega más". `GET|POST /api/guia/alumnos/[id]/libro`,
    `POST /api/guia/proyectos/[entregaId]/revision`; alcance = niño con matrícula ACTIVA
    en un salón del guía (`exigirNinoDelGuia`), revisar/autorizar exige
    `evaluaciones.gestionar`. Quien revisó o autorizó ya no se puede eliminar
    (`SQL_MOTIVOS_NO_BORRAR`).
  - **Verificado en Chrome con el libro REAL de Champion** (2026-11-06): identidad recibida,
    unidades según la autorización, entrega registrada, el guía pide cambios y el libro los
    muestra con puntajes, reentrega, aprobación y el libro ABIERTO pasa a "Aprobado por el
    guía" en ~70 s. Pruebas: `proyectos-libro.test.ts`, `libro-interactivo.test.ts`
    (puente) y `libro-proyectos-integration.test.ts`. **Trampa al probarlo**: un
    `page.evaluate` de Playwright dentro de la pestaña del libro (origen opaco) se queda
    colgado; manejarlo con clics.
- **Libro YOUNGSTER Rookie (2026-12-10; el HTML lo sube el equipo en Material del alumno y genera sus voces)**: constructor en `scripts/libros/youngster-rookie/` (`construir.mjs`, `verificar.mjs`, `capa/`, `contenido.mjs`) que genera `…_REVISION.html` sin tocar el original: 18 clases del catálogo, cierre y proyectos con el contrato de Junior, avance migrado por id. El servidor guarda **máximo 3 intentos** por evaluación SOLO en YOUNGSTER·ROOKIE (`custodiaIntentos`/`fusionarEvaluacionesLibro`) y devuelve ese historial al libro. El puente no avisa cuando confirma una entrega (la clave de proyectos no es de solo lectura): el libro la sondea. Detalle y pendientes: `docs/operacion/youngster-rookie.md`. **Clase 6 «Países y nacionalidades» (2026-12-11)**: el mapa son **Natural Earth 1:50m** (dominio público, `mapa.json` por `generar-mapa.mjs`) con pestañas **World · America · Europe** (en World van dos recuadros para entrar a cada zona, sin marcadores que se encimen) y las 16 tarjetas llevan su **bandera** (flag-icons, MIT, `banderas.json` por `generar-banderas.mjs`, PNG incrustado: los emojis de bandera no se dibujan en Windows). Ambos van DENTRO del libro, porque la caja no deja cargar nada de fuera; preguntas y voces no cambian. Al subirlo sobre un libro ya cargado queda como borrador (Ver nuevo → Publicar).
- **Correcciones del libro JUNIOR Rookie (2026-12-01, rama `feat/rookie-correcciones`, SIN publicar)**: el libro real está fuera de git, así que las correcciones son un CONSTRUCTOR reproducible con parches por ancla (`scripts/libros/rookie-correcciones/construir.mjs`, `verificar.mjs`; falla si un ancla desaparece) que genera `…_CORREGIDO.html` sin tocar el original. El mapache es **Rocky** (antes «Rooky»; la clave interna del personaje de voz sigue siendo `ROOKY`; migración `20261201000000` corrige las intervenciones sembradas). Plataforma: las entregas registradas viajan al libro con `received_at` (la confirmación real de «proyecto enviado») y las rechazadas vuelven como `rejected` + texto al borrador (`conRechazos`); `frasesDelLibro` lee `D.audio` (texto+quién) y no narra el `intro` de una unidad con `dialog` ni el `say` de páginas con `sayLetters`. Inventario de audio: `docs/operacion/rookie-audio-inventario.csv` (TODO PENDIENTE: nada generado ni escuchado). Detalle por observación y pendientes: `docs/operacion/rookie-correcciones.md`. Subir el libro (Material del alumno › Reemplazar) y correr «Voces del libro» son acciones de la persona.
- **Comentarios del guía (2026-08-28)**: bajo "Mis próximas clases", del más
  reciente al más antiguo (`comentariosDeGuia`). Devuelve SOLO `comentario_usuario`:
  la `nota_privada` de la misma fila es del equipo y NUNCA viaja al panel del niño.
- **Perfil (2026-08-26)**: foto (la primera vez pide subirla), apoderado, correo,
  teléfono y cumpleaños. La foto se sirve solo al dueño de la sesión, sin parámetro
  de id (regla 9: datos de menores).
- **Personajes (2026-08-26)**: `src/ui/Personaje.tsx` con 19 poses tipadas servidas
  desde `public/personajes/*.webp` (solo WebP, sin respaldo PNG). `poseZoom(estado)`
  traduce el estado de la ventana de Zoom a la pose de Rocky; `VacioConPersonaje`
  ilustra los estados vacíos. El arte de ORIGEN vive fuera del repositorio
  (ver `arte/README.md`).
- **Reinicio al entrar (2026-08-26)**: `src/ui/sesion.ts`. `cerrarSesion()` usa
  `window.location.replace`, NO `router.replace`: este último solo reemplaza la
  entrada actual del historial y el Router Cache de Next repintaba el panel anterior
  al volver. Se suma una guardia `pageshow` contra el bfcache y el login navega con
  `replace`. No volver a poner `router.replace` en el cierre de sesión.
- **Acceso a Zoom (2026-08-25, replicado de MOSAICO)**: lógica PURA en
  `src/ui/zoom-window.ts` (cliente): ventana de ingreso `[inicio − 5 min,
inicio + 15 min]`; tras entrar, **reconexión** hasta 10 min antes del fin
  (fin = inicio + `duracion_min`). Estados `espera → disponible → vencido |
cerrado`. Iconos en `src/ui/ZoomAccessButton.tsx`: cámara azul + check verde
  (disponible, enlace clicable) / cámara gris + reloj naranja (bloqueado), con
  mensaje por estado. Se compara contra el INSTANTE `starts_at` (UTC), no la
  hora local. El "entrar a tiempo" solo habilita la reconexión (recordada por
  sesión en `localStorage`; NO penaliza asistencia). **Enlace = la sala del GUÍA**
  (`scheduling_guia.zoom_url` del guía EFECTIVO de la sesión, así un reemplazo da
  la suya) y, solo si no tiene, el `meeting_url` del salón (2026-10-16:
  `SALA_ZOOM`). Se leía solo el del salón, y como los salones generados del
  catálogo nacen sin él, el calendario decía "Sin enlace configurado" y el niño no
  tenía cómo entrar aunque su guía tuviera sala. Con el mismo cambio, el guía del
  panel del niño y de sus comentarios sale por su NOMBRE, no por el usuario. El guía ve "🎥 Ir a Zoom" en la página de asistencia de la sesión
  (siempre, sin ventana). Pendiente: bitácora server-side de accesos
  (minutos-desde-inicio) para cruzar con el reporte de Zoom.

## Sitio público / landing (2026-07-23)

- **Landing de marketing en la raíz `/`** (`src/app/page.tsx`, cliente):
  ruta Next DELGADA, solo presentación, SIN reglas de negocio (respeta el
  monolito: la lógica vive en `modules/`, esto es `app/` puro). Estilos en
  `src/app/landing.css` AISLADOS con el prefijo `.lgs-landing` (no afectan
  login/panel); tema propio claro/oscuro con `.lgs-landing.dark|.light`.
  Contenido tomado de letsgospeak.cl/lgs-kids (6–13 años, en vivo, grupos
  1–9, niveles Rookie→Legendary, medallas, guías, LetsGoSpeak). La app vive
  en `/login` y `/panel`; el footer enlaza a `/login`.
  **Se queda en la raíz de `app.lgskidsplataforma.com`** (decisión del negocio,
  2026-09-24): se probó redirigir `/` al login y se descartó. Está anotado en
  `next.config.ts` para que nadie lo "arregle" de nuevo.
- **Versión estática** en `landing-estatica/index.html`: el MISMO diseño en
  un HTML autocontenido para subir a **Hostinger** (hosting compartido) en
  lgskidsplataforma.com, donde corre la landing pública. La plataforma
  (Node + Postgres) YA corre en DigitalOcean, en `app.lgskidsplataforma.com`
  (ver "Fase 11" y `docs/runbooks/despliegue.md`).
- **Tema WordPress (2026-08-25/26)**: lo que corre HOY en lgskidsplataforma.com es
  `landing-estatica/wp-theme/lgs-kids-landing/` — el mismo diseño como tema, para
  que la landing siga siendo mantenible desde WordPress (textos por el Customizer)
  en vez de un HTML plano. Se despliega con el **CLI de Hostinger** (`hostinger`,
  token en `~/.hostinger.yaml`).
  - `hostinger wordpress themes deploy` RENOMBRA el destino a `<slug>-old-<hash>`
    antes de mover; si algo falla queda un tema duplicado. Subir a la ruta limpia y
    activar con `wordpress themes activate`.
  - **Trampa de caché**: el hCDN cachea POR `Accept-Encoding`, así que un cambio de
    CSS puede seguir viéndose viejo en brotli aunque en gzip ya esté nuevo. Subir la
    `Version:` del tema (la URL del CSS la arma `wp_get_theme()->get('Version')`) y
    `hosting cache clear-website`. Verificar con `curl --compressed` y un perfil
    temporal de Chrome (`--user-data-dir`), no con recarga forzada.
- **Personajes en la landing (2026-08-25/26)**: cuatro personajes de **cuerpo entero**
  repartidos por el cuerpo de la página (la perrita se llama **Simba**). El arte
  desplegado vive en `wp-theme/lgs-kids-landing/assets/personajes/` (WebP + respaldo
  PNG); el de origen NO está en el repositorio (ver `arte/README.md`).
- **Sesión en el cliente**: las páginas del panel usan `@/ui/api-fetch`
  (`apiFetch`), que ante un 401 rota el refresh token y reintenta —así la
  sesión no se cae a los 15 min del access token. NO volver a poner
  `router.replace("/login")` directo sobre un 401 sin pasar por `apiFetch`.
- `pnpm demo:alumno` crea un alumno matriculado de punta a punta (con
  asistencia y medalla) e imprime usuario/clave para revisar `/mi-panel`.

## Vocabulario del negocio (obligatorio en código y UI)

**Guía** (no profesor) · **Sesión** (no clase) ·
**Salón** · **Campaña**. **Club** y **Taller** son tipos DISTINTOS de evento
(`scheduling_slot_tipo`) desde 2026-08-28 — antes esta guía decía "Club, no taller",
regla que dejó de valer cuando el negocio los separó. Niveles: Rookie → Champion → Elite → Legendary →
Ultimate Stage (5 niveles; duración 2/2/3/3/2 meses).

## Comandos

```bash
pnpm dev          # desarrollo
pnpm verify       # lint + tipos + pruebas + arquitectura + formato + build + audit
                  # — los mismos pasos estáticos de CI, en el mismo orden
# OJO: `pnpm test` SALTA las pruebas de integración si faltan las variables.
# CI sí las corre, así que en local pueden verse 13/23 archivos "en verde"
# mientras CI está en rojo. Para correrlas de verdad (con el contenedor ARRIBA:
# si Docker Desktop está cerrado, las 12 fallan con ECONNREFUSED 5432 y parece
# que el código se rompió):
INTEGRATION_TESTS=1 DATABASE_URL=postgresql://kids:kids_dev@localhost:5432/kids2026 pnpm test
pnpm test:arch    # solo límites de módulos (dependency-cruiser)
docker compose -f infra/docker/docker-compose.yml up -d   # Postgres local
```

**Las pruebas de integración corren EN PARALELO** (vitest, un archivo por
worker) contra la MISMA base. Por eso una prueba no puede afirmar nada sobre un
total de la tabla —"había N filas, sigue habiendo N"—: otro archivo está
creando y borrando al mismo tiempo. Costó un CI en rojo intermitente
(2026-09-24): `alta-guia-integration` contaba todas las fotos de guía y empezó a
fallar cuando el registro abierto de guías empezó a crear las suyas. La forma
estable es mirar SOLO lo propio (un nombre o un id único de esa prueba).

**Lo que `verify` NO cubre de CI** (2026-09-16, costó un push en rojo). Hasta esa
fecha `verify` tampoco corría `format:check` ni `audit`; se sumaron. Quedan fuera
dos pasos que no caben en un script local, y hay que comprobarlos a mano cuando
se toca lo que miden:

- **Instalación congelada** — tras tocar dependencias u overrides. En local
  `pnpm install --frozen-lockfile` MIENTE: con `node_modules` ya presente dice
  "Already up to date" y se salta la comprobación del lockfile. Hay que correrlo
  en un worktree limpio (`git worktree add --detach <dir> HEAD`), sin
  `node_modules`. Así se escapó un `ERR_PNPM_OUTDATED_LOCKFILE`: `pnpm add` anota
  el especificador del manifiesto, pero la comprobación congelada lo compara ya
  con el override aplicado.
- **Migraciones y seed sobre una base VACÍA** — tras agregar migraciones. En local
  se aplican de a una sobre una base con datos; CI las aplica todas desde cero.
  Crear una base desechable en el contenedor y apuntarle `DATABASE_URL` y
  `DIRECT_DATABASE_URL` antes de `pnpm migrate:deploy` y `pnpm seed`.
- **Worktree con `node_modules` enlazado**: si se le hace un junction al
  `node_modules` real para ahorrar la instalación, **quitar el junction ANTES de
  borrar el worktree** (`cmd //c rmdir <dir>\node_modules`). Un borrado recursivo
  lo sigue y se lleva las dependencias reales.

## Estructura

- `src/modules/<m>/` — 17 módulos: 16 de negocio (el último, `casos`) + `dbadmin`, que es
  herramienta de administración (ver "Explorador de la base de datos"); anatomía
  domain/application/infrastructure/api/ui + `index.ts` (API pública, lo
  ÚNICO importable desde fuera; lo verifica `.dependency-cruiser.cjs`).
- `src/platform/` — técnico transversal SIN reglas de negocio: config (env
  con Zod), db (pool pg, max 8), errors, http (`handler`,
  `handlerWithAuth`), time (UTC ↔ zona operativa), ids, logging (JSON +
  correlation ID).
- `src/app/` — rutas Next.js delgadas. Health: `/api/health/live` (sin BD) y
  `/api/health/ready` (con BD).
- `worker/` — tareas programadas, corriendo en producción como el componente
  `tareas` de la app: vencimientos de contrato (6 h), recálculo global de
  progresión (12 h), premios pendientes (15 min) y despacho del outbox (5 min).
- `docs/adr/` — 9 ADRs vigentes. Léelos antes de decidir arquitectura.

## Reglas que NO se negocian (resumen; detalle en docs/architecture/overview.md)

1. `final_curso` NUNCA se reescribe POR DERIVACIÓN; el fin real es la última
   sesión. Lo mueve una sola cosa, y con una persona decidiendo: **Fin del
   Programa** en la ficha de la campaña (`moverFinDePrograma`, 2026-09-28). Lo
   que la regla prohíbe es que el SISTEMA lo derive de las sesiones generadas
   —cada regeneración correría el fin un poco más—, no que el negocio decida
   que el programa termina en otra fecha.
2. Suspensiones y feriados en tabla — la regeneración de un curso es
   destructiva y los recrea desde `(inicio, final, horario)`.
3. Instantes en UTC; zona operativa POR SALÓN; reportes con `AT TIME ZONE`
   en SQL. Nunca agrupar fechas en JS con la zona del cliente (ADR-0007).
4. UNA función central de progresión (4 lecciones + Level Up), disparada
   desde TODOS los caminos que registran asistencia o califican.
5. UN solo lugar transaccional donde nace un alumno (enrollment).
6. Autorización en el servidor, endpoint por endpoint (`handlerWithAuth`).
7. Login por username autogenerado. La cuenta del niño lleva el correo de su
   FAMILIA (el del apoderado, marcado `email_familiar`: los hermanos lo
   comparten y el índice de correo único no lo cuenta); solo sin correo
   familiar, el sintético `@alumnos.lgskidsplataforma.com` (desde 2026-10-21).
8. Campaña GLOBAL; el país vive en contrato/persona; calendario de feriados
   configurable por salón (ADR-0009 y
   `docs/operacion/politica-feriados-asistencia.md`).
9. Archivos privados por defecto (datos de menores).
10. `process.env` solo en `src/platform/config` (regla ESLint).
11. Operaciones multi-tabla SIEMPRE con `withTransaction`.

## Versiones (registradas 2026-07-22)

Node 24.11.0 · pnpm 11.16.0 · Next 16.4.2 · React 19.2.8 · TypeScript 5.9.3
(NO subir a TS 7: rompe Next/ESLint/depcruise) · ESLint 9.39.5 (NO subir a
10: eslint-plugin-react incompatible) · Zod 4.6.7 (API nueva: `z.url()`) ·
pg 8.22.0 · Vitest 4.1.10 · dependency-cruiser 18.1.0 · Prettier 3.9.6.

- **Zod 4.6.7 (2026-10-23, por seguridad)**: `GHSA-mrhx-c7xc-m3w5` (ALTO, agotar
  memoria validando colecciones grandes) afecta a <4.6.6 y ponía en rojo el `audit`.
  Desde 4.4.3, sin cambios de código: `verify` y la suite completa de integración en verde.

- **Next 16.4.2 (2026-10-23, por seguridad)**: dos avisos CRÍTICOS y uno ALTO
  contra >=16.0.0 <=16.4.0 (`GHSA-2464-fhr4-w9xw` y `GHSA-673q-mjm6-r5xr`, RCE sin
  autenticar —este último en funciones `use cache`—, y `GHSA-p3m5-59mp-jv5r`, DoS
  con Server Actions) pusieron en rojo el `audit` de CI. KIDS no usa `use cache` ni
  Server Actions, pero el pipeline no pasa con un crítico en producción. Subir a
  16.4.x es una versión MENOR: se corrió `verify` completo y la instalación
  congelada en worktree limpio. `eslint-config-next` a la par.
- **Next 16.3.8 (2026-10-10, por seguridad)**: seis avisos nuevos contra
  > =16.0.0 <16.3.8 (uno ALTO, `GHSA-cjq9-62q9-8jv4`; cuatro moderados y uno
  > bajo) ponían en rojo el `audit` de `verify` y de CI. Se fijó el PARCHE exacto:
  > `pnpm add next@^16.3.8` instala la 16.4.0 (menor nueva), que no hacía falta.
  > `eslint-config-next` a la par.
- **Next 16.3.7 (2026-09-30, subido desde 16.3.4 por seguridad)**:
  `GHSA-vcvr-r3jv-pc5j`, **CRÍTICO** — ejecución remota de código en
  `next/og` (`ImageResponse`), afecta a >=16.2.0 <16.3.6. **KIDS no usa
  `next/og`** (no hay un solo import), así que la exposición real era nula, pero
  `pnpm audit --prod` es un paso de `verify` y de CI: con un crítico en el grafo
  de PRODUCCIÓN el pipeline queda en rojo, y "no lo usamos" no es algo que se
  pueda dejar escrito solo en la cabeza de quien lo miró. `eslint-config-next`
  va a la par, como siempre.
- **Next 16.3.4 (2026-09-10, subido desde 16.2.11 por seguridad)**: dos avisos
  CRÍTICOS publicados el 8-sep afectaban a >=16.0.0 <16.3.3 —
  `GHSA-p293-qw3h-jr36` (CVE-2026-75604): ejecución remota de código SIN
  autenticar en servidores sobre sistema de archivos **Windows**, sin mitigación
  conocida; y `GHSA-2xp9-vwfh-vxw4`: RCE en el optimizador de imágenes al procesar
  **AVIF** (el fallo está en `libheif`, vía `sharp`). El segundo nos rozaba apenas
  —`next/image` solo optimiza assets LOCALES, no hay `images.remotePatterns`, y el
  arte subido se sirve con `<img>` por `/api/catalog/imagen-curso/[id]`—, pero el
  primero sí, porque el entorno de desarrollo corre en Windows. `eslint-config-next`
  se sube a la par: van sincronizados.
- **`@prisma/client` es devDependency, no de producción**: nadie lo importa —el
  acceso a datos va por SQL parametrizado con `pg`— y como dependencia de
  producción arrastraba el CLI de Prisma y sus avisos de seguridad al grafo
  desplegado. Si algún día se adopta el client, hay que moverlo de vuelta.
- **`ffmpeg-static` 5.3.0 (2026-09-21)**, dependencia de PRODUCCIÓN: comprime los
  videos del libro en el servidor. Su binario (ffmpeg 6.1.1 en Windows) se descarga al
  instalar, por eso está en `allowBuilds`; va en `serverExternalPackages`. Es un
  binario GPL que se ejecuta como proceso aparte y no se distribuye a los usuarios.
  Procesa archivos que sube el EQUIPO (`catalogo.gestionar`), nunca los niños, con
  tiempo máximo de 10 min por video.
- **Los overrides de pnpm viven en `pnpm-workspace.yaml`, NO en el campo `pnpm`
  de package.json**: pnpm 11 ignora ese campo (solo avisa). Ese archivo lleva
  también `allowBuilds`, la lista de paquetes autorizados a ejecutar scripts de
  instalación — no borrarla al editar.
- Al fijar un override, **acotar la línea de versión** (`^`). Un override
  REEMPLAZA el especificador de cada paquete que pide esa dependencia, así que un
  `>=` abierto no solo sube: también puede dejarla ABAJO. Pasó dos veces:
  - `nanoid: ">=3.3.18"` resolvió nanoid 6 y arrastró postcss a una versión
    anterior a la que otro override ya subía por seguridad. Va `^3.3.18`.
  - `postcss: ">=8.5.12"` (2026-09-16) sustituyó el `8.5.23` EXACTO que pide Next
    16.3.4 por un rango abierto, y el lockfile se quedó en **8.5.21**, vulnerable
    a GHSA-fxqj-rqcc-2cmp. El override de seguridad tenía a postcss POR DEBAJO de
    lo que Next ya exigía. Va `^8.5.23` (resuelve 8.5.28). `sharp` se acotó igual:
    `^0.35.0`. Tras el cambio, `pnpm audit --prod` no reporta nada en ninguna
    severidad.
  - `sharp` a `^0.35.5` (2026-10-06, en `package.json` Y en el override): aviso
    ALTO de librsvg. Puso en rojo el CI de un commit de otra sesión que igual se
    desplegó; la lección es mirar `gh run list` antes de empujar la imagen.
  - `source-map-js: "^1.2.2"` (2026-10-05): GHSA-68fv-2mgg-jv7q (DoS, alta) llega
    por next > postcss y ponía `verify` en rojo. Comprobada la instalación
    congelada en worktree limpio. **Trampa**: `git worktree remove` falla en
    Windows con "Filename too long" por el `node_modules`; borrarlo con
    `Remove-Item -LiteralPath "\\?\<ruta>" -Recurse` y luego `git worktree prune`.

## Intake de beneficiarios desde LGS (2026-08-19, ADR-0010)

Entrada desde LGS/MOSAICO: un beneficiario niño se registra en KIDS contra una
campaña abierta + curso (por edad) + salón con cupo, reteniendo el cupo como
matrícula `RESERVADA` hasta aprobar (el alta única activa RESERVADA→ACTIVA).
`contracts_contract.external_ref` (N° LGS, idempotente) + `firmado`. Núcleo
único `crearReservaBeneficiario`.

**Verificado contra producción el 2026-09-26, y aparecieron dos fallas que
nadie habría visto hasta tener niños reales inscribiéndose:**

- **El N° de LGS trae el DOCUMENTO del niño al final** (`02-16016-26#1012345678`).
  KIDS exigía `PP-NNNNN-YY` exacto y rechazaba TODA reserva con 400. El sufijo
  es necesario: un contrato de LGS puede llevar varios hermanos y en KIDS cada
  niño es su propio contrato. Ahora `parseExternalRef` devuelve `base` y
  `sufijo` (acotado a 30, alfanumérico con `. _ -`), y el país se sigue
  comprobando sobre el prefijo. El buscador usa `ILIKE`, así que buscar
  `02-16016-26` encuentra a los dos hermanos.
- **Cómo se MUESTRA el número (2026-10-03, `src/ui/numero-contrato.ts`)**: un
  contrato de LGS se ve por su N° de LGS SIN el sufijo (`02-10764-26`) y el
  documento aparte ("Beneficiario (documento)" / "doc. 121290"); el N° interno de
  KIDS (`numero`, SERIAL) solo aparece en los contratos creados en el panel, donde
  es el único número. Lo usan la ficha del niño, la lista y la ficha de Contratos,
  Kids y el buscador. La referencia COMPLETA sigue siendo la llave con LGS y se
  guarda y viaja entera; el CSV de Contratos exporta las dos columnas tal cual.
- **La idempotencia no existía**: reenviar la misma reserva daba 409, aunque el
  código y este archivo la prometían. La llamada de LGS es best-effort dentro
  de un `try/catch`, así que ante el conflicto guarda `errorKids`, NO marca
  `enviadoAKids` y su paso de aprobación —que solo mira los enviados— nunca
  corre: el niño se queda RESERVADO, con el cupo tomado y sin cuenta. Pasa cada
  vez que la respuesta se pierde después de que KIDS ya creó la reserva. Ahora
  el reenvío devuelve la reserva existente (`reservaYaHecha`); con OTRO niño en
  la misma referencia sigue siendo 409, y si la matrícula fue cancelada también
  (hay que mirarlo en el panel antes de reenviar). Probado en
  `contracts/tests/reserva-lgs-integration.test.ts`.

- **Los HERMANOS comparten titular (corregido 2026-10-13)**: la reserva exigía el
  documento del titular LIBRE, así que el segundo hermano de un contrato se
  rechazaba con 409 — y LGS trata TODO 409 como "la reserva ya existía", así que
  lo marcaba `enviadoAKids` sin que existiera (pasó con Salem Pizarro,
  `01-15647-26`). Ahora `crearReservaBeneficiario` REUTILIZA titular y apoderado
  por documento (`personaExistenteOInsertar`, sin pisar sus datos) y solo exige
  que el NIÑO sea nuevo. Prueba: `hermanos-sin-welcome-integration.test.ts`.

**¿ESTÁ TOMANDO EL PROGRAMA? (2026-09-30)** — `GET /api/kids-intake/reservations/[externalRef]`
(`fichaAcademicaPorRef`). LGS pregunta por el N° de contrato que ya tiene en la
mano —el mismo con el que reserva y aprueba— y recibe `activo` (sí/no), el
`motivo` y el programa (campaña, salón, inicio).
**Se DERIVA, no se guarda** (lo decidió el negocio): ACTIVO = contrato APROBADO
y no vencido + matrícula ACTIVA. Una columna `activo` escrita a mano diría
ACTIVO con el contrato ya vencido en cuanto alguien se olvidara de apagarla, que
es la desincronización que el resto de la plataforma evita —el estado de campaña
y la lista del salón tampoco se almacenan—. La regla vive UNA vez en
`contracts/domain/academico.ts` (pura, con pruebas) y la comparten la puerta de
LGS y la ficha del contrato; `ContractListItem` ganó `matriculaEstado` y
`vencido` (este último por el gemelo SQL de `contratoVencido`) para poder
derivarla sin otra consulta.
El MOTIVO importa tanto como el sí/no: `SIN_CONTRATO`, `CONTRATO_PENDIENTE`,
`RESERVA_SIN_APROBAR` (reservó cupo por LGS y falta aprobar — distinto de un
contrato del panel sin aprobar, porque lo que falta hacer es otro),
`CONTRATO_EN_PAUSA`, `CONTRATO_INACTIVO`, `CONTRATO_VENCIDO`, `SIN_MATRICULA`.
Un "inactivo" a secas obligaría a abrir el panel para saber si hay que renovar,
reactivar o matricular. **Vencer manda sobre tener matrícula**: la matrícula
sigue ACTIVA hasta que pase el barrido, así que mirarla sola diría que un niño
con contrato vencido está cursando. Un niño matriculado en un curso que aún no
empieza cuenta como ACTIVO: ya está tomando el programa para quien lo vendió.
**`situacion`: las TRES palabras que muestra LGS** ("KIDS: Cursando / Suspendido
/ No cursando", pedidas por el negocio): `CURSANDO` = activo; `SUSPENDIDO` = SOLO
`CONTRATO_EN_PAUSA`, lo único que vuelve solo al reactivar; `NO_CURSANDO` = todo
lo demás. Viaja YA clasificada para que LGS no mapee `motivo` por su cuenta: si
cada sistema lo interpretara a su manera, un día LGS diría "Suspendido" de un
contrato vencido.
**LGS YA LO MUESTRA (2026-09-30)** en la ficha de su beneficiario Kids
("KIDS: Cursando / Suspendido / No cursando"): lo consulta en el servidor con
`KIDS_INSCRIPCIONES.kidsExternalRef`, sin guardarlo. Si se cambia la forma de
esta respuesta, LGS se rompe: `situacion` es un CONTRATO entre los dos sistemas.
El N° viaja con `encodeURIComponent` — sin eso, el `#` del sufijo se toma como
ancla y KIDS recibe solo la base y contesta 404.
**SUSPENDER / REACTIVAR desde LGS (2026-10-07)** —
`POST /api/kids-intake/reservations/[externalRef]/suspend` (body opcional
`{ motivo }`) y `…/reactivate` (`suspenderPorExternalRef` /
`reactivarPorExternalRef`): cuando el beneficiario se inactiva o reactiva en LGS.
Suspender pasa un contrato APROBADO a **ONHOLD** (situación `SUSPENDIDO`; la
matrícula y el cupo se conservan) con motivo prefijado **`LGS: `** y APAGA la
cuenta del niño (si no tiene otro contrato vivo) —a diferencia del OnHold de KIDS,
que la deja encendida—. Reactivar cierra SOLO una pausa con ese prefijo, **sin
extender `final_contrato`** (en LGS la suspensión administrativa no devuelve días)
y enciende la cuenta. Una pausa abierta en KIDS NO la cierra LGS (`aplicado:
false` y el porqué). Las dos son idempotentes: lo que no aplica responde
`{ aplicado: false, estado }`, sin error, para que el reintento de LGS no falle.
Si coordinación reactiva desde el panel una pausa de LGS, `reactivar` también
enciende la cuenta (antes quedaba el contrato APROBADO con el niño sin poder
entrar). Probado en `reserva-lgs-integration.test.ts`. **LGS ya las llama**
(commit `5357b2f` de LGS): `src/lib/suspension-beneficiario.ts` las dispara al
inactivar/reactivar un beneficiario Kids, best-effort (si KIDS falla, la
suspensión en LGS sigue).
**BAJA desde LGS: anulado, rechazado o retractado (2026-10-18)** —
`POST /api/kids-intake/reservations/[externalRef]/cancel` con
`{ motivo: "ANULADO" | "RECHAZADO" | "RETRACTADO", detalle? }` (`bajaPorExternalRef`):
INACTIVA el contrato con la MISMA cascada del panel (`inactivarContrato`), que
CANCELA su matrícula —la RESERVADA de un contrato sin aprobar o la ACTIVA de uno
aprobado— y libera el CUPO en el acto. Idempotente (`aplicado: false` si ya estaba
inactivo) y devuelve `cupoLiberado`. Motivo en la matrícula y en la auditoría
(`contracts.baja_lgs`) con prefijo `LGS: `. Probado en `reserva-lgs-integration.test.ts`.
**Ojo**: el mismo niño no se puede volver a RESERVAR desde LGS después (la reserva
exige que el niño sea nuevo; ver Pendientes).
**No se puede leer desde `people`** (la sección Kids): `contracts` importa
`people`, así que `people → contracts` sería un ciclo y `depcruise` lo rechaza.
Por eso el estado se ve en la ficha del contrato, no en la lista de Kids.

**Estado de la conexión (2026-09-26)**: la app de LGS en producción
(`lgs-plataforma.com`) YA tiene `KIDS_API_URL` y `KIDS_INTAKE_API_KEY` (esta
como secreto). Su cliente es `src/lib/kids-intake.ts` y dispara en dos puntos:
al CREAR el contrato (una reserva por beneficiario marcado como kids, con el
salón elegido) y al APROBAR al beneficiario (ahí pide `approve` y guarda
usuario y clave del niño en `KIDS_INSCRIPCIONES`).

**ENCENDIDA Y EN USO (2026-09-26, noche)**: existe la campaña **OCTUBRE2026** (en
matrícula hasta el 2026-10-26, curso desde el 2026-10-05) con sus **12 salones**
generados del catálogo, y LGS ya mandó su **primera reserva real** por la puerta de
servicio (`sistema-lgs`, contrato `02-10764-26#121290`, niño de 9 años → JUNIOR
Salón 04, el de `America/Bogota`: el comercial eligió bien el grupo). Queda
PENDIENTE/RESERVADA hasta que LGS apruebe al beneficiario — **no aprobarla desde el
panel de KIDS**: la clave y el usuario del niño se devuelven UNA vez, y es el paso de
aprobación de LGS el que los guarda en `KIDS_INSCRIPCIONES`. Aprobarla por el panel
deja a LGS sin credenciales y su `approve` posterior falla.
**Estado al 2026-10-05**: Inicio del Programa **2026-10-19**, Cierre de Ventas
2026-10-26 (quedó calculado sobre el inicio anterior, el 5-oct: la campaña sigue "En
matrícula" la primera semana de clases), Fin 2027-10-19. Por pedido del negocio se
dejaron **12 salones**: JUNIOR 01 (CL), 04, 05, 08, 11 y YOUNGSTER 01 (CL), 04, 05,
06, 08, 11, 12 (los demás, CO). Se borraron los otros 10 —sin matrículas— y el
histórico del único alumno (Niño Migueñ, que se movió de JUNIOR 04 a JUNIOR 01 con
Academic Change): su matrícula FINALIZADA. Se hizo con SQL en una transacción con
controles, tras un `pg_dump` completo —hace falta `postgres:18` para el dump: el
`pg_dump` 16 del contenedor local no lee un servidor 18—. La auditoría NO se tocó.
Se verificó ADEMÁS el camino propio de KIDS (contrato creado en el panel, aprobado con
salón, credenciales, el niño entrando a `/mi-panel` con su sesión del 2026-10-05):
funciona de punta a punta. Lo que falta es OPERATIVO, no de código: **los 12 salones
nacieron sin guía y sin sala de Zoom** ("Generar salones del catálogo" los crea así), así
que el 5 de octubre "Entrar a clase" no tendría a dónde llevar al niño.
**USUARIOS NUEVOS (2026-11-30)**: el ítem del menú se llama ahora **Usuarios Nuevos** y la pantalla
**Gestión Usuarios nuevos** (misma ruta `/panel/reservas`, mismo `menu.reservas`; la migración
`20261130000000_usuarios_nuevos` renombra el permiso del menú). Suma la pestaña **Reservas confirmadas
(Aprobados)** (`ReservasConfirmadas.tsx`, opción `op.reservas.confirmadas` con bases `contratos.ver` +
`personas.ver`): los niños de LGS (`external_ref`) con contrato APROBADO, con filtro de perfil (Sin crear por
defecto / Creado / Todos), fecha de aprobación (auditoría) y sus envíos del enlace. Manda el enlace de
creación de perfil **CON Welcome** uno por uno o a los SELECCIONADOS (todos los marcados, aunque ya tengan
enlace: el anterior deja de servir), de a uno por la MISMA ruta de la ficha
(`POST /api/contracts/ninos/[id]/perfil`, `op.kids.enlace_perfil`). Lee `GET /api/contracts/ninos/sin-perfil?origen=LGS&perfil=`
(`ninosSinPerfil` con `soloLgs`/`perfil`). Servicio › Usuarios sin perfil creado sigue igual.
**Gestión de Reservas** (`/panel/reservas`, 2026-10-07) tiene dos pestañas:
**Reservas sin aprobar** —los cupos tomados con el contrato aún sin aprobar: N°
de contrato, país, titular (nombre, documento, teléfono), beneficiario, fecha de
la reserva, curso y salón; la fila abre la ficha del contrato— y **Nueva
reserva** (el asistente). La lista es `GET /api/contracts?matriculaEstado=RESERVADA`:
se mira la MATRÍCULA, no el estado del contrato, porque un contrato PENDIENTE del
panel sin salón no tomó cupo y no es una reserva; al aprobar pasa a ACTIVA y sale
sola. `ContractListItem` ganó `matriculaDesde` (la fecha de la reserva).
El ítem del menú pide `contratos.ver` (2026-10-19; antes `contratos.gestionar`, y
un rol de Servicio con `menu.reservas` marcado no lo veía): cada pestaña tiene su
opción (`op.reservas.lista` con ver, `op.reservas.nueva` con gestionar). No ofrece
"Aprobar" a propósito: las que llegan de LGS se aprueban en LGS (ver abajo).
Dos puertas al mismo núcleo: el **wizard**
`/panel/reservas` (JWT) y la **puerta de servicio** módulo `intake`
(API-key `x-api-key` / `LGS_INTAKE_API_KEY`, `handlerWithServiceAuth`):
`GET /api/kids-intake/availability`, `POST /api/kids-intake/reservations`,
`POST /api/kids-intake/reservations/{externalRef}/approve`. Auditoría contra el
usuario de sistema `sistema-lgs`.
**`availability` es un CATÁLOGO, no una recomendación**: `disponibilidadHandler` no
lee la query, así que `?pais=&edad=` no filtran nada y la respuesta trae JUNIOR **y**
YOUNGSTER de todas las campañas EN_MATRÍCULA. Quien elige es LGS; si el comercial se
equivoca de curso, la reserva recién falla al validar la edad contra la fecha de
nacimiento — y como la llamada de LGS es best-effort dentro de un `try/catch`, ese
fallo queda en `errorKids` sin que nadie lo vea. Para que LGS pueda acotar, cada
`SalonDisponible` trae **`pais`** (2026-09-26, desde `holiday_country`: `CL` grupo 01,
`CO` el resto) — un niño colombiano en un salón `America/Santiago` tendría la clase dos
horas corridas.
**Catálogo de horarios** reutilizable por tipo
de curso, **grupo de país** (`scheduling_horario.grupo_pais`: `01`=Chile,
`02`=Colombia/Ecuador/Perú — por el desfase horario CL vs. el resto) y **salón**
(`salon_numero`: el horario COMPLETO es un salón — todos sus días son el mismo;
el 1er horario suele ser Salón 01, el 2º Salón 02). Unicidad de etiqueta por
(tipo, grupo, salón). Editable (`PUT /api/scheduling/horarios/[id]` →
`actualizarHorario`, reemplaza bloques), activable/desactivable (`PATCH`).
Mantenible en `/panel/horarios`, alimenta el selector al crear salón (materializa
`scheduling_slot`; NO es texto como Mosaico) y el wizard de campaña usa este
catálogo para generar JUNIOR/YOUNGSTER Salón 1–6 por grupo.
**Salón editable (2026-08-24)**: `PATCH /api/scheduling/classrooms/[id]` →
`editarSalon` (cupo, guía, `activo`); al **desactivar** un salón sale del wizard
de contratos y del intake (ambos filtran `activo`). **Inactivo y sin niños = sin
clases agendadas (2026-10-23)**: desactivarlo sin matrícula ACTIVA/RESERVADA le
QUITA las sesiones FUTURAS de su horario (`quitarSesionesFuturasDeHorario`: nunca
una cerrada, con asistencia o con un niño agendado de otro salón; los eventos a
mano no se tocan); con niños se conservan. Reactivarlo las vuelve a crear
(`rellenarSesionesFuturasTx`: la MISMA generación, solo las futuras que faltan,
sin borrar nada). Y `generarSesionesTx` no le genera futuras a un salón dormido,
así que regenerar o mover el Fin del Programa no le vuelve a llenar el
calendario. La migración `20261023100000` limpió los 11 inactivos de OCTUBRE2026.
Prueba: `salon-inactivo-integration.test.ts`. `DELETE` → `eliminarSalon`
(borra salón+sesiones+slots+suspensiones; SE BLOQUEA con 409 si el salón tiene
matrículas — desactivar en su lugar). Su detalle muestra las fechas de la campaña
(editar fin/cierre desde ahí afecta a TODA la campaña). El **detalle de campaña**
(`/panel/campanias/[id]`) lista todos los salones en una tabla (Tipo, Salón,
**País** —el de su calendario de feriados, el mismo `pais` que viaja a LGS en
`availability`—, Guía, Horario, Inicio/Final curso, Cierre matríc., Cupos, Estado,
Acciones), con filtro de **estado** Todos / Activos / Inactivos (2026-10-06, en el
cliente: la lista ya viene entera). **El cupo es un botón** (2026-10-05): abre la lista de los niños
inscritos (nombre con enlace a su ficha, documento, contrato, usuario y si la
matrícula está Activa o Reservada). Sale de `GET /api/people/ninos?classroomId=`
—la misma lista de Kids—, que cuenta ACTIVAS y RESERVADAS igual que el cupo; por
eso `NinoListItem` ganó `matriculaEstado`. Y
tiene **"Generar salones del catálogo"** (`POST /api/scheduling/campaigns/[id]/generate`
→ `generarSalonesDesdeCatalogo`): crea un salón por cada horario activo del
catálogo (ambos grupos, ambos tipos) con **guía pendiente** y cupo 12,
idempotente por nombre. **"+ Agregar salón"** (2026-10-06) era un enlace al
calendario que no creaba nada; ahora abre un modal que crea UN salón desde un
horario del catálogo (`POST /api/scheduling/campaigns/[id]/salon` →
`agregarSalonDesdeCatalogo`), con el MISMO núcleo que "Generar"
(`crearSalonDesdeHorario`: nombre, zona, país y bloques salen del horario). Si el
salón ya está, 409. **Trampa ya pagada**: conviven DOS nombres para el mismo
salón —el asistente de campaña crea "Salón 08" y el catálogo "JUNIOR Salón 08"—,
y comparar solo el largo duplicaba salones al generar en una campaña hecha con el
asistente; `salonDelHorarioYaExiste` mira los dos (y la pantalla compara tipo +
"Salón NN"). **El NÚMERO manda (2026-10-06)**: "Salón 04" es el horario 04 del
catálogo (01–06 Chile, 07–12 Col/Ecu/Perú, en los dos cursos). Los salones que el
asistente creó el 27-sep usaban una numeración VIEJA del catálogo —su 04 y 05 eran
de Colombia, Lun-Mié— y "Generar" los saltaba por nombre, así que la campaña quedó
sin los 04–06 de Chile (Mar-Jue). Ahora "Generar" compara zona, país y bloques del
salón existente con los de su número y, si no coinciden, lo **REALINEA**
(`realinearSalon`: horario nuevo y sesiones regeneradas, conservando id, guía,
cupo y sala) — solo sin matrículas ni sesiones dictadas; si las tiene, lo devuelve
en `sinCorregir` y la pantalla lo avisa. Auditoría:
`scheduling.salon_realineado_catalogo` con el antes y el después. Prueba:
`scheduling/tests/agregar-salon-integration.test.ts`. El menú lateral llama **"Calendario"** a `/panel/salones`.
**El desfase CL–CO NO ES FIJO** (`scheduling/domain/husos.ts`, 2026-09-28).
Chile cambia la hora y Colombia no, así que el mismo horario —17:00 del grupo 01—
lo viven los demás a las **15:00 en verano austral y a las 16:00 en invierno**. La
sesión siempre sale bien porque se guarda como INSTANTE (regla 3); lo que se
rompe es la agenda del guía que está en otro país. `/panel/horarios` muestra por
horario la equivalencia (`17:00 Chile = 15:00 Col/Ecu/Perú`, con "(día anterior)"
cuando cruza la fecha) y arriba el desfase de HOY más **cuándo cambia**
(`proximoCambioDeDesfase` busca día a día contra la base IANA del runtime, hasta
400 días: hardcodear "el primer domingo de abril" es justo la regla que se mueve
por decreto y nadie actualiza). Se calcula al cargar el módulo, no en el render
—mirar el reloj mientras se pinta no es puro— y `toISOString` es UTC en servidor
y navegador, así que no hay desajuste al hidratar. Pruebas: `tests/husos.test.ts`.
**La campaña se edita desde SU ficha (2026-09-28)**, con el impacto a la vista, y
al salón se entra desde ahí (su "Volver" regresa a la campaña). Se editan
**nombre, inicio de campaña, Inicio del Programa, Fin del Programa y Cierre de
Ventas**; el nombre es único. Y se puede **ELIMINAR**
(`DELETE /api/catalog/campaigns/[id]` → `eliminarCampania`): arrastra cursos,
niveles, lecciones y cuestionarios por cascada, y **sus SALONES** con sus
sesiones — `scheduling_classroom` NO tiene clave foránea contra `catalog_course`,
así que borrar la campaña sola los dejaría apuntando a un curso inexistente y su
pantalla fallando sin decir por qué; por eso `catalog` llama a
`eliminarSalonesDeCampaniaTx` DENTRO de su transacción. **Se bloquea con
matrículas** (vivas o históricas): detrás hay niños con contrato y progreso, y
para cerrar una campaña basta dejar pasar su fin, que el estado se deriva de la
fecha. La pantalla exige escribir el nombre. Probado en
`catalog/tests/campania-editar-integration.test.ts`. Las dos fechas del programa
hacen cosas distintas:

- **Cierre de Ventas** (`final_venta`) mueve el ESTADO derivado. No toca sesiones.
- **Fin del Programa** (`fin`) mueve las SESIONES de TODOS los salones:
  `POST /api/scheduling/campaigns/[id]/fin-programa` → `moverFinDePrograma`
  reescribe `final_curso` de sus cursos y regenera. El **GET** de esa misma ruta
  es el PREVIO: simula con la MISMA función pura que genera (`generarFechasSlot`)
  y dice cuántas sesiones quedarían por salón — si se calculara aparte, sería una
  promesa que se desincroniza con la regla de corrimiento por feriados.
  **SE BLOQUEA con asistencia o sesiones cerradas**: regenerar BORRA y recrea, y
  `attendance_attendance` cuelga de la sesión con **ON DELETE CASCADE**, así que
  mover el fin con el curso andando se llevaría el registro de lo dictado en
  silencio. Con el curso empezado se alarga o recorta con una **sesión extra** o
  una **suspensión**. Si está bloqueado, la pantalla guarda SOLO el cierre de
  ventas: mandar el fin igual dejaría la campaña diciendo que termina en una fecha
  que sus sesiones no reflejan.
  **El `numero` de la sesión es del CURSO, no del slot (2026-09-28)**: se asignaba
  por slot, así que un salón de dos días por semana tenía dos "Sesión 1", dos
  "Sesión 2"… y en la pantalla parecían duplicadas. Ahora van 1..N en orden
  cronológico. Invariantes en `scheduling/tests/regeneracion-integration.test.ts`
  (numeración sin repetir ni saltar, regenerar deja el mismo conjunto sin instantes
  dobles, y asignar el guía al salón lo deja en TODAS sus sesiones — las heredan,
  con `guia_user_id` NULL, para que un cambio POSTERIOR pueda congelar lo dictado).
  **Vocabulario en la UI (2026-09-28)**: Nombre Campaña · Inicio de campaña ·
  **Inicio del Programa** · **Fin del Programa** · **Cierre de Ventas**. En la base
  siguen llamándose `inicio`, `final_curso`, `fin` y `final_venta`: se renombró lo
  que ve la gente, no las columnas.

## Alta del guía por enlace (2026-08-29)

- Desde 2026-09-22 el guía se da de alta en **Usuarios y roles › Guía** (ver
  "Gestión de usuarios por tipo"): con su ficha completa o, marcando "que complete
  su ficha por enlace", solo con nombre, apellido y correo, y el enlace sale en esa
  misma pantalla. Desde **/panel/guias** se edita la ficha y se REEMITE el
  **enlace**; el guía carga sus propios datos en el
  wizard público **`/nuevo-guia`** (3 pasos, como MOSAICO): datos básicos → contacto
  → Zoom y foto.
- **Diferencia deliberada con MOSAICO**: allí `/nuevo-guia` es una página ABIERTA
  (cualquiera con la URL se da de alta como guía y crea su usuario). Aquí la página
  es pública pero la credencial es el **token del enlace**: 32 bytes al azar, ligado
  a UN guía activo, de **un solo uso** y con vencimiento (`DIAS_VIGENCIA_INVITACION`
  = 7). Migración `20260829000000_invitacion_guia` (`scheduling_guia_invitacion`).
- De la base solo sale el **hash** del token; el token vive únicamente en la URL. Por
  eso el enlace se muestra UNA vez, al emitirlo. Índice único parcial
  `scheduling_guia_invitacion_vigente`: **un solo enlace vivo por guía** — emitir uno
  nuevo revoca el anterior en la misma transacción.
- **/panel/guias (2026-10-19)**: la lista es una TABLA (documento, país, correo,
  teléfono, sala de Zoom, salones activos, enlace y estado) con buscador y filtro
  Activos/Inactivos/Todos —`fichasDeGuias` ya trae también a los INACTIVOS, con
  `estado` y `salonesActivos`—; la fila abre la ficha en su propia vista
  (`?guia=<id>`, con "← Volver a Guías" y el Atrás del navegador). En la ficha,
  **Desactivar/Activar guía** (`POST /api/scheduling/guias/[guiaUserId]/estado`,
  `usuarios.gestionar` + `op.guias.estado`, migración `20261019200000`) usa el MISMO `cambiarEstadoCuenta` de
  Usuarios y roles, solo para cuentas que son ÚNICAMENTE de guía (`exigirSoloGuia`;
  con otro rol, 409). Desactivar no le quita los salones: la confirmación avisa.
  La ficha se ve en SOLO LECTURA; **"✏️ Editar ficha"** (`op.guias.ficha_editar`)
  abre los campos y permite cambiar la **foto** (`POST
/api/scheduling/guias/[guiaUserId]/foto` → `cambiarFotoGuia`: sube la nueva y
  suelta la anterior DESPUÉS). La `<img>` lleva `?v=<fotoFileId>` porque la ruta
  cachea una hora con la misma URL. **Descargar / Reemplazar / Borrar foto
  (2026-11-03)** en el modo edición: descargar baja la vigente con su extensión;
  reemplazar y borrar se aplican al GUARDAR (`DELETE …/foto` → `quitarFotoGuia`:
  desliga y suelta el archivo, auditoría `scheduling.foto_guia_quitada`; mismos
  permisos que cambiarla). Prueba en `alta-guia-integration.test.ts`.
  **Pestañas Ficha · Asistencia (2026-11-07)**: "Asistencia" (`AsistenciaGuia.tsx`)
  lista las sesiones que DICTA el guía —`GET /api/scheduling/guias/[guiaUserId]/sesiones?from=&to=`,
  la MISMA `agenda` del calendario filtrada por el guía EFECTIVO, rango máx. 93 días,
  `usuarios.gestionar` + `salones.ver`— con estado derivado (Por registrar = empezó y
  no está cerrada, Registrada, Programada, Suspendida) y filtro por estado. El clic
  abre el MISMO `SesionModal` del calendario: pasar lista y registrar van por sus
  rutas de siempre (regla 4), que vuelven a exigir sus permisos. Con "Editar ficha"
  abierto, la pestaña queda en Ficha.
- Reglas puras en `scheduling/domain/invitacion.ts` (token, hash, estado
  VIGENTE|USADA|REVOCADA|VENCIDA, vencimiento, armado del enlace) con pruebas en
  `tests/invitacion.test.ts`. Aplicación en `application/invitacion-guia.ts`.
- **Guardar la ficha y consumir el token van en la MISMA transacción**: si la ficha
  falla (por ejemplo, la sala de Zoom ya es de otro guía), el enlace tiene que seguir
  sirviendo. `guardarFichaGuia` acepta `client` para poder sumarse a esa transacción.
- Endpoints: `POST|DELETE /api/scheduling/guias/invitacion` (emitir/revocar,
  `usuarios.gestionar`) y la puerta pública `GET|POST /api/public/guia-invitacion`
  (sin sesión; el POST es multipart y acepta la **foto**, restringida a JPG/PNG/WebP
  porque `files` admite además PDF). La foto va al módulo `files`
  (entidad `scheduling_guia_foto`) y llena `scheduling_guia.foto_file_id`.
- `GET /api/scheduling/guias` devuelve además `enlaces` (estado del último por guía)
  y `diasVigencia`, para que la UI no copie la constante del dominio.

## Registro ABIERTO de guías (2026-09-24)

Lo pidió el negocio sabiendo el costo: **una sola URL fija** (`/nuevo-guia`, sin
`?t=`) que se reparte y con la que **cada guía crea su propia cuenta**, como en
MOSAICO. Hasta ahora la cuenta la creaba administración y el enlace por persona
solo servía para completar la ficha.

- **Quien tenga esa URL entra al panel con permisos de guía** (ve salones y
  niños). Por eso no va sola; `scheduling/application/registro-abierto.ts` le pone
  tres frenos, y ninguno vive en la ruta:
  1. **interruptor**: nace apagado (`platform_config.guia_registro_abierto`) y se
     prende solo mientras se recluta;
  2. **clave compartida** (`…_codigo`, mínimo 6): se guarda EN CLARO a propósito —su
     valor es poder dictarla por otro canal, como la clave de una reunión—; dejarla
     vacía abre el enlace sin clave;
  3. **tope por IP** (`MAX_REGISTROS_POR_IP_HORA` = 3), para que una URL filtrada no
     fabrique cuentas en serie.
- El tope se cuenta sobre la AUDITORÍA, que ya guarda la IP de cada alta: `audit`
  ganó `contarPorIp(accion, ip, minutos)` en vez de inventar otra tabla. Sin IP
  (proxy que no la reenvía) devuelve 0: no se puede limitar lo que no se distingue,
  y bloquear a todos por eso sería peor.
- El alta pasa por `crearGuia`, EL MISMO núcleo del panel: cuenta + rol `guia`
  global + ficha en una transacción, con foto y documento obligatorios. El actor de
  auditoría es el usuario de sistema (el guía aún no existe cuando se registra).
  La clave generada se muestra UNA vez en la pantalla (`Cache-Control: no-store`) y
  la cuenta nace con "cambiar clave al entrar".
- Endpoints: `GET|PUT /api/scheduling/guias/registro-abierto` (`usuarios.gestionar`,
  sin caché: devuelve la clave en claro) y la puerta pública
  `GET|POST /api/public/guia-registro`. El GET público dice solo `activo` y
  `exigeCodigo` — la clave NO viaja, si no el freno no frenaría nada.
  Auditoría: `scheduling.guia_registro_abierto` (y `…_prendido|_apagado`).
- UI: tarjeta "🔗 Enlace abierto de registro" en **Usuarios y roles › Guía**, con el
  interruptor, la clave y el enlace para copiar. `/nuevo-guia` sin `?t=` ya no dice
  "enlace incompleto": pregunta al servidor y, si está abierto, muestra el MISMO
  wizard de 3 pasos más el campo de clave, y al terminar entrega usuario y clave.
- Pruebas: `scheduling/tests/registro-abierto-integration.test.ts` (apagado no deja
  entrar, clave equivocada, alta completa con rol y ficha, tope por IP). Deja el
  interruptor como estaba: es configuración REAL de la instancia.

## Menú por secciones y Tablero (2026-08-26)

- El menú lateral se declara UNA vez en `SECCIONES_MENU` (`access/domain/permisos.ts`)
  como árbol padre→hijos: **Tablero** (suelto, primero) · **Académica** (Calendario,
  Sesiones, Mantenimiento Académico y **Guías** —desde 2026-10-15; estaba en
  Administración: la migración `20261015200000` da `seccion.academica` a quien tiene
  `menu.guias`—) · **Operación** (Kids, Contratos, **Usuarios
  Nuevos** —antes "Gestión de Reservas" (2026-11-30) y antes "Reservas (LGS)"—) ·
  **Servicio** (2026-10-14: Welcome, Asistencia, Sesiones, Usuarios sin perfil creado,
  Casos de atención y Reactivados. **Asistencia** (`/panel/servicio/asistencia` →
  `GET /api/attendance/inasistencias` → `inasistencias`, exige `personas.ver` Y
  `asistencia.ver`) lista a los niños con marca AUSENTE o JUSTIFICADO entre dos
  fechas LOCALES del salón —abre en el día anterior—, con filtros de usuario (por
  palabras, documento sin guiones), campaña, curso, salón y estado, y el apoderado
  con teléfono; una sesión SIN marca no entra (eso es "sesiones sin marcar" del
  Tablero). Rango máx. 93 días y 2.000 filas. El estado **Asistentes** (PRESENTE) lista
  a los que sí fueron, y **Todos** (`estado=TODOS`, 2026-10-21) toda marca. Cada AUSENTE tiene dos acciones: **📲 WhatsApp**
  (`GET|POST /api/notifications/inasistencia/[attendanceId]` → `vistaInasistencia` /
  `enviarMensajeInasistencia`, `mensajes.enviar` + `personas.ver`): propone la plantilla
  `inasistencia-kids` (marcador nuevo `{{fecha}}`, migración `20261014200000`), quien
  envía la edita y sale AHORA al apoderado —destino derivado en el servidor—; sin datos
  secretos, así que queda tal cual en el historial y una falla la reintenta el worker.
  Y **✍️ Justificar** (`POST /api/attendance/inasistencias/[attendanceId]/justificar` →
  `justificarInasistencia`, `asistencia.gestionar` + `personas.ver`): AUSENTE →
  JUSTIFICADO con el motivo, por `marcarAsistencia` (regla 4; el niño tiene que seguir
  en la lista de ese salón). Justificar admite un **SOPORTE** adjunto (PDF/JPG/PNG/WebP,
  10 MB; multipart): va a `files` como `attendance_soporte` con la clave = id de la MARCA,
  se sube ANTES de marcar y se suelta si la marca falla, y se ve por
  `GET /api/attendance/inasistencias/[attendanceId]/soporte` (por la marca, NUNCA por el id
  del archivo — regla 9). **Justificación falta** (`/panel/servicio/justificacion`,
  `menu.servicio_justificacion`, funcional `asistencia.gestionar`) es la MISMA pantalla
  (`ConsultaAsistencia` con `modo="justificacion"`): las faltas AUSENTES de la última
  semana, con "Anexar y justificar", y el filtro "Ya justificadas" con su 📎 soporte.
  **Welcome**: ver "Servicio › Welcome (como MOSAICO)". **Sesiones** (`/panel/servicio/sesiones` → `GET
/api/scheduling/servicio/sesiones` → `sesionesServicio`, mismos permisos, alcance por
  país del SALÓN): REALIZADA (cerrada), NO_REALIZADA (pasó sin registrar; avisa si tiene
  lista pasada), CANCELADA (ver "Cancelación de sesión por el guía"), SUSPENDIDA (sale de
  `scheduling_suspension`: el día suspendido ya no tiene sesión) y PROGRAMADA. Abre en
  ayer. Los filtros de las cuatro son UN componente, `servicio/FiltrosServicio.tsx`.
  **Toda consulta de Servicio descarga
  CSV** con `src/ui/csv.ts` (`;`, BOM y celdas que empiezan por `=`/`@` neutralizadas
  contra inyección de fórmulas). **Casos de atención**: ver su sección. Reactivados abre por ahora la página
  **EN CONSTRUCCIÓN** —`src/ui/EnConstruccion.tsx`, vía `servicio/[opcion]`, que es
  también la de Sesiones › Suspensiones y Feriados—; al construir una, se le crea su
  carpeta y se saca de `OPCIONES`. Cada una con su `menu.servicio_*`, migración
  `20261014100000`. **Usuarios sin perfil creado**, `/panel/servicio/sin-perfil`
  → `GET /api/contracts/ninos/sin-perfil` → `ninosSinPerfil`: niños con contrato
  APROBADO sin `perfil_completado_en`, con el estado de su último enlace y los
  botones "Con Welcome" / "Sin Welcome", que usan la MISMA ruta de la ficha; desde 2026-11-23 la columna
  Enlace lleva "▸ N envíos · último <fecha>" que despliega, bajo el MISMO niño, cada envío con fecha y hora
  de Bogotá, tipo y estado Enviado/Falló + motivo: sale de `notifications_outbox` filtrado por las dos
  plantillas del enlace de perfil —no hay tabla aparte, y los intentos fallidos también cuentan—; el CSV suma
  `envios` y `ultimo_envio`) ·
  **Administración** (Usuarios y roles, Reportes, Auditoría, Aviso de login,
  **Mantenimiento** — cargas masivas, hoy el catálogo Curso por CSV —, **Mensajes**) ·
  **Guía** (Mis clases, Mis salones, Mis niños).
- **TERCER NIVEL: las opciones de cada pantalla (2026-10-15, `access/domain/opciones.ts`)**.
  El árbol de Roles es sección (`seccion.*`) → opción del menú (`menu.*`) → **vistas,
  pestañas, tarjetas y acciones** de esa pantalla (`op.*`, ~100: vistas del calendario,
  crear evento académico/administrativo, cambiar guía, suspender, registrar, misiones,
  cada tarjeta de Mantenimiento Académico y sus "subir/editar", cada botón de la ficha
  del contrato, pestañas de Welcome/Reservas/Usuarios, cada acción de Casos, CSV…).
  Cada opción declara su **BASE** (el permiso funcional que la acción ya exigía) y
  **solo cuenta con las dos** (`AccessProfile.hasPermission`): marcarla sola no da
  nada; quitarla deja el permiso funcional pero no esa acción. Dónde se exige:
  - **acciones** (escriben) → en el SERVIDOR, `profile.requireOpcion("op.x")`
    (tipado: un código mal escrito no compila), además del permiso de siempre;
    las que dependen del cuerpo (registro cerrar/reabrir, cancelación avisar/directa,
    casos asignar/cerrar/gestionar, imagen de curso vs. aviso de login, PATCH de
    usuario por campo) eligen la opción adentro;
  - **vistas, pestañas y tarjetas** → en pantalla: `usePermisos()` (`src/ui/permisos.ts`,
    lee `/api/auth/me`, que ya filtra las `op.*` sin base), `<SoloSi op>` para un
    botón y `<ConOpcion op>` para una PÁGINA-tarjeta (por enlace directo dice "No
    tienes acceso"). Varias pantallas reciben banderas `puedeX` del servidor, que
    ahora salen de las opciones.
    Un permiso que ya era justo una acción (`sesiones.solicitar_repeticion`,
    `mensajes.plantillas`) se reutiliza en el árbol.
    **Descargas CSV (2026-10-19, migración `20261019100000`)**: salones de una campaña
    según su filtro Todos/Activos/Inactivos (`op.mant.campania_csv`), ficha de todos
    los guías (`op.guias.csv`) y reservas sin aprobar (`op.reservas.csv`); se arman en
    el navegador con `src/ui/csv.ts` sobre lo que ya muestra la pantalla. **Una opción nueva exige
    migración** (la de esta tanda, `20261015300000_opciones_pantalla`, se GENERA desde
    `opciones.ts` y da cada opción a los roles que tienen su base: nadie perdió nada);
    `opciones.test.ts` falla si una opción no tiene migración, si su base no existe o
    si cuelga de un menú inexistente. **Trampa**: `hidden` en un elemento con
    `display` en su `style` NO lo oculta; por eso se usa `SoloSi`.
- **Cada ítem exige DOS permisos**: el funcional (lo que la pantalla hace) y el de
  menú (`menu.*`); el grupo se prende con `seccion.*`. Esto no es redundancia: antes
  la visibilidad colgaba del permiso funcional y "Mantenimiento Académico" no se le
  podía apagar al guía sin quitarle `catalogo.ver`, que necesita para los
  cuestionarios. Por lo mismo "Reservas (LGS)" tiene `menu.reservas` propio.
- El seed AÑADE permisos, nunca quita (respeta lo editado en el panel);
  `menu.mantenimiento` se siembra desde `catalogo.gestionar` para que el guía no lo
  herede. `superadmin` sigue teniendo todo por la fuerza.
- **Un permiso de menú nuevo necesita MIGRACIÓN, no solo seed**: producción no
  corre el seed en el despliegue. `menu.mantenimiento_admin` (Administración ›
  Mantenimiento, 2026-09-30) lo crea y lo concede la migración
  `20260930000000_menu_mantenimiento_admin` con la misma regla del seed (a quien
  tenga `catalogo.gestionar`), que corre sola en el trabajo `migrar`.
- **El menú vive en `src/app/panel/menu.ts`** (fuera del layout) y `menu.test.ts`
  comprueba que coincide con `SECCIONES_MENU`: mismas secciones con el mismo permiso
  padre, cada ítem con permiso funcional Y de menú (salvo Tablero y lo de
  superadmin), cada casilla de Roles con su ítem, todo permiso en el catálogo y cada
  `href` con su página. Un ítem nuevo que olvide su permiso pone la prueba en rojo.
- **Las secciones se PLIEGAN** (2026-10-14): el encabezado de cada una es un botón;
  lo plegado se recuerda en el navegador (`lgs-menu-plegadas`, solo comodidad) y la
  sección de la página en que se está se abre sola al llegar. `seccion.servicio` y
  `menu.sin_perfil` los concede la migración `20261014000000_menu_servicio` a quien
  tenga `personas.ver`.
- Al entrar al panel se aterriza en **/panel/tablero**.
- Consultas del tablero en `reporting/application/tablero.ts`: `resumenTablero`,
  `salonesSinGuia`, `clasesDeHoy`, `sesionesSinMarcar`. "Hoy" se resuelve con
  `AT TIME ZONE` de la zona DEL SALÓN, no la del servidor (ADR-0007).
- **Trampa ya pagada**: para separar al guía PURO de coordinación se usa
  `salones.gestionar`, **NO** `salones.ver` — el guía tiene `salones.ver` (lo
  necesita para su calendario), y usarlo aquí le mostraba el tablero de TODA la
  plataforma. Mismo criterio en `agendaHandler` y `listarSalonesHandler`.

## Calendario: registro de sesión y eventos (2026-08-27/28)

- `/panel/salones` se renombró a **/panel/calendario**; `next.config.ts` mantiene
  redirecciones permanentes, incluidas las de detalle y sesión.
- **Calendario · Agenda · Lista (2026-10-15, como la Agenda de LGS)**: el mes y la
  **Agenda** del día son el MISMO componente (`CalendarioSalones` con `modo`), así que
  comparten datos y filtros. Filtros **Campaña** (va al servidor), **Curso, Salón,
  Advisor y Hora** (en pantalla, cada uno con "Todos"; `FiltrosCalendario.tsx` y
  `agenda-comun.ts`). **Desde 2026-10-29 todo va en el reloj de QUIEN MIRA**: el calendario convierte al cargar la hora y el DÍA de cada sesión (`hora24` /
  `fechaLocal` sobre `startsAt`; la del salón queda en `horaSalon` para el CSV), así
  que celdas, Agenda, orden y filtro de Hora van en su reloj, y cada tarjeta dice
  "Tu hora · Chile · Col/Ecu/Perú". Al CREAR un evento para un país, la hora se
  escribe en el reloj de ESE país (`ZONA_PAIS` en `NuevoEventoModal`), y el País va
  PRIMERO en el formulario para fijar ese reloj antes de escribir la hora.
  Con Curso/Salón/Hora puestos se ocultan Welcome y administrativos (no son de un
  salón); con Advisor quedan los Welcome de ese guía. Las celdas del mes son más
  grandes (tarjetas de tres líneas: hora y salón · advisor · inscritos y asistieron,
  con el total del día que abre su Agenda) y cada **campaña tiene su color**
  (`coloresPorCampania`, por su puesto en la lista ordenada: dos campañas no lo
  comparten), también en el detalle del día. La **Agenda** (`AgendaDia.tsx`) agrupa
  por hora, con contadores (total, sesiones, clubs, talleres, Welcome,
  administrativos), tarjetas con tipo, campaña, advisor, inscritos, asistieron, Zoom
  y la hora de Chile y de Colombia, y descarga CSV. `agendaSesiones` ganó
  `guiaUserId` (efectivo), `startsAt`, `pais`, `meetingUrl`, `asistieron` y `cerrada`.
- **La ventana del evento dice la hora de Chile Y la de Colombia/Ecuador/Perú**
  (`src/ui/hora-paises.ts`, `referenciaHoraria`, desde el INSTANTE con la base IANA:
  el desfase cambia en el año), con la del país del salón en negrita. Antes salía
  una sola hora, la del navegador: una sesión de las 17:00 de un salón chileno se
  leía "15:00" desde Colombia sin decir de qué país era. El Welcome también la muestra.
- Un evento abre **MODAL** (`calendario/SesionModal.tsx`), no una página. El nombre
  del guía SIEMPRE se ve; "Cambiar guía" solo con `salones.gestionar`.
  **"📚 Libros" del modal (2026-11-17, `calendario/LibrosDelCurso.tsx`)**: muestra el MATERIAL DEL
  ALUMNO del curso de la sesión —Junior en una sesión Junior, Youngster en una Youngster—, de TODOS
  los niveles: el libro interactivo (se abre como la vista previa del equipo: su pestaña, su caja, sus
  videos y todas las unidades habilitadas), el libro completo para descargar (PDF) y el libro de
  actividades completo (PDF), más un desplegable "PDF por unidad" por si el del nivel completo aún no
  está cargado. El nivel de la clase sale resaltado. Lee `GET /api/catalog/material` y sirve cada archivo
  por `/api/catalog/material/[id]`, las dos con `catalogo.ver` (el guía lo tiene), así que no hay ruta ni
  permiso nuevos; antes listaba solo los enlaces sueltos de `catalog_curso.material_usuario`. Las
  pestañas "Material" y "Recursos" leen el **Material Guía** (ver su sección).
  **Editar / cancelar / suspender viven en la tarjeta de la AGENDA (2026-10-29, como
  LGS)**, no en el modal: ✏️ edita un evento creado a mano (`cargarEventoEditable` →
  el formulario de siempre) y ✕ abre `QuitarEventoModal`: un evento suelto se
  CANCELA (`DELETE /api/scheduling/eventos/[id]` → `eliminarEvento`, en todos sus
  salones; en un Club de tanda, "solo esta" o "toda la tanda", que cancela también
  las inscripciones; se rechaza con registro, asistencia o repetición pedida, y los
  agendados quedan CANCELADOS) y una clase del HORARIO se SUSPENDE ese día. Además,
  **⏸ SUSPENDER un evento** (migración `20261029200000_evento_suspendido`,
  `suspenderEvento`, `POST|DELETE /api/scheduling/eventos/[id]/suspension`): NO lo
  borra —queda en el calendario con "⏸ suspendido", `suspendida_en/_por` y
  `suspension_motivo`—; `SQL_SESION_CANCELADA` lo cuenta como "no se dicta", así que
  no se pasa lista, no se registra, no cuenta como dictado, no se ofrece para agendar
  ni sale en la agenda del niño ni en "sesiones sin marcar"; Servicio › Sesiones lo
  muestra SUSPENDIDA con su motivo. Los inscritos siguen inscritos (sin marca no es
  falta). ▶ lo reactiva. Permisos: cancelar = `op.calendario.evento_academico`;
  suspender/reactivar = `op.calendario.suspender`. Lo registrado no muestra íconos.
  Prueba en `contracts/tests/agendar-integration.test.ts`.
  **Encabezado (2026-10-02)**: a la izquierda `CAMPAÑA · CURSO · Salón NN`, a la
  derecha `Nivel X · Sesión N · Lección N` en una sola línea. "Información del evento" lleva
  fecha, hora, cupo e inscritos, guía (con "Cambiar guía") y enlace; la caja
  aparte del guía se retiró. **Dos cajas en la misma línea (2026-11-23)**: junto a esa va
  **"Información Sesión"** (`InfoSesion` en `SesionModal.tsx`): **Nivel · Unidad · Clase**, debajo
  **Sesión · Lección** y debajo el **Contenido** (el temario `catalog_curso.contenido`, en letra más grande
  que el resto). El encabezado pasó a `Nivel X · Unidad U · Sesión N · Lección L` (la unidad solo en clases
  del horario). Todo sale de la fila del catálogo que `SQL_SECUENCIA_LECCIONES` ya deriva (ahora trae
  `unidad`, `clase` y `contenido`; `getSessionInfo` los da como `leccionUnidad|Clase|Contenido`). Un club,
  taller o sesión extra no lleva lección y la caja lo dice. **`catalog_curso.clase`** (migración
  `20261123000000`, TEXT opcional, p. ej. "Class 1") se carga en Gestión de Contenido (caja "Contenido del
  curso"), Referencia curricular y el CSV (columna opcional `clase`); sigue la misma regla de
  `planificarFila`: ausente = se conserva, vacía = se borra.
  **La LECCIÓN de la sesión se DERIVA, no se guarda** (`getSessionInfo`): la clase
  N del salón es la N-ésima lección del catálogo Curso de ese tipo, recorrido en el
  orden de los niveles (Rookie → Ultimate) y luego por `orden`. Dos fragmentos SQL
  compartidos lo hacen igual en todas partes: `SQL_SECUENCIA_LECCIONES` (catalog) y
  `SQL_ORDINAL_CLASE` (scheduling: el puesto entre las CLASES regulares —tipo
  SESION con slot—, por instante). **Trampa ya pagada (2026-10-03)**: la generación
  numeraba clases y CLUBES en una sola cuenta, así que cada club corría un puesto
  la lección de las clases siguientes. Ahora `generarSesionesTx` numera por tipo, y
  la lección sale del puesto derivado —no del `numero` guardado—, lo que también
  vale para los salones ya creados sin regenerarlos. El "Sesión N" del modal es ese
  puesto (`claseNumero`). Supone UNA lección
  por sesión. Sin columna nueva: regenerar el salón o corregir el catálogo no deja
  nada desincronizado. Refuerzos y eventos (`numero = 0`) no llevan lección, y si
  el catálogo tiene menos lecciones que sesiones el modal dice "Lección por
  asignar". La sesión 1 de Rookie cae en la "Leccion 0" (el Welcome): es como está
  numerado el catálogo.
- **Cambiar el guía son DOS operaciones distintas (2026-09-27)**. Las dos pantallas
  llamaban al MISMO endpoint (el del salón), así que reemplazar al guía de un martes
  reescribía el curso entero, pasado incluido:
  - **En la SESIÓN** (`POST /api/scheduling/sessions/[id]/guia`, `cambiarGuiaDeSesion`):
    el reemplazo de UN día. Escribe `scheduling_session.guia_user_id` y no toca el
    salón ni las demás sesiones. Es la MISMA columna que fija el cierre («quién la
    dictó»), así que la estadística mensual del guía ya la contaba —usa
    `COALESCE(s.guia_user_id, cl.guia_user_id)` desde antes—.
  - **En el SALÓN** (PATCH del salón y `…/classrooms/[id]/guide`): mira ADELANTE.
    Un solo núcleo, `aplicarGuiaDeSalon`, que comparten los dos caminos: **congela**
    las sesiones ya empezadas escribiéndoles el guía SALIENTE (antes lo heredaban y
    el cambio les reescribía el pasado), pone el guía nuevo en el salón y **suelta**
    (`guia_user_id = NULL`) los reemplazos de un día que quedaran por delante, para
    que hereden al nuevo. Todo en UNA transacción y devolviendo el conteo.
    La pantalla del salón **pide confirmación** con ese conteo antes de aceptar: el
    cambio mueve clases que no están a la vista y no hay botón para deshacerlo.
  - El corte pasado/futuro es el **INSTANTE** (`starts_at < now()`), no la fecha: el
    salón puede estar en otra zona (regla 3).
  - **`guia_user_id` de la sesión es el guía EFECTIVO**, y por eso `getSessionInfo`
    lo devuelve con ese COALESCE: con el del salón, un reemplazo de un día no podía
    ni pasar lista (es ese id el que compara `verificarAccesoGuia`).
  - **El NOMBRE del guía no está en la cuenta**: su ficha vive en `scheduling_guia`
    (la del staff en `identity_perfil`, la del alumno en `people_person`). El panel
    leía solo `people_person` —vacía para un guía— y mostraba el usuario generado
    (`vespinosa7913`). Hay un COALESCE por las tres, con el usuario de respaldo.
  - Invariantes en `scheduling/tests/cambio-guia-integration.test.ts`, con un salón
    a caballo de hoy: sin sesiones de los dos lados la prueba no prueba nada, y eso
    también se afirma.
- **NO se creó una base "booking"**: `attendance_attendance` ya es el registro por
  (sesión, niño) y `scheduling_session` ya es el calendario. Una tabla paralela
  abriría un segundo camino de escritura invisible para la función central de
  progresión (regla 4). Se le agregaron columnas: participación, comentario para el
  alumno, nota privada y "requiere atención". `upsertMarca` usa `COALESCE` para que
  el marcado masivo no borre lo que el guía escribió.
- **Registrar la sesión ABRE LA MISIÓN sola (2026-12-11)**: al cerrar (`POST
…/sessions/[id]/registro`, acción `cerrar`) la ruta abre la misión de la unidad de la
  LECCIÓN de la sesión (`unidadMapa` sobre `leccionUnidad`, en el nivel de esa lección,
  no el que cada niño trae en curso) a TODA la lista, asistieran o no
  (`abrirMisionAlRegistrar`, con `autorizarMisiones`). **No puede tumbar el registro**: si
  falla, o la lección no tiene unidad del mapa (repaso, evaluación, club), la respuesta
  trae `mision.abierta: false` con el motivo y el guía usa «Abrir misión», que se
  conserva para casos manuales. Abrir de nuevo no duplica; se puede cerrar. Sin prueba
  de integración de la ruta; la lógica se probó contra la base local.
- **Registro de sesión** (`application/registro-sesion.ts`, migraciones
  `20260827000000/…001`): el guía cierra la sesión con la **hora de pared** del salón
  (se sugiere la actual) y una nota. Si no hay ninguna marca, exige confirmación
  explícita (`sin_asistentes`): "vino cero niños" y "el guía olvidó marcar" no son lo
  mismo en el reporte. Cerrar fija `guia_user_id` si estaba vacío — el salón puede
  cambiar de guía y el histórico debe recordar quién la dictó. `hora_real` es TIME
  (hora de pared) y `cerrada_en` es el instante: dos cosas distintas, dos columnas.
- **"Solicitar repetir sesión" tiene permiso propio (2026-10-14)**:
  `sesiones.solicitar_repeticion`, que el POST de `…/sessions/[sessionId]/registro`
  exige además de lo de siempre y que el GET devuelve como `puedeSolicitarRepeticion`
  (sin él, el botón no se pinta; una solicitud ya hecha se sigue viendo). **Por
  decisión del negocio, por ahora SOLO superadmin**: la migración
  `20261014500000_permiso_solicitar_repeticion` se lo concede solo a ese rol y la
  matriz del seed lo excluye del admin. Se abre a otro rol marcándolo en Roles.
- **Refuerzos (2026-09-08)**: el guía SOLICITA repetir una sesión desde el modal;
  coordinación autoriza en **/panel/sesiones/refuerzos** (`salones.gestionar`).
  Autorizar crea una **clase EXTRA** llamando a `crearEvento` —el mismo camino de
  los eventos sueltos—, así que nace **sin slot** y la regeneración destructiva no
  se la lleva. `sesion_refuerzo_id` (migración `20260908000000`) da trazabilidad en
  ambos sentidos. Aprobar y crear van en la MISMA transacción: si la hora choca con
  otra sesión del salón, la solicitud sigue PENDIENTE en vez de quedar aprobada sin
  clase (`crearEvento` acepta `client` para sumarse a esa transacción).
  **Tres diferencias con MOSAICO**, que al autorizar "extiende el curso una semana,
  crea sesiones + bookings y detiene el avance una lección":
  1. Aquí NO se extiende nada: `final_curso` nunca se reescribe (regla 1) y el
     refuerzo va con `numero = 0`, fuera de la numeración del curso.
  2. No hay bookings: la lista sale de las matrículas ACTIVAS (Fase 7).
  3. El avance NO se detiene: se deriva de evaluaciones, no de sesiones dictadas
     (regla 4). `repetir_leccion` solo rotula, nunca toca progresión.
- Por ser clase extra hay que darle **fecha y hora propias**: el horario regular del
  salón ya está ocupado y hay índice único por (salón, instante). MOSAICO las calcula
  solo porque allá el refuerzo se anexa al curso; aquí no.
- **Lección solicitada** (`curso_ref_id` → `catalog_curso`, migración
  `20260908000001`): el guía señala QUÉ lección repetir eligiéndola de la referencia
  curricular (el modal ya la carga para Material/Recursos). Es **referencia**, no dato
  operativo: sirve para que coordinación sepa de qué se trata y para rotular la clase
  extra —que hereda el `nivel` y lleva la lección en `observaciones`—. Lo operativo
  sigue siendo agendar la sesión extra para ese curso. Es el primer uso real de
  `catalog_curso` desde `scheduling`.
- Invariantes probados en `tests/refuerzo-integration.test.ts`.
- El menú lateral de KIDS es de DOS niveles, así que lo que en MOSAICO es el submenú
  `Académico › Sesiones` aquí es la página-índice **/panel/sesiones** con tarjetas
  (mismo patrón que Mantenimiento Académico). Permiso de menú `menu.sesiones`,
  sembrado desde `salones.gestionar` — un permiso de menú nuevo NO basta con
  declararlo: hay que sumarlo al seed y correr `pnpm seed`, o el ítem queda
  invisible para todos salvo `superadmin`.
  Tarjetas: **Refuerzos** y **Eventos administrativos**; Suspensiones y Feriados
  quedan marcadas "(pronto)" hasta traerlas del calendario.
- **Eventos administrativos** (`/panel/sesiones/eventos-administrativos`): única
  vista COMPLETA de `scheduling_evento_admin` — en el calendario cada guía solo ve
  los suyos. Se consultan por rango de fechas (abre en el mes en curso) y el detalle
  muestra la audiencia por nombre. Se siguen CREANDO desde el calendario
  (`eventos.crear`). `eventosAdmin` gana `pais` y `audiencia` (usernames): antes solo
  devolvía el conteo, que no alcanza para gestionarlos. Leer exige `salones.ver` y la
  consulta se acota al guía cuando no gestiona salones. Filtros por tipo y país.
- **Tipos y duración del evento admin (2026-09-09, migración `20260909000000`)**: su
  vocabulario NO es el de una clase (SESION/CLUB/TALLER) sino
  **MEETING · TRAINING · OBSERVATION · DEVELOPMENT**, y la duración va de **1 a 8
  horas** — una clase dura minutos, una capacitación puede ocupar la jornada. Ambas
  reglas viven en `domain/evento-admin.ts` Y como CHECK en la base. Los tipos
  antiguos se migraron (TALLER→TRAINING, CLUB/SESION→MEETING). En el modal el
  selector de tipo y el de duración cambian según el modo.
- **El evento admin es un INSTANTE, no una hora de país (2026-09-10)**: la hora se
  escribe en el reloj DE QUIEN LO CREA (el modal manda su zona IANA del navegador)
  y cada quien lo ve en el suyo — creado 13:00 en Colombia, quien entra desde Chile
  lo ve 15:00. Por eso `pais` dejó de ser el reloj y pasó a ser contexto de
  audiencia: **Campaña, país, curso, salón y nivel admiten "Todos"** (vacío = todos)
  y solo la fecha, la hora y la audiencia son obligatorias. El aforo por defecto es
  **25**, porque el evento interno no cuelga de un salón del que heredar cupo.
  **Trampa**: el DÍA también hay que derivarlo del instante (`src/ui/fecha-local.ts`)
  y no del `fecha` guardado al crear — un evento de las 23:30 en Colombia cae al día
  siguiente para Chile, y agruparlo por el día guardado lo pintaba en una casilla que
  no cuadraba con su hora.
- **Asistencia del evento admin**: se pasa lista desde la pantalla
  (`POST /api/scheduling/eventos-admin/[id]/asistencia`, `salones.gestionar`) y se
  guarda en `scheduling_evento_admin_guia` (`asistio`/`marcado_en`/`marcado_por`),
  **NUNCA** en `attendance_attendance`: esa es la asistencia de NIÑOS y dispara la
  función central de progresión (regla 4). `asistio` NULL = sin pasar lista, distinto
  de "no vino". Solo se actualizan guías que YA están en la audiencia.
- **Estadística mensual del guía** (`reporting/application/guia-mes.ts`,
  `reporting_guia_mes`): `calcularGuiaMes` es la consulta viva y `consolidarGuiaMes`
  la congela con UPSERT idempotente — necesario porque regenerar un salón es
  destructivo y recrea las sesiones. Período `YYYY-MM` en la zona del salón;
  `leerGuiaMes()` sin período devuelve el histórico completo, que es lo que se extrae.
- **Eventos sueltos** (`application/crear-evento.ts`, `20260828000000`): una sesión
  extra, un club o un taller creado a mano NO tiene slot. Por eso `deleteSessions`
  borra solo `slot_id IS NOT NULL` y la regeneración destructiva no se los lleva.
  Hasta **3 salones** compartidos (`MAX_SALONES_COMPARTIDOS`, `grupo_id` común). El
  enlace de Zoom se HEREDA del guía asignado, nunca se copia al evento.
  **"Todos" en Campaña, País, Curso, Salón y Nivel (2026-10-23)**: con salón "Todos",
  la clase se crea como UNA clase compartida (un `grupo_id`, sin el tope de 3) en
  TODOS los salones ACTIVOS del alcance, que resuelve el servidor
  (`salonesDelAlcance`; el POST manda `todos: {campaignId, pais, curso}`). La hora va
  en el reloj de quien la escribe (`zona`), porque puede cruzar países. **Una clase
  compartida es UN instante** (crear y editar): antes cada salón tomaba la hora de
  pared de SU zona y un grupo Chile+Colombia quedaba partido en dos horas; ahora el
  instante sale de una zona (la enviada, o la del salón del evento que se edita) y
  cada salón guarda su FECHA local. Si algún salón ya tiene algo a esa hora no se
  crea en ninguno y el error los nombra. Nivel vacío = "Todos los niveles".
  **TANDA DE CLUBS (2026-10-23, migración `20261023200000`)**: al crear un **Club**
  el formulario pide **Inicio tanda de Clubs** y **Final de tanda de clubs** (por
  defecto, `cursoInicio`/`cursoFin` de la campaña EN MATRÍCULA o, si no hay, de la
  ACTIVA; `listCampaigns` ganó `cursoFin`; editables) y el Club se REPITE CADA
  SEMANA, el día de la Fecha elegida, entre las dos (`fechasTanda` en
  `domain/tanda-club.ts`, con pruebas; máx. 60 semanas; la Fecha tiene que caer
  dentro). Cada semana es una clase suelta compartida (su propio `grupo_id`) en
  todos los salones elegidos, todas con `scheduling_session.tanda_id` →
  `scheduling_tanda_club` (inicio, fin, creado_por). Se saltan los FERIADOS del
  país de cada salón (solo para ese salón) y las fechas ya pasadas; un choque en
  cualquier semana no crea nada. **Editar** un Club de una tanda ofrece "Solo esta
  sesión" o "Toda la tanda" (`editarEvento` con `todaLaTanda`): toma las sesiones
  FUTURAS sin cerrar, pone hora/guía/etc. iguales y corre todas los mismos días
  que se movió la editada (también el rango de la tanda); los agendados se mudan
  en UNA sentencia y la serie se mueve en el orden que evita pisar la semana
  vecina. `getSessionInfo` devuelve `tanda` (rango y semanas por delante). Prueba:
  `tanda-club-integration.test.ts`.
  **PREVIO de feriados (2026-10-30)**: un Club pedido para el sábado 31-oct (feriado en
  Chile) nació el 7-nov y "parecía no crearse": se creó tres veces. Ahora el formulario,
  antes de crear, pide `POST /api/scheduling/eventos/previo` (`previoFeriadosEvento`,
  mismo cuerpo que el alta) y avisa si la fecha es feriado, cuál será la PRIMERA sesión
  y qué semanas de la tanda se saltan, por país. Usa la MISMA regla del alta: semanas de
  `fechasTanda`, mismo instante, feriado de la tabla en la fecha local del salón, lo
  pasado fuera y, en un Club para "Todos", solo el país del ANFITRIÓN
  (`elegirAnfitrion`, compartido). Un evento suelto en feriado se avisa pero se crea.
- **LINKS DE CLUBES (2026-10-28, migración `20261028000000`)**: tabla
  `scheduling_link_club` (nombre, `dia_semana` 0=domingo…6=sábado como
  `Date.getDay()`, horario TEXTO, link, activo), mantenida en **Sesiones › Links de
  Clubes** (`/panel/sesiones/links-clubes`, `GET|POST /api/scheduling/links-club` y
  `PATCH|DELETE …/[id]`; `eventos.crear` + `op.sesiones.links_clubes`). Al crear o
  editar un **Club**, la casilla "Link diferente al del Advisor" tacha la sala del
  advisor y ofrece SOLO los links activos del día de la semana de la Fecha
  (`exigirLinkClubParaFecha` lo vuelve a exigir en el servidor; una tanda repite el
  día). La sesión guarda la REFERENCIA (`scheduling_session.link_club_id`, ON DELETE
  RESTRICT), no una copia: corregir el enlace lo corrige en todas sus sesiones. Ese
  link MANDA sobre la sala del guía en toda lectura del Zoom de UNA sesión
  (`SQL_LINK_CLUB` en agenda, detalle, `getSessionInfo`, historial, panel del niño;
  copiado en la "Siguiente clase" de people, que no puede importar scheduling). Un
  link en uso no se borra (se desactiva) ni cambia de día si tiene sesiones por
  delante. **Cambiar el advisor** (Cambiar guía, editar, cubrir una cancelación): un
  Club CON link propio lo conserva —el link vive en la sesión, no en el guía—; uno
  SIN link toma la sala del advisor nuevo. Desactivar un link solo deja de
  ofrecerlo a clubes NUEVOS: el Club que ya lo tenía lo conserva al editarse
  (`exigirLinkClubParaFecha` con `yaLoTenia`, y el formulario lo sigue mostrando).
  Pruebas: `link-club.test.ts` y `link-club-integration.test.ts`.
- **Evento ADMINISTRATIVO** (`scheduling_evento_admin` + `…_guia`, `20260828000001`):
  reunión o capacitación cuya audiencia son GUÍAS. Vive en tabla propia a propósito:
  en `scheduling_session` arrastraría lista de matriculados, asistencia y progresión,
  y aparecería en la agenda de los alumnos. Se pinta **NARANJA** en el calendario y
  solo lo ven los guías de su audiencia.
- Crear eventos exige `eventos.crear` (solo admin); el guía tampoco ve "+ Nuevo
  salón" (`salones.gestionar`).
- **Alcance del guía**: agenda y lista de salones filtran por `guia_user_id` cuando
  el actor tiene `panel.guia` y no `salones.gestionar`. La lista va agrupada por
  campaña de la más reciente a la más antigua, con título **Curso · País · Salón** +
  horario, inicio/final y advisor, igual en el panel de admin y en el del guía.
- **Sala de Zoom** (`domain/zoom-link.ts`, portado de MOSAICO): normaliza el enlace
  de anfitrión (`/s/N` → `/j/N`), quita `#success` y RECHAZA el de chat o contacto
  (al alumno le abre "Enviar solicitud de contacto" en vez de la clase). Índice único:
  dos guías no pueden compartir sala.

## Explorador de la base de datos (2026-09-24)

Módulo `dbadmin` + `/panel/base-datos`. Equivale al `/dbmosaico` de MOSAICO
—mirar y escribir cualquier tabla desde el panel— con cuatro diferencias que
aquí no son opcionales, porque la base guarda datos de menores y credenciales:

- **Acceso por ROL superadmin**, no por permiso (como la bóveda de claves):
  esto abre la base entera y no puede colgar de una casilla marcable, o
  cualquiera con `roles.asignar` se la daría a sí mismo. El ítem del menú
  también se oculta por rol (`soloSuperadmin` en el layout del panel).
- **Las credenciales no se leen**: `identity_user.password_hash` y
  `password_cifrada`, y los `token_hash` de refresh e invitaciones, ni siquiera
  entran en el `SELECT` — llegan como `•••` y no se pueden editar. Hay además
  una red por nombre (`/password|token|_hash$|cifrad/`) para la columna que
  alguien agregue mañana sin actualizar la lista.
- **Auditoría de cada escritura** (`dbadmin.celda_actualizada|fila_insertada|
filas_borradas`), y la de celda guarda el **antes y el después**. MOSAICO no
  audita nada de esto.
- **Las tablas que alimentan invariantes piden confirmación explícita**
  (`TABLAS_SENSIBLES`): progresión y premios se re-derivan (regla 4), asistencia
  e intentos son los disparadores de esa derivación, la matrícula nace tomando
  cupo (regla 5), y `audit_log`/`_prisma_migrations` no son datos que se
  "corrijan". No están bloqueadas —el negocio pidió poder escribir— pero la
  pantalla explica QUÉ se rompe y exige marcar la casilla.

Lo demás: los **identificadores** se validan con regex Y se cotejan contra
`pg_class`/`information_schema` antes de ir entre comillas (no pueden ir
parametrizados); los **valores** siempre parametrizados; columnas de filtro u
orden desconocidas se descartan. La **clave primaria no se edita** (lo que
apunte a la fila quedaría colgando: se borra y se inserta) y una tabla sin PK
de una sola columna es de solo lectura, porque un `WHERE` de una columna
tocaría varias filas. Topes: 200 filas por página, 20.000 en el CSV, 100 por
borrado (en una transacción). El conteo del listado es la estimación de
`reltuples`, no un `count(*)` por tabla.

**Mapa de la base (2026-10-23)**: `dbadmin/domain/mapa-tablas.ts` (`MAPA_TABLAS`)
dice de cada tabla su TEMA del negocio (Niños y familias, Contratos y matrícula,
Calendario, Welcome, Guías, Asistencia y avance, Contenido, Mensajes, Casos,
Cuentas, Sistema), para qué sirve y en qué pantalla se ve. La lista se agrupa por
tema, el buscador encuentra también por la descripción ("asistencia", "clave") y
sin tabla elegida se ve el **🗺 Mapa** completo. **Una tabla nueva hay que sumarla
al mapa**: `explorador-integration.test.ts` falla si alguna queda sin describir.
Además de editar una celda con doble clic, **✏️** abre la fila completa en un
formulario y guarda SOLO lo que cambió, columna por columna (cada una auditada con
su valor anterior, por el mismo PATCH).

Endpoints: `GET /api/dbadmin/tablas` (devuelve también `temas`, en orden) y
`GET|PATCH|POST|DELETE /api/dbadmin/tablas/[tabla]` (el GET con `?formato=csv`
exporta lo filtrado). Pruebas: `dbadmin/tests/tablas.test.ts` (identificadores e
inyección) y `explorador-integration.test.ts` (el hash no sale ni en el CSV, la
tabla inventada no llega al SQL, escribir queda auditado con el antes).

## Mensajes por WhatsApp (2026-10-07)

Administración › **Mensajes** (`/panel/mensajes`): réplica de Mantenimiento ›
Mensajes de LGS —**Plantillas** y **Gestión**— sobre el MISMO servicio,
**Whapi.cloud** (`WhapiSender`, `POST https://gate.whapi.cloud/messages/text`, texto
libre: la plantilla se rellena aquí). El token de UN canal va en `WHAPI_TOKEN`
(secreto); KIDS usa el canal **B "Let's Go Speak"** (+56 9 4267 9066), el que LGS
usa para bienvenidas y envíos masivos. **En LGS los tokens están escritos en el
código** (`src/services/whatsapp-config.service.ts`), no en el entorno: si LGS los
rota, hay que actualizar `WHAPI_TOKEN` aquí. `getSender` prefiere Whapi, luego Meta
(`WHATSAPP_*`) y si no hay nada, `LogSender` (**modo simulado**, que la pantalla
avisa). Migración `20261007000000_mensajes`.

- **Plantillas** (`notifications_plantilla`, `domain/plantilla.ts`): `{{marcador}}`
  como LGS (`nombre`, `nombreCompleto`, `apoderado`, `usuario`, `clave`, `curso`,
  `salon`, `campania`, `contrato`, `plataforma`); el slug no se edita, desactivar
  reemplaza a borrar, máx. **2000** caracteres (`LARGO_MAXIMO_CONTENIDO`; era 1000 y
  la bienvenida con emojis no cabía; WhatsApp admite 4096 — el tope viaja a la
  pantalla desde la API). El editor inserta marcadores y **emojis** (botón "😊
  Emojis", paleta curada por categoría en `mensajes/plantillas/EmojiPicker.tsx`,
  2026-10-20) DONDE ESTÁ EL CURSOR, no al final. **`envio-acceso`** (2026-10-16, migración
  `20261016100000`) es la del botón "Enviar acceso por WhatsApp" de la ficha
  (`SLUG_CREDENCIALES`): la bienvenida que definió el negocio con `{{apoderado}}`,
  `{{nombre}}`, `{{usuario}}` y `{{clave}}`; se edita pero no se desactiva. La anterior,
  `credenciales-kids`, sigue existiendo y ya no la usa el botón.
- **Gestión** (`/panel/mensajes/gestion`): plantilla → destinatarios por **salón** o
  por **documentos/CSV** (máx. 300) → revisar (con vista previa) → enviar. El mensaje
  va al **APODERADO** de cada niño (el primero con teléfono; si no hay, el del
  registro del niño, y la tabla lo dice). La pantalla manda ids de niños, NUNCA
  teléfonos: el destino se deriva en el servidor. `telefonoWhatsApp` normaliza y
  completa el indicativo SOLO al móvil local con la forma exacta del país (CO
  `3xxxxxxxxx`, CL/PE `9xxxxxxxx`, EC `09xxxxxxxx`); lo demás se rechaza, porque
  adivinar mandaría el mensaje a un extraño.
- **Diferencias con LGS**: hay **HISTORIAL** (el outbox, pestaña Historial, con
  reintentos del worker; LGS no guarda nada) y el envío se ENCOLA y se despacha
  con `after()` —300 envíos de a uno no caben en una petición—. Para que el worker
  y ese despacho no manden dos veces, `procesarOutbox` TOMA cada fila
  (`tomada_en`, `FOR UPDATE SKIP LOCKED`; lo tomado hace >10 min se reofrece).
- **Botón "📲 Enviar acceso por WhatsApp"** en la ficha del niño (Datos personales):
  modal con A QUIÉN y QUÉ —la clave tapada— y confirmar. La clave sale de la bóveda
  (`consultarClave` con `proposito: "ENVIO_WHATSAPP"`, que la auditoría distingue)
  directo al mensaje: **quien envía NO la ve** —verla sigue siendo solo del
  superadmin—, y solo va al teléfono YA registrado. Se envía AL MOMENTO, sin cola:
  el historial guarda el texto con `••••••` y una falla NO se reintenta sola (el
  texto guardado no lleva la clave). Una plantilla con `{{clave}}` NO se puede
  enviar en masa: dejaría las claves de un salón en la cola en texto plano. Sin
  copia en la bóveda (cuentas anteriores, `SIN_COPIA`) pide restablecer primero.
- **La LÍNEA de WhatsApp: qué número y si está viva (2026-11-23)**. Lo de KIDS ya no sale por un
  token fijo: es el tipo **"Mensajes de KIDS"** de LGS › Mantenimiento › Contingencia (por defecto canal B).
  `canalActual()` (`notifications/infrastructure/linea-whatsapp.ts`) le pregunta a LGS
  `GET /api/kids-sync/whatsapp` (clave de servicio; devuelve canal, número, estado y el token) y lo recuerda
  60 s: cambiar de número allá se refleja aquí en ≤1 min, sin desplegar. Si LGS no responde, se usa
  `WHAPI_TOKEN` (15 s y se vuelve a preguntar). `estadoLinea()` mira `gate.whapi.cloud/health` (código 4 =
  autenticada; "QR" = desconectada) y lo recuerda 30 s. **KIDS solo INDICA**: en el Tablero, dentro de
  "Requiere atención", una luz **verde** "Línea de mensajes activa" o, si está caída, "La línea de mensajes
  está caída: contacte a Servicio LGS" con la causa (`GET /api/notifications/linea`, `panel.tablero`; se
  refresca cada 60 s). **Falla al enviar → modal con la causa**: `WhapiSender` anota la falla
  (`platform/http/falla-envio.ts`, AsyncLocalStorage por petición), `handler()` la devuelve en la cabecera
  `x-whatsapp-falla`, `apiFetch` dispara el evento y `FallaWhatsApp` (montado en el layout del panel) abre el
  modal desde CUALQUIER pantalla que envíe; con la línea caída dice a quién llamar. El **envío masivo** no
  encola nada con la línea caída (`LineaWhatsAppCaidaError`, 503). Pruebas: `linea-whatsapp.test.ts`.
- **`LogSender` no escribe el texto en el log** (solo destinatario y largo): en modo
  simulado escribía la clave del niño en el registro del servidor.
- Permisos (`mensajes.enviar`, `mensajes.plantillas`, `menu.mensajes`): los concede
  la migración a quien tiene `contratos.gestionar` (enviar) y `catalogo.gestionar`
  (plantillas). Rutas: `/api/notifications/{plantillas,plantillas/[id],destinatarios,
envios,credenciales/[childPersonId]}`. Auditoría: `notifications.plantilla_*`,
  `notifications.envio_encolado`, `notifications.credenciales_enviadas|fallidas`.
- **Al encender `WHAPI_TOKEN` también salen de verdad los avisos AUTOMÁTICOS** de
  medalla y diploma (`notificarPremiosPendientes`, worker cada 15 min), que hasta
  entonces iban al log.
- Pruebas: `mensajes.test.ts` (plantillas, teléfonos) y `mensajes-integration.test.ts`
  (destinatario = apoderado, un envío sale UNA vez aunque se despache dos veces, la
  clave llega y no queda escrita, masivo con clave rechazado).

## Welcome (2026-10-09)

La sesión de bienvenida que el niño **AGENDA al crear su perfil**, antes de que
empiece su curso. Es la ÚNICA excepción al modelo de cohortes ("el niño no
agenda"), decidida por el negocio: todavía no tiene clases, y el Welcome no es
una clase de su salón sino una sesión común que dicta UN guía en UNA sala de Zoom
para niños de varios salones, países y campañas. Migración `20261009000000_welcome`.

- **Tablas propias** (`scheduling_welcome` + `scheduling_welcome_reserva`), NO
  `scheduling_session`: no es de un salón, y su asistencia NO va a
  `attendance_attendance` ni dispara la progresión (regla 4). Una reserva ACTIVA
  por niño (índice único parcial); cambiar de Welcome cancela la anterior.
- **Se crea en el calendario** como un tipo más de "Evento académico". Por defecto:
  campaña EN MATRÍCULA (o cualquiera, o Todas), país/curso/salón **Todos**, nivel
  **Rookie** (solo lo ven los niños que van en él; desde 2026-10-23 también **"Todos
  los niveles"** = `nivel` NULL, migración `20261023000000`, y `sqlElegible` acepta
  `w.nivel IS NULL`), límite que pone
  quien lo crea (obligatorio), guía obligatorio (el Zoom sale de su ficha). Vacío =
  todos. Se pinta en VERDE; su modal (`WelcomeModal.tsx`) lista a los agendados y
  pasa lista. Se borra solo sin niños dentro.
- **La hora es un INSTANTE**: se escribe en el reloj de quien lo crea (zona del
  navegador) y cada quien la ve en la suya, como el evento administrativo.
- **Siempre ANTES del inicio del curso**: `crearWelcome` exige al menos un salón
  activo, con esos filtros, cuyo curso (`catalog_course.inicio` a medianoche en la
  zona del salón) empiece después. Eso valida también que el salón elegido cuadre
  con campaña, país y curso.
- **Qué Welcome le sirve a un niño**: UN fragmento SQL (`sqlElegible` en
  `application/welcome.ts`) que comparten la lista (`welcomesDisponibles`) y la
  reserva (`reservarWelcomeTx`): futuro, de su nivel, de su campaña/país
  (`holiday_country` del salón)/curso/salón o "todos", y antes del inicio de SU
  curso. La reserva bloquea la fila del Welcome (`FOR UPDATE`): el último cupo no
  se vende dos veces (LGS lo descuenta sin bloqueo y puede sobrevender).
- Endpoints: `GET|POST /api/scheduling/welcomes` (crear = `eventos.crear`; listar =
  `salones.ver`, el guía sin `salones.gestionar` ve solo los suyos),
  `GET|DELETE …/welcomes/[id]` y `POST …/[id]/asistencia` (`asistencia.gestionar`).
  Auditoría: `scheduling.welcome_creado|eliminado|asistencia`.
- "Mis próximas clases" del niño muestra ahora el guía de la SESIÓN (reemplazo o
  evento) y no el del salón, con su nombre de la ficha de guía.
- Prueba: `scheduling/tests/welcome-integration.test.ts`.
- `/mi-panel` muestra **"👋 Mi Welcome"** (hora local, guía y Zoom DEL EVENTO, con la
  misma ventana de ingreso que una clase) hasta que termina.
- **Welcome para curso EN MARCHA (2026-10-13, migración `20261013100000`)**: para
  niños que entran con el curso ya andando. `scheduling_welcome.en_marcha` lo libera
  de "antes del inicio" al crearlo y en `sqlElegible`. En el modal es una casilla que
  se marca sola al elegir una campaña que ya no está en matrícula.
- **Coordinación agenda desde la FICHA del niño** ("📅 Agendar/Cambiar Welcome" en
  "Perfil y Welcome"; `GET|POST /api/contracts/ninos/[id]/welcome`,
  `matriculas.gestionar`): la MISMA regla y la MISMA reserva con bloqueo que el
  enlace, con `agendado_por` = quien lo hizo. Auditoría `scheduling.welcome_agendado`.

## Agendar desde la ficha (Academic management, 2026-10-16)

El botón **Academic Change** pasó a llamarse **Academic management** y ganó la opción
**3. Agendar** (`AgendarPanel.tsx`): tipo → fecha (calendario) → lo que hay ese día →
**resumen** → confirmar. Es la SEGUNDA excepción al modelo de cohortes, decidida por
el negocio tras revisar MOSAICO y LGS: la lista de una clase sigue saliendo de las
matrículas del salón, y agendar SUMA a un niño de OTRO salón a UNA sesión concreta.
Migración `20261016000000_agendar`; núcleo en `scheduling/application/agendar.ts`,
reglas puras en `domain/agenda.ts`, orquestación (alcance, matrícula, nivel) en
`contracts/application/perfil-nino.ts`. Rutas `GET|POST /api/contracts/ninos/[id]/agenda`
y `DELETE …/agenda/[agendadoId]`.

- **Qué se le ofrece** (`sesionesElegibles`, UNA consulta para la lista y la reserva):
  - **Sesión extra, Club, Taller**: eventos sueltos **ABIERTOS** cuyo alcance coincide
    —`scheduling_session.abierto` + `alcance_campaign_id|curso|classroom_id`, NULL =
    "Todos"—. Se marca al crear/editar el evento ("Abierto a niños de otros salones",
    `AperturaEvento`). Un evento cerrado solo es de sus salones;
  - **Clase regular**: una clase del horario de otro salón de su **MISMA campaña y
    curso** (recuperación);
  - **Welcome**: la misma regla y reserva de siempre (`reservarWelcomeTx`).
  - Lo de SU salón ya lo tiene: sale "✓ ya en su lista". Un evento compartido (`grupo_id`)
    es UNA opción, con el cupo sumado de sus salones.
- **Se muestran los LLENOS** (marcados) y **los que CHOCAN** con lo que ya tiene a esa
  hora (sus clases, lo agendado y su Welcome; `seSolapan`: tocarse no es pisarse). El
  choque NO se puede agendar.
- **Sobrecupo**: lleno → 409 con `details.tipo = "sobrecupo"`; el resumen avisa cuánto
  quedaría por encima y solo quien tiene **`op.kids.agendar_sobrecupo`** marca
  "Autorizo el sobrecupo" (leído de la SESIÓN, no del cuerpo; LGS lo tomaba del cuerpo y
  se podía falsear). Esa opción nace SOLO para superadmin y admin (`OPCIONES_SOLO_ADMIN`
  la saca de la matriz por base). Queda `sobrecupo_autorizado_por`. Agendar exige
  `op.kids.agendar` (base `matriculas.gestionar`).
- **Cupo sin carreras**: la reserva bloquea la sesión (y sus hermanas de grupo) con
  `FOR UPDATE` y vuelve a comprobar regla, choque y cupo dentro de la transacción.
- **`scheduling_agendado` se ata a (salón, instante), NO al id de la sesión**: la
  regeneración del horario recrea las sesiones con ids nuevos. Si la hora desaparece
  (suspensión), la reserva queda "la sesión ya no existe a esa hora". Editar un evento
  muda a sus agendados a la hora nueva. Cancelar no borra (queda quién y cuándo).
- **Dónde aparece el agendado**: en la lista de la sesión para pasar asistencia
  (`getRosterConPais` con el instante; `marcarAsistencia` lo acepta, así que la regla 4
  sigue igual), en las misiones, en reportar casos, en "Mis próximas clases" del niño
  y en la caja "Siguiente clase" de su ficha. La lista lo marca "agendado (de otro salón)".
- Auditoría `scheduling.nino_agendado` y `scheduling.agendado_cancelado`. Pruebas:
  `scheduling/tests/agenda.test.ts` y `contracts/tests/agendar-integration.test.ts`.
- **El alcance del evento ABIERTO suma PAÍS y NIVEL (2026-10-29, migración
  `20261029000000_clubes_alumno`)**: `scheduling_session.alcance_pais` (el
  `holiday_country` del salón del niño; campo "País" en la apertura del modal) y el
  `nivel` del evento (NULL = todos los niveles). Rige para coordinación y para el niño:
  es la MISMA `sesionesElegibles`.
- **CLUBES DE INSCRITOS (2026-10-29, decisión del negocio)**: la lista de un CLUB ya
  NO sale de la matrícula del salón —ni siquiera en un club de su propio salón—: es
  SOLO de inscritos. Quién VE un club es lo que dice su creación: se dicta en los
  salones de su campaña/país/curso/salón ("Todos" = todos los activos) y es de su
  NIVEL o de todos; más los ABIERTOS a otros salones con alcance que coincide.
  - **Un Club para "Todos" es UN evento** (2026-10-29, migración
    `20261029300000_club_unico`): `crearEvento` con `alcanceClub` (la ruta lo pasa
    cuando el tipo es CLUB y viene `todos`) NO lo copia en cada salón: crea UNA
    sesión por semana en un salón ANFITRIÓN (el primero por nombre libre a esa
    hora) con `abierto` y el alcance (campaña, curso, país; NULL = todos). Lo ven e
    inscriben todos los niños que caen en el alcance (rama "abierto" de
    `sesionesElegibles`), hay UNA lista y el guía pasa lista una vez. El calendario,
    la Agenda y el modal muestran el ALCANCE ("Todas las campañas · Junior · CO ·
    Todos los salones"), no el anfitrión, y el filtro de campaña/curso lo incluye.
    El formulario de un Club no manda `apertura` (al editar se conserva el alcance).
    **Lo ve el ADVISOR asignado** (2026-10-29): el calendario del guía
    (`agendaSesiones` con `guiaUserId`) y su Tablero (clases de hoy, sin marcar)
    filtran por el guía EFECTIVO de la sesión, no por el del salón —el anfitrión
    puede ser de otro guía—, y el enlace es el link del Club si lo tiene.
    La migración unió las copias ya creadas: grupos de CLUB de más de 3 salones sin
    historia, con el alcance deducido de sus salones y los inscritos movidos al
    anfitrión.
  - **Inscribirse = toda la tanda**: `scheduling_club_inscripcion` (migración
    `20261029100000_clubes_inscritos`; NO se amplió la `…000000`, que ya estaba
    aplicada en producción: `migrate deploy` no vuelve a correr una migración
    aplicada) y un `scheduling_agendado` por cada semana que
    le queda (con `inscripcion_id`), en su salón si el club se dicta ahí. Así la
    lista, el cupo, "Mis próximas clases", la Siguiente clase y la asistencia usan el
    camino que ya existía. Agendar un CLUB desde la ficha también inscribe
    (`agendarNino` → `inscribirEnClubTx`). Si alguna semana está llena no se inscribe
    (salvo sobrecupo autorizado); una semana que choca con algo suyo se salta.
  - **`SQL_EN_LISTA`** (scheduling) es LA cuenta de la lista de una sesión
    (matrícula salvo en CLUB + agendados): cupo del agendar, calendario y tablero.
    `getRosterConPais`, `agendaProximas`, la siguiente clase, `historialDeNino`,
    `compromisos` y los casos excluyen el CLUB de su salón si no está inscrito. El
    cupo de un club compartido es su "Límite de usuarios" UNA vez (no la suma de
    salones).
  - **2 faltas SEGUIDAS = retirado** (`retirarClubesPorFaltas`, `FALTAS_PARA_RETIRO`):
    las dos últimas sesiones MARCADAS de la inscripción en AUSENTE (una JUSTIFICADA
    corta la racha; una sin marcar no cuenta). Se dispara al pasar lista de un CLUB
    (`marcarAsistencia`) y en el worker cada hora. Retirar = inscripción RETIRADA con
    `fin_motivo` y sin actor, auditoría `scheduling.club_retirado_por_faltas`, y se
    cancelan SOLO las semanas que faltan (las pasadas quedan como historial).
  - Salir (él o coordinación, `cancelarAgendado` sobre cualquier semana) deja la
    inscripción CANCELADA y libera lo que falta.
  - **UN niño, UN club** (2026-10-29, decisión del negocio): `inscribirEnClubTx`
    rechaza (409, `details.tipo = "un_club"`) si ya tiene un club VIGENTE
    (`clubVigente`: inscripción ACTIVA con sesiones por delante; la de un club ya
    terminado no cuenta), con un candado por niño (`pg_advisory_xact_lock`) contra
    dos inscripciones simultáneas. Vale también desde la ficha. El diálogo del niño
    recibe `actual` y muestra "Ya estás inscrito en un club" con "Salir de este
    club"; los demás dicen "Solo puedes estar en un club".
- **Inscripción Clubes en `/mi-panel` (2026-10-29)**: el botón verde (antes solo
  bajaba a "Mis próximas clases") abre `InscripcionClubes.tsx`: los CLUBES de la
  **semana en curso** (lunes a domingo en el reloj de SU salón, de ahora en adelante)
  que le corresponden, con hasta cuándo va la tanda, "Inscribirme" y "Cancelar", y
  en el encabezado el aviso de la regla de las 2 faltas. `GET|POST|DELETE
/api/student/clubes` (`panel.alumno`; el niño sale de la SESIÓN) → `clubesPropios`
  / `inscribirClubPropio` / `cancelarClubPropio` (contracts) → `clubesDeLaSemana` y
  `agendarNino` (SIN sobrecupo). El niño solo cancela lo suyo que sea CLUB y aún no
  empiece (`soloFuturoDeTipo`). `inscrito_por` = la cuenta del niño. Es la TERCERA
  excepción al modelo de cohortes. Pruebas en `contracts/tests/agendar-integration.test.ts`.

## Servicio › Welcome (como MOSAICO, 2026-10-14)

El proceso de Servicio › Welcome Session de MOSAICO, ajustado a KIDS. Migración
`20261014600000_welcome_servicio`; consultas en `scheduling/application/servicio-welcome.ts`;
`GET /api/scheduling/servicio/welcome?vista=eventos|reagendamientos|pendientes|video`
(`salones.ver` + `personas.ver`, alcance por país del niño). Cuatro pestañas en
`/panel/servicio/welcome`, todas con CSV y los filtros comunes de Servicio:

- **La reserva perdida NO se borra** (regla de MOSAICO): al reagendar, si el Welcome
  que tenía YA TERMINÓ queda **REAGENDADA** (sigue en la lista de su Welcome, con su
  asistencia, y el guía la puede marcar); si todavía no ocurre, se CANCELA. Antes se
  cancelaba siempre y se perdía que el niño había faltado. `RESERVA_VIGENTE` =
  ACTIVA + REAGENDADA en inscritos, detalle y pasar lista.
- **Tope de 2 Welcome por niño** (`MAX_INTENTOS_WELCOME`, en `reservarWelcomeTx`, la
  MISMA reserva del enlace de perfil y de la ficha): cuentan los que ya PASARON más el
  nuevo; cambiar uno que aún no ocurre no gasta intento (en MOSAICO "Reagendar otra
  vez" fallaba justo por eso). Quien ya asistió a uno no recibe otro.
- **Eventos Welcome**: estado por reserva ASISTIO · ASISTIO_OTRA · VIDEO · PENDIENTE
  (decide la fecha, no la marca) · NO_ASISTIO, y "Sesiones" = total del niño SIN
  depender del filtro de fechas (en MOSAICO sí dependía). Abre en −7…+14 días.
- **Gestión de Reagendamientos**: los que faltaron (terminó, no asistieron, no fueron a
  ningún otro, sin video), agrupados por el Welcome perdido; "Reagendado al…" se
  DERIVA (hay una ACTIVA futura). "Solo sin reagendar" marcado por defecto. Reagendar
  usa la ruta de la ficha (`/api/contracts/ninos/[id]/welcome`, `matriculas.gestionar`);
  con 2 perdidos el botón cede al video.
- **Pendientes de agendar**: matrícula ACTIVA sin ningún Welcome, con motivo DERIVADO —
  SOLO_PERFIL (se mandó el enlace sin Welcome), SIN_PERFIL (no creó su perfil),
  SIN_DISPONIBILIDAD (lo creó marcando "sin Welcome disponible") o SIN_REGISTRO—, de lo más antiguo a lo nuevo.
- **Video Welcome**: quien faltó a sus 2 sin asistir a ninguno y sin otro por delante.
  El video es un **ENLACE** configurable (`platform_config.welcome_video_url`,
  `PUT …/welcome/video`, `catalogo.gestionar`) —MOSAICO sube un mp4 de hasta 300 MB a
  su almacenamiento; por una ruta de Node no conviene—. Se envía al APODERADO con la
  plantilla `video-welcome-kids` (marcador nuevo `{{video}}`) en tandas de 60
  (`POST …/welcome/video`, `mensajes.enviar` + `personas.ver`; el servidor recalcula
  los candidatos). Cada envío queda en `scheduling_welcome_video_envio` (ok o error) y
  uno que falla no frena a los demás. Un envío bueno cuenta como Welcome hecho: sale
  de Reagendamientos y queda "Recibió el video".
- **"👋 Reagendar Bienvenida" en `/mi-panel` (2026-10-23)**: junto a "Inscripción
  Clubes", SOLO si el niño está en Reagendamientos sin reagendar y le queda intento
  (`welcomePorReagendar`, con las MISMAS piezas SQL de la bandeja; el dashboard lo
  trae como `reagendarBienvenida`). Abre el MISMO `AgendarWelcomeModal` de Servicio
  con la ruta del alumno, `GET|POST /api/student/welcome` (`panel.alumno`; el niño
  sale de la SESIÓN, nunca del cuerpo) → `reagendarPropioOpciones`/`reagendarPropio`
  (contracts), que vuelve a exigir la condición y pasa por `reservarWelcomeTx`
  (regla, cupo con bloqueo y tope de 2). `agendado_por` = la cuenta del niño;
  auditoría `scheduling.welcome_agendado` con `desde: "panel_alumno"`.
- **Lo que NO aplica de MOSAICO**: "promover desde WELCOME" (allá el alumno vive en un
  curso puente; aquí ya está matriculado en su salón).
- Pruebas: `welcome-integration.test.ts` (perdido → REAGENDADA → tope → video) y
  `perfil-nino-integration.test.ts` (pendientes).

## Editar eventos del calendario (2026-10-13)

Lo creado a mano en el calendario se EDITA, aunque ya tenga inscritos, con el MISMO
formulario de crear (`NuevoEventoModal` con `editar`) y el mismo permiso
(`eventos.crear`). Cada clase conserva a los suyos:

- **Welcome** (`PATCH /api/scheduling/welcomes/[id]` → `editarWelcome`): los niños
  agendados SIGUEN agendados; el límite no puede bajar de los inscritos (409) y rige
  la misma validación del alta (`validarDatosWelcome`: antes del inicio salvo "en
  marcha"). Botón "✏️ Editar" en su modal.
- **Evento suelto** (sesión extra, club, taller, refuerzo; `PATCH
/api/scheduling/eventos/[sessionId]` → `editarEvento`): la lista sale de las
  matrículas del salón, así que no hay inscritos que mover. El salón NO cambia; si es
  compartido (`grupo_id`), el cambio se aplica a TODOS sus salones, cada uno en su
  reloj. Se rechaza si alguna ya está CERRADA y si es una clase del HORARIO (con slot:
  esas se mueven con suspensión). Botón "✏️ Editar evento" en `SesionModal`
  (`getSessionInfo` ganó `esEvento`, `duracionMin`, `nivel`, `limiteUsuarios`,
  `timezone`, `grupoId`).
  **Un Club para varios salones muestra su ALCANCE al editarlo (2026-10-30)**: el
  formulario escondía País, Campaña y Curso de todo evento suelto ("el salón no
  cambia"), y en un Club para "Todos" esos campos SON quién lo ve. Ahora se muestran
  cargados con su alcance, se cambian (va como `apertura` en el PATCH) y el Salón
  queda fijo en "Todos los salones". La hora se rotula con el reloj de su salón.
- **Administrativo** (`GET|PATCH /api/scheduling/eventos-admin/[id]` →
  `detalleEventoAdmin`/`editarEventoAdmin`): la audiencia nueva reemplaza a la vieja;
  quien sigue conserva su asistencia. En el calendario la ficha naranja se vuelve
  clicable para quien tiene `eventos.crear`.
- Auditoría: `scheduling.welcome_editado`, `scheduling.evento_editado` y
  `scheduling.evento_admin_editado`. Pruebas en `welcome-integration.test.ts`.

## Casos de atención (2026-10-14)

Módulo `casos`, migración `20261014400000_casos_atencion`. Réplica del proceso de
MOSAICO (Servicio › Casos de Atención) ajustada a KIDS: el guía REPORTA desde la
sesión con **"⚠️ Requiere atención"** (antes era una marca suelta en la ficha, que se
sigue mostrando si existía), el reporte abre un caso o se suma a uno abierto,
Servicio lo ASIGNA a un área, el área contacta a la familia, registra el acuerdo y lo
CIERRA con su conclusión.

- **Reglas puras en `casos/domain/casos.ts`** (con pruebas): tipos (Asistencia,
  Conducta, Desempeño, Salud, Pago, Otro), estados, ÁREAS de KIDS: **solo Servicio
  Académico y Dirección** (2026-10-15, decisión del negocio: "Coordinación" se
  renombró Dirección —también el valor guardado, `DIRECCION`/`REMITIDO_DIRECCION`,
  migración `20261015100000_casos_direccion`— y Finanzas se quitó; no hay
  Nivelación: aquí es el estado de cierre "Refuerzo agendado"), `CIERRES_POR_AREA`
  (Dirección suma la pausa que cerraba Finanzas), `problemaTransicion` (desde un
  área solo se ESCALA a Dirección, `AREA_DE_ESCALAMIENTO`, que el vocabulario sirve
  como `escalaA`; cerrado = solo lectura, no se reabre), `problemaCierre`
  (acuerdo obligatorio salvo "Sin poder contactar"; la fecha de compromiso es
  opcional), `reincidencia` por reglas (MOSAICO usaba IA) y el código
  `CA-<contrato>-NN` por CONTRATO (N° de LGS sin el sufijo, o `K<numero>`), con
  `pg_advisory_xact_lock`. `numero_caso` es el N° del NIÑO.
- **Cuatro errores de MOSAICO que NO se copiaron**: "abierto" se decidía de dos formas
  (aquí UNA: `cierraElCaso`); un caso asignado no admitía contactos; asignar lo marcaba
  como cerrado; y el desplegable ofrecía estados que el servidor rechazaba (aquí el
  vocabulario y los cierres los sirve `GET /api/casos/vocabulario` y la pantalla no
  copia listas).
- Tablas: `casos_caso` (TEXT con CHECK, no ENUM: sumar un valor es una línea),
  `casos_reporte` (INMUTABLE, con `leido_*`: abrir el caso los marca leídos),
  `casos_contacto` (intento numerado por canal) y `casos_seguimiento` (cada cambio de
  estado/área con su motivo —al cerrar, la CONCLUSIÓN— y cada nota). El contexto del
  niño (salón, campaña, guía, apoderado, teléfono) se DERIVA al leer, nunca se copia.
- **Reportar** (`POST /api/casos/reportes` → `reportarCaso`): con casos abiertos hay
  que elegir destino (sumar a uno o "NUEVO"); sin elegir, 409 con los casos en
  `details` (la pantalla pregunta). Un caso abierto por TIPO. Desde la sesión exige
  `asistencia.gestionar`, que la sesión sea del guía (o `salones.gestionar`) y que el
  niño esté en la lista del salón (`exigirReporteDesdeSesion`); desde la bandeja
  ("+ Adicionar caso": campaña → curso → salón → niño, opcionalmente a nombre de un
  guía), `casos.gestionar`.
- **Bandeja** `/panel/servicio/casos-atencion` (`GET /api/casos?vista=` →
  `bandejaCasos`): Sin asignar · Servicio Académico · Dirección · Histórico, con conteos, filtros comunes de Servicio + tipo y origen, fechas
  opcionales (apertura; en el histórico, cierre), "Asignar" (`GestionarCasoModal`: a un
  área con comentario, o cerrar con conclusión, acuerdo, "no continúa" y firma) y CSV.
  **Caso** `/panel/servicio/casos-atencion/[id]` (`GET|POST /api/casos/[id]`): KPIs,
  contexto, contactos, acuerdo, seguimiento con notas, derivar/cerrar.
- **"No continúa" es informativo**, como en MOSAICO: no inactiva el contrato ni libera
  el cupo.
- La ficha del niño tiene la tarjeta "Casos de atención" (`CasosNino.tsx`, se oculta
  sin `casos.ver`); la lista de la sesión pinta ⚠ con el código
  (`GET /api/casos/sesion/[sessionId]`); y `calcularGuiaMes.casosAtencion` suma los
  reportes del guía a las marcas viejas.
- Permisos `casos.ver` y `casos.gestionar` (la migración los concede a quien tiene
  `personas.ver`); el ítem del menú pide `casos.ver`. Auditoría:
  `casos.caso_abierto|reporte_sumado|caso_asignado|caso_cerrado`.
- Pruebas: `casos/tests/casos.test.ts` y `casos-integration.test.ts`.

## Cancelación de sesión por el guía (2026-10-14)

Migración `20261014300000_cancelacion_sesion`. Como lo definió el negocio: el guía
**AVISA** que no puede dictar una sesión; quien la **CANCELA** es administración, y
eso cuenta en el control de horas del guía; administración puede **cubrirla con otro
guía**, un cambio TEMPORAL que no afecta las sesiones futuras, solo esa.

- `scheduling_cancelacion` (`application/cancelacion.ts`): PENDIENTE → APROBADA |
  RECHAZADA, un aviso vivo por sesión (índice único parcial). Guarda su COPIA de salón,
  fecha e instante y `session_id` va con `ON DELETE SET NULL`: la regeneración del salón
  es destructiva y el control de horas no puede perder la cancelación.
- `avisarCancelacion` (guía con `asistencia.gestionar`, solo SUS sesiones; con
  `salones.gestionar`, cualquiera), `resolverCancelacion` y `cancelarPorGuia` (las dos
  de administración; la segunda es aviso + aprobación en UNA transacción). Cubrir =
  escribir `scheduling_session.guia_user_id` de ESA sesión, como "Cambiar guía" del modal.
- **APROBADA sin reemplazo = CANCELADA** (`SQL_SESION_CANCELADA`, un solo fragmento que
  usan todos): no se registra (`cerrarSesion`) ni se pasa lista (`marcarAsistencia`
  responde 400; `getSessionInfo` ganó `cancelada`), y no cuenta como dictada en
  `calcularGuiaMes`. Con reemplazo, la sesión es del que cubrió.
- **Control de horas**: `GuiaMes.sesionesCanceladas` (columna
  `reporting_guia_mes.sesiones_canceladas`) = cancelaciones APROBADAS del guía en el mes,
  con o sin reemplazo.
- UI: tarjeta "Cancelación del guía" en el modal de la sesión (`CancelacionSesion.tsx`:
  avisar, y administración aprueba con "¿Quién la cubre?" o rechaza; o cancela de una
  vez) y la bandeja **Sesiones › Cancelaciones** (`/panel/sesiones/cancelaciones`,
  `salones.gestionar`). Endpoints: `GET|POST /api/scheduling/sessions/[sessionId]/cancelacion`,
  `GET /api/scheduling/cancelaciones` y `POST /api/scheduling/cancelaciones/[id]`.
  Auditoría: `scheduling.cancelacion_avisada|aprobada|rechazada`.
- Distinto de la **SUSPENSIÓN**, que decide administración y corre la sesión al final
  del curso regenerando el salón.
- Prueba: `scheduling/tests/cancelacion-integration.test.ts`.

## Gestión Festivos (2026-11-16)

Académica › Sesiones › **Gestión Festivos** (`/panel/sesiones/gestion-festivos`, opciones
`op.sesiones.festivos` —base `salones.gestionar`— y `op.sesiones.festivos_aprobar` —base
`salones.gestionar` + `matriculas.gestionar`—, migración `20261116000000_gestion_festivos`).
Muestra los feriados de los próximos 30/60/90/180 días y, de cada uno, **los salones que no
dictan clase, los cursos que toca y los niños de OTRO país** que se quedan sin ella.

- **Por qué hay niños afectados**: el calendario de feriados es del SALÓN (política de
  feriados). Si el día es feriado en el país del salón, esa clase no se dicta y se corre al
  final del curso (nadie pierde clases); pero un niño colombiano en un salón con calendario
  de Chile no está de feriado y se queda sin clase ese día. Los niños DEL país del festivo
  se cuentan aparte (`propios`): están de feriado y no necesitan nada.
- **Todo se DERIVA** (`scheduling/application/festivos.ts`, `festivosProximos`): feriados
  de `scheduling_holiday`; salón afectado = activo, con ese país en su calendario, con un slot
  SESION en ese día de la semana, el curso ya empezado y con clases por delante, y SIN
  sesión ese día (la generación ya la corrió); niño afectado = matrícula ACTIVA en él, país
  distinto Y sin feriado propio ese día (si su país TAMBIÉN lo tiene, está de feriado y no se
  toca; cuenta con los "propios"); resuelto = ya tiene un `scheduling_agendado` REGULAR ese día. Respeta el alcance
  por país del rol.
- **Aprobar el cambio temporal ES AGENDAR** (regla de cohortes): `aprobarCambioFestivo`
  (`contracts/application/gestion-festivos.ts`) vuelve a comprobar que el feriado existe y que el
  niño es de los afectados (`ninoAfectadoPorFestivo`) y llama a `agendarParaNino`, así que el
  cupo con bloqueo, el choque de horario, el sobrecupo (`op.kids.agendar_sobrecupo`) y la
  auditoría (`scheduling.nino_agendado`, con el motivo) son los de siempre. Solo ese día: el
  salón del niño no cambia y retoma esa clase al final. La reserva guarda el porqué en
  `scheduling_agendado.motivo` ("Festivo CL 2026-12-08: Inmaculada…").
- **Sugerencias** (`sugerenciasFestivo`): las clases regulares de ESE día de su campaña y curso
  (`opcionesAgenda`), ordenadas libres primero, misma lección y hora más cercana; la mejor sale
  "★ Recomendada". Cada una dice su lección (derivada como en el calendario:
  `leccionesDeSesiones`) frente a la que el niño habría tenido (`leccionQueSeSalta`). **"Elegir
  otra campaña, curso o salón"** (`amplio`, exige `op.sesiones.festivos_aprobar`) abre las
  clases de CUALQUIER campaña y curso de ese día —filtros Campaña → Curso → Salón—; solo existe en
  esta pantalla (`sesionesElegibles` ganó `amplio`; el Agendar de la ficha sigue acotado a su
  campaña y curso) y el resumen avisa si el curso no es el del niño o la lección es distinta.
- **"No hay clases" se EXPLICA (2026-11-17)**: el 8-dic es feriado en Chile Y en Colombia, que son
  los dos calendarios de TODOS los salones activos, así que no existe ninguna clase a la que pasar
  al niño y la lista salía vacía —con los filtros Campaña/Curso/Salón sin opciones— sin decir por
  qué. `sugerenciasFestivo` devuelve un `diagnostico` (`fechaPasada`, `calendariosActivos`,
  `calendariosConFeriado`) y la pantalla dice el motivo ("ningún salón activo dicta clase: es
  feriado en Chile y Colombia…"); los filtros solo aparecen si hay clases que filtrar. Y
  `festivosProximos` ya no cuenta como afectado al niño cuya clase del día YA empezó (el feriado de
  hoy a las 17:00 deja de listarse a las 17:01). Cubrir un día así exigiría una sesión extra en un
  calendario sin feriado (EC/PE no tienen salones hoy).
- **Vale para CL, CO, EC y PE** (el código no nombra ningún país: compara el del festivo, el del calendario del salón y el del niño). Guía para coordinación: `docs/operacion/gestion-festivos.md`.
- Rutas: `GET /api/scheduling/festivos?dias=`, `GET …/festivos/sugerencias` y
  `POST …/festivos/aprobar`. Prueba: `contracts/tests/gestion-festivos-integration.test.ts`.
- **No hace** (decisiones abiertas): avisar a la familia por WhatsApp, descartar a un niño
  ("no se le cambia") —quien no se resuelve sigue pendiente hasta que pase la fecha— ni mirar
  el caso contrario (el niño de un país con feriado en un salón de otro calendario, que ese día
  SÍ tiene clase y puede faltar justificado).

## Feriados propios (2026-11-18)

Académica › Sesiones › **Feriados** (`/panel/sesiones/feriados`, antes "En construcción"; guía:
`docs/operacion/feriados-propios.md`). Opciones `op.sesiones.feriados` (ver) y
`op.sesiones.feriados_crear` (crear/quitar/regenerar, base `salones.gestionar`, migración
`20261118000000_feriados_propios`). Muestra los feriados del **mes** (abre en el corriente, con
flechas) con la **bandera** de cada país, y deja agregar feriados PROPIOS: una fecha futura, **nombre
obligatorio** y uno o varios países (CL, CO, EC, PE). Vale solo para esa fecha y ese año.

- **Una fila más de `scheduling_holiday`** con fuente `MANUAL` (sin tabla nueva): la generación, el
  calendario y **Gestión Festivos** lo leen igual que a los de código. `upsertHolidays` ya NO pisa una
  fila `MANUAL` (antes un feriado de código en la misma fecha le cambiaba nombre y fuente). Crear un
  feriado donde el país ya tiene uno no lo pisa: ese país se omite.
- **Regla de las sesiones** (la de siempre): los salones con ese país en su calendario no dictan ese día
  y la sesión se AGREGA AL FINAL (total conservado, `final_curso` intacto); la lección sale del puesto
  entre las clases dictadas, así que la que tocaba ese día la dicta la siguiente para TODOS los niños
  del salón (los de Colombia y los de Ecuador). Los niños de un país NO cubierto en un salón cubierto
  quedan en Gestión Festivos; los del país del feriado, o de un país que también lo tiene, no.
- **Solo se ajusta lo FUTURO** (`planDeFuturas` / `aplicarPlanFuturasTx` en `gestion-salones.ts`): compara
  el calendario que le toca al salón (`filasDeSesiones`, que ahora acepta un `AjusteFeriados` hipotético
  para el previo) con sus sesiones futuras generadas, borra las que sobran, renumera y agrega las que
  faltan. **NO usa `generarSesionesTx`**: ese borra y recrea TODO el salón, y con el curso en marcha se
  llevaría las sesiones pasadas y su asistencia (ON DELETE CASCADE). Una sesión futura con asistencia o
  cierre que el cambio quitaría BLOQUEA ese salón. Trampa: `UNIQUE (slot_id, numero)` se comprueba fila
  por fila, así que `renumerarSesiones` aparta primero los números a un rango libre (+1.000.000).
- **El final del curso no puede pasar del contrato** (decisión del negocio): el previo compara la nueva
  última sesión de cada salón con el `final_contrato` de sus niños con matrícula ACTIVA. Si pasara, el
  feriado se GUARDA y rige para los demás salones, pero ese salón NO se toca: queda **PENDIENTE** con los
  niños y sus fechas a la vista. Coordinación decide (p. ej. ampliar esos contratos) y pulsa
  **Regenerar** (`regenerarSalonPendiente`, que vuelve a comprobar). **Lo pendiente se DERIVA**
  (`salonesPendientesDeFeriados`: calendario que le toca contra el que tiene): no hay tabla.
- **Quitar** solo los propios (`MANUAL`) y de fecha futura, por el mismo previo y la misma regeneración
  (la sesión agregada al final desaparece); editar = quitar y crear. La fecha de hoy no vale (`> hoy`,
  reloj de Bogotá). Alcance por país del rol: solo gestiona feriados de sus países.
- **Banderas** (`src/ui/Bandera.tsx`, SVG en línea para CL/CO/EC/PE): los emojis 🇨🇱 no se dibujan en
  Windows (salen las letras). Sirve para reutilizarlas en otras pantallas.
- Rutas: `GET|POST|DELETE /api/scheduling/feriados`, `POST …/feriados/previo` y
  `POST …/feriados/salon/[id]`. Auditoría `scheduling.feriado_propio_creado|quitado` y
  `scheduling.salon_calendario_ajustado`. Núcleo: `scheduling/application/feriados-propios.ts`.
- Prueba: `contracts/tests/feriados-propios-integration.test.ts` (usa un DOMINGO, que ningún salón real
  dicta, para no mover datos de otros): previo, conflicto de contrato, lo pasado conserva sus ids,
  total conservado, numeración 1..N, pendiente derivado, regenerar tras ampliar el contrato y quitar.
- **Corregido el 2026-12-07** (ver "Suspensiones"): `suspenderDia` y `regenerarSesiones` borraban y
  recreaban todo el salón —también lo dictado, con su asistencia en cascada—. Ahora suspender usa este
  mismo plan de futuras, y regenerar lo usa en cuanto el salón tiene una sesión con asistencia o cerrada
  (sin nada dictado sigue recreando todo).

## Suspensiones (2026-12-07)

Académica › Sesiones › **Suspensiones** (`/panel/sesiones/suspensiones`; antes "En construcción"), como
"Suspende Sesión" de MOSAICO. Núcleo en `scheduling/application/suspensiones.ts`; migración
`20261207000000_suspensiones` (`scheduling_suspension.creado_por` y `.pasada`, y dos opciones).

- **Qué hace**: suspender un día de un salón = ese día no se dicta y la sesión se corre AL FINAL del curso
  para todos sus niños (total conservado, `final_curso` intacto, regla 1). La fecha queda en
  `scheduling_suspension` y la generación la descuenta como un feriado del salón; la lección que no se
  dio pasa sola a la clase siguiente (se deriva del puesto).
- **Solo lo FUTURO**: usa `planDeFuturas` (el de Feriados propios). Antes `suspenderDia` regeneraba el
  salón entero y se llevaba en silencio la asistencia de lo ya dictado (ON DELETE CASCADE). Lo dictado
  conserva id, asistencia y cierre. Si la clase no se puede correr porque el final cae en el pasado
  (curso terminado, salón dormido), se BLOQUEA: no se crean clases hacia atrás.
- **Pantalla**: filtros Campaña, Curso, Salón (con horario), Guía (efectivo de la sesión), Fecha y
  "Hasta" opcional (máx. 93 días) → lista de clases del HORARIO para marcar → **previo por salón**
  (`POST /api/scheduling/suspensiones/previo`: lo que se quita, lo que se agrega al final, el nuevo fin,
  los niños y el porqué de un bloqueo) → motivo (5–300) y confirmar (`POST /api/scheduling/suspensiones`).
  Cada salón va en su propia transacción y se reevalúa con las sesiones BLOQUEADAS (el guía pudo pasar
  lista entretanto): si uno falla, los demás siguen y el resultado lo dice por salón. Abajo, las
  **registradas** (con CSV) y **▶ Reactivar** las que todavía no llegan
  (`POST …/suspensiones/[id]/reactivar`: la fecha vuelve y se quita la agregada al final; una fecha
  pasada no se reactiva → sesión extra).
- **Contrato**: el previo nombra a los niños que con el fin ACTUAL terminaban y con el nuevo ya no (su
  `final_contrato` vence en medio). Ese salón solo se suspende marcando "Entiendo… y suspendo igual"
  (`aceptarConflictos`); sin marcarlo no se toca. No deja pendientes (a diferencia de Feriados propios).
- **Clases PASADAS que no se dictaron**: solo con `op.sesiones.suspender_pasadas` (nace SOLO para
  superadmin y admin, `OPCIONES_SOLO_ADMIN`) y solo sin asistencia, sin cierre y sin repetición pedida.
  Se borra esa sesión (copia en la auditoría: id, fecha, hora y guía), se agrega una al final y se
  renumera también lo pasado (si no, chocaría `UNIQUE (slot_id, numero)`). La suspensión queda `pasada`.
- **"Suspender este día" del calendario** (salón y modal de la agenda) usa el MISMO camino
  (`suspenderDia` en `suspensiones.ts`); con conflicto de contrato responde 409 y manda a esta pantalla.
- Permisos: ver = `salones.gestionar` + `op.sesiones.suspensiones`; suspender/reactivar =
  `op.sesiones.suspender` (a quien gestiona salones); pasadas = `op.sesiones.suspender_pasadas`.
  Alcance por país del salón. Auditoría `scheduling.dia_suspendido` (con quita/agrega, fin antes/después,
  conflictos aceptados y pasadas borradas) y `scheduling.suspension_reactivada`.
- Prueba: `scheduling/tests/suspensiones-integration.test.ts` (salón de DOMINGO a caballo de hoy).

## Resesos (2026-12-22)

Académica › Sesiones › Suspensiones › pestaña **🏖 Resesos** (misma pantalla, mismos filtros: campaña, curso, salón,
guía, Desde/Hasta). Un receso es una SUSPENSIÓN de clases con NOMBRE (**referencia**, obligatoria, 3–80) que además
**corre el final del contrato** de los niños de esos salones **los días del rango, inclusive** (Desde 22 – Hasta 28 dic
= 7; sin Hasta = 1; máx. 93). Núcleo: `contracts/application/receso.ts` (`previoReceso`, `crearReceso`,
`resesosRegistrados`), migración `20261222000000_resesos` (`contracts_receso` con el resultado por salón y
`contracts_receso_contrato` con fecha anterior/nueva o el error de cada contrato).

- Las clases se suspenden con el MISMO `suspenderSesiones` (solo lo futuro, corre la sesión al final, motivo
  `Receso «ref»: motivo`; `aceptarConflictos` va en true porque esta misma extensión resuelve ese conflicto).
- A los niños con matrícula **ACTIVA** y contrato **APROBADO** de cada salón que SÍ se suspendió se les aplica
  `extenderContrato` (el camino de la ficha: LGS PRIMERO si el contrato viene de LGS). Un salón bloqueado no toca a
  sus niños; las reservas sin aprobar no se tocan.
- **No es atómico de punta a punta** (cada salón y cada contrato su transacción; LGS no participa): lo que falle sale en el
  resultado y se repara desde la ficha (Extender vigencia). Repetir el receso NO duplica la extensión (la fecha ya
  está suspendida). **No hay "reactivar receso"**: la suspensión se reactiva sola desde Suspensiones, pero el contrato
  ya corrido NO vuelve (habría que extender/acortar a mano).
- Opciones `op.sesiones.resesos` (ver, base `salones.gestionar`) y `op.sesiones.resesos_crear` (bases
  `salones.gestionar` + `contratos.gestionar`). Rutas `GET|POST /api/scheduling/resesos` y `POST …/resesos/previo`.
  Auditoría `contracts.receso_creado`. Prueba: `contracts/tests/receso-integration.test.ts` (salón de DOMINGO).

## Material Guía (2026-11-17)

Mantenimiento Académico › **Material Guía** (`/panel/mantenimiento-cursos/material-guia`,
opciones `op.mant.material_guia` —ver, base `catalogo.ver`— y `op.mant.material_guia_subir`
—subir/quitar, base `catalogo.gestionar`—, migración `20261117000000_material_guia`): lo que
el GUÍA abre desde los botones **Material** y **Recursos** del panel de la sesión, por LECCIÓN
del catálogo Curso. Decisiones del negocio (grill-me, 2026-11-17): los PPTX se ven con sus
**animaciones y sonido** (convertirlos a PDF las perdería); el video se SUBE (mp4 hasta 80 MB) o
se enlaza; el botón muestra SOLO la lección de esa sesión; lo viejo de `material_guia`/`recursos`
del catálogo dejó de leerse (el material se carga de cero); la carga es una lección a la vez, con
varios archivos. Guía para quien carga: `docs/operacion/material-guia.md`.

- **Tabla `catalog_material_guia`**: UN ítem por fila, colgada de `catalog_curso` (la lección,
  CASCADE): `tab` MATERIAL|RECURSO, `tipo` PPT|PDF|IMAGEN|VIDEO|ENLACE, `titulo`, `orden` y
  `file_id` (archivo de `files`) O `enlace` —nunca los dos—; los CHECK de la base fijan qué
  tipo va en qué pestaña. **Material** admite PPT/PPTX/PPS/PPSX y PDF; **Recursos**, JPG/PNG/WebP,
  mp4 y enlaces http(s). Tope 80 MB por archivo (`TAMANO_MAXIMO_MATERIAL_GUIA`), con política
  PROPIA de `files` (`MIMES_MATERIAL_GUIA`) para no ampliar la lista global.
- **El tipo lo decide el CONTENIDO** (`detectarArchivoGuia`, `domain/material-guia.ts`, con
  pruebas): extensión Y firma de los primeros bytes (PDF `%PDF`, PPTX = ZIP, PPT = OLE2, mp4 =
  `ftyp`…): un .pdf renombrado o un .pptx sin firma no entra, y una imagen no entra en Material.
  Las imágenes pasan por `sharp` como en todo `files` (a WebP, 1600 px). Quitar un ítem suelta su
  archivo DESPUÉS de borrar la fila; borrar una LECCIÓN suelta los de todo su material
  (`eliminarCursoReferencia` → `archivosDeMaterialDeLeccion`/`soltarArchivos`).
- **De la sesión a su lección**: `SQL_SECUENCIA_LECCIONES` ganó la columna `id` y `getSessionInfo`
  devuelve `leccionRefId` (la fila del catálogo de la lección derivada). Una sesión sin lección
  (refuerzo, evento, Welcome) dice que no hay material.
- **Pantalla de carga**: Curso → Nivel → Lección → pestañas Material | Recursos; lista con Ver,
  ▲▼ (renumera 1..N), ✏️ título y Quitar; "Agregar" con varios archivos o un enlace y título.
  Si un archivo falla, los demás se guardan y se informa (`errores`).
- **Visor** (`src/ui/VisorMaterialGuia.tsx`, lo usan Mantenimiento y la sesión): PDF en el visor
  del navegador; imagen ampliada; video con barra (rangos, `respuestaConRango`); enlace en una
  ventana nueva; con "Pantalla completa". **PPT/PPTX = Office para la web**
  (`view.officeapps.live.com/op/embed.aspx?src=…`), que respeta animaciones y sonido. Microsoft baja el
  archivo desde una URL PÚBLICA, así que se le da un **enlace temporal firmado**
  (`GET /api/material-guia/t/<token>/<id>/presentacion.pptx`, SIN sesión; token = HMAC con
  `AUTH_JWT_SECRET` de ítem + vencimiento, **60 min**, solo sirve presentaciones y todo fallo es
  404). La URL pública sale de `origenPublico` (no de `nextUrl.origin`) y la extensión va en la
  ruta porque Office decide el tipo por ella. Respaldo: "ábrela en PowerPoint" (descarga). Es
  material curricular, no datos de menores (regla 9). **Pendiente de medir**: el tope de tamaño del
  visor de Microsoft para PPTX (se creía cerca de 10 MB; los PPT típicos del negocio pesan menos):
  si uno no abre, el aviso y la descarga son el camino.
- **Rutas**: `GET|POST /api/catalog/material-guia` (listar por `cursoId`+`tab`; subir multipart),
  `PATCH|DELETE …/[id]`, `GET …/[id]/archivo[?descargar=1]` (con sesión; en línea salvo la
  presentación; `next.config.ts` abre SAMEORIGIN solo para esta ruta) y `GET …/[id]/office`. Ver =
  `catalogo.ver` + (`op.mant.material_guia` o `op.calendario.contenido`, que es la del botón de la
  sesión: el guía las tiene); subir/quitar = `catalogo.gestionar` + `op.mant.material_guia_subir`.
  Auditoría `catalog.material_guia_subido|editado|eliminado`.
- Pruebas: `catalog/tests/material-guia.test.ts` (tipos, enlaces, token) y
  `material-guia-integration.test.ts` (pestañas, doble ítem, orden, soltar archivos, borrar la
  lección).

## Colisiones de guías (2026-10-13)

Pestaña **Colisiones** en la ficha de campaña (`ColisionesCampania.tsx`,
`GET /api/scheduling/campaigns/[id]/colisiones` → `colisionesDeCampania`,
`salones.gestionar`): un mismo guía con dos salones cuyas sesiones FUTURAS se
pisan, con el guía EFECTIVO de cada sesión. Basta con que uno de los dos salones
sea de la campaña (el choque con otra campaña también cuenta). Dice si los dos son
del **mismo curso**: el negocio decidirá si en ese caso el guía puede dictarlos
juntos; entre cursos distintos no. Solo informa: no bloquea ni cambia nada.

## Migración de AGOSTO2026 (2026-10-13)

Los niños de la campaña de agosto entraron con el curso ya andando (empezó el
17-ago). Se cargaron con un script de una sola vez (no está en el repo) que
replica la integración de LGS: por cada `KIDS_INSCRIPCIONES` de LGS con salón de
agosto, titular y niño desde `PEOPLE` (docTipo "CC", ref `contrato#numeroId`),
**fecha de inicio = `inicioContrato` de LGS**, `crearReservaBeneficiario` +
`aprobarContrato({ enviarPerfil: false })` como `sistema-lgs`, y en LGS la
inscripción quedó `enviadoAKids`/`aprobadoEnKids` con usuario y clave inicial (lo
que hace su `matricularKids`). Resultado: **50 niños APROBADOS con cuenta** (sin
copia en la bóveda: el script corrió sin la llave; la tendrán al elegir su clave
con el enlace de perfil). Alonso Ruiz pasó a Junior Salón 05 (9 años a su fecha de
inicio). Se activaron Junior 02, Junior 11, Youngster 11 y Youngster 12 (sin guía).
**Pendientes**: los enlaces de perfil no se mandaron (decisión del negocio: "se
enviarán después", con "Enviar enlace sin Welcome"); 18 niños del CSV no tenían
inscripción en LGS (6 de salones que se suman después, 2 devueltos/retractados que
quedan solo en LGS, y 10 por revisar en LGS).

## Creación de perfil del niño (2026-10-10)

Migración `20261010000000_perfil_nino`. Réplica del `/nuevo-usuario` de LGS, que
**a los niños de KIDS no les manda nada** (LGS solo le muestra al administrador
la clave inicial en una alerta y deja "el WhatsApp lo maneja KIDS2026").

- **YA NO SE ENVÍA AL APROBAR (2026-11-30, decisión del negocio)**: ninguna aprobación —ni la de LGS ni
  la del panel— manda el WhatsApp; `aprobarContrato` solo lo hace con `enviarPerfil: true`, que nadie pasa.
  Lo envía Servicio desde KIDS: Usuarios Nuevos › Reservas confirmadas, Usuarios sin perfil creado o la
  ficha. Lo que sigue describe cómo era el envío AL APROBAR (el mensaje y el enlace son los mismos).
- **Al APROBAR el contrato** (`aprobarContrato`, por los DOS caminos: panel y
  LGS), si el niño no tiene perfil, KIDS le manda al **APODERADO** por WhatsApp
  (plantilla `creacion-perfil-kids`, marcador `{{enlace}}`) el enlace
  `/crear-perfil/<token>`. Su texto es la bienvenida que definió el negocio
  (migración `20261016200000`, con `{{apoderado}}`, `{{nombre}}` y `{{enlace}}`). LGS
  NO manda su propio mensaje: al aprobar pide la aprobación a KIDS y el WhatsApp sale
  de aquí, así que la plantilla vive SOLO en KIDS (una copia en LGS mandaría dos). Va FUERA de la transacción y **no puede tumbar el alta**
  (`enviarCreacionPerfilSinFallar`): lo que falle viaja en `perfil` de la
  respuesta y en la auditoría, y se reenvía desde la ficha.
- **El enlace** (`contracts_enlace_perfil`, `domain/enlace-perfil.ts`): token de 32
  bytes, de la base solo sale el HASH, **un solo uso**, UNO vivo por niño
  (reenviar revoca el anterior), y **no vence** (decisión del negocio; el uso único
  lo cierra). Diferencias con LGS, cuyo enlace es el id del registro, sin token ni
  uso único, y que guarda la clave en texto plano.
- **`{{enlace}}` es tan secreto como `{{clave}}`**: con él se fija la clave del niño.
  Se envía AL MOMENTO (sin cola), el historial lo guarda como "(enlace personal)",
  una falla no se reintenta sola y una plantilla con `{{enlace}}` no va en envío
  masivo (`usaClave` mira los dos, `MARCADORES_SECRETOS`).
- **La página** (`/crear-perfil/[token]`, pública; API `GET|POST /api/public/perfil`,
  `Cache-Control: no-store`): el niño ve su **usuario**, elige su **clave** (**8+
  caracteres, letras y números** — `problemaClaveNino`, más corta que la de la
  plataforma, que es de 10), escribe "Cuéntanos sobre ti" y hobbies, confirma su
  fecha de nacimiento, sube su **foto** (la MISMA `student_foto` de `/mi-panel`) y
  **elige su Welcome, obligatorio**: sin Welcome programado no se puede terminar
  (el negocio los programa con anticipación). Solo ve los que le sirven, con la
  regla de `sqlElegible` y SU nivel (el del panel del alumno).
  **Sin Welcome con cupo (2026-10-19, migración `20261019000000`)**: si no le sirve
  NINGUNO o están todos llenos, la página muestra la casilla "Sin disponibilidad de
  Welcome: consultaré a Servicio", que omite la obligación (`sinWelcomeDisponible`).
  El servidor la rechaza (409) si en realidad hay uno con cupo. Queda en
  `contracts_enlace_perfil.sin_welcome_disponible` y el niño sale en Servicio ›
  Welcome › Pendientes de agendar con el motivo `SIN_DISPONIBILIDAD`.
- **Todo junto o nada** (`completarPerfilNino`): clave (`fijarClaveNinoTx`: hash +
  copia en la bóveda + "cambiar clave al entrar" APAGADO + sesiones revocadas),
  perfil (`people_person.sobre_ti|hobbies|perfil_completado_en`), reserva del
  Welcome y enlace USADO, en una transacción que BLOQUEA la fila del enlace. La foto
  se sube antes y se suelta si la transacción falla.
- **Ficha del niño**: tarjeta "Perfil y Welcome" (`PerfilWelcome.tsx`, `GET
/api/contracts/ninos/[childPersonId]/perfil`, `personas.ver`) y **"🔗 Reenviar
  enlace de perfil"** (POST, `mensajes.enviar`), con alcance por país.
- Auditoría: `notifications.enlace_perfil_enviado|fallido`,
  `contracts.perfil_completado`. Pruebas: `perfil-nino-integration.test.ts`,
  `enlace-perfil.test.ts` y `mensajes.test.ts`.
- **Si después cambia su clave** desde el panel, rige la política de la plataforma
  (10 caracteres): la regla de 8 es solo la de la creación del perfil.
- **Enlace SIN Welcome (2026-10-13, migración `20261013000000`)**: para quien entra
  con el curso ya andando (no hay Welcome que agendar: es antes del inicio).
  `contracts_enlace_perfil.exige_welcome`; la ficha tiene DOS botones, "🔗 Enviar
  enlace de perfil" y "🔗 Enviar enlace sin Welcome", y este usa la plantilla
  `creacion-perfil-kids-sin-welcome`, que no lo menciona (texto del negocio desde la
  migración `20261016300000`: crear perfil y clave, con `{{apoderado}}`, `{{nombre}}`
  y `{{enlace}}`). La página no muestra la
  elección y `completarPerfilNino` no reserva nada.
- **Aprobar SIN WhatsApp**: `aprobarContrato({ enviarPerfil: false })` (migraciones;
  el enlace se manda después desde la ficha). Por defecto sí se envía.

## Aviso de la pantalla de login (2026-08-26)

- Imagen que administración CAMBIA y PRENDE/APAGA sin despliegue (`/panel/aviso-login`,
  `menu.aviso_login`). Replica el banner de MOSAICO2026 y LGS2026 con dos diferencias:
  la imagen NO se guarda en base64 en la tabla de configuración (va por `files`,
  entidad `login_aviso`, con validación de MIME y tope de 10 MB), y el interruptor sí
  vive en `platform_config` (clave/valor, migración `20260826000001`) porque es un
  ajuste, no un archivo.
- La ruta pública `GET /api/public/login-aviso` resuelve ELLA MISMA cuál es el aviso
  vigente y **no acepta un id de archivo**: si lo aceptara, cualquiera podría pedir
  archivos privados de menores sin sesión. Apagarlo deja de EXPONER la imagen, no
  solo de mostrarla.
- **Carrusel (2026-10-30)**: hasta 3 avisos (igual que LGS y MOSAICO). Cada uno se
  agrega, quita (sin tocar los demás), ordena, prende/apaga y programa con fechas
  `desde`/`hasta` opcionales (inclusive, hora Bogotá). Lista en
  `platform_config.login_avisos` (JSON `{id, fileId, nombre, activo, orden, desde,
hasta}`), interruptor general en `login_aviso_activo`; cada imagen es un archivo de
  `files` con entidad `login_aviso` y `entidad_id` = id del aviso. La ruta pública de
  la imagen recibe `?id=` del **aviso** (nunca de archivo) y solo responde si ese aviso
  está vigente. Sin `login_avisos` guardado, la imagen única de antes (arte
  `aviso_login`, entidad_id `GLOBAL`) se presenta como el aviso 1. Panel:
  `GET/PATCH/POST/DELETE /api/catalog/aviso-login`; login: [AvisosLogin](src/app/login/AvisosLogin.tsx).
  Prueba: `catalog/tests/aviso-login-integration.test.ts`.

## Ticker (2026-12-23)

Texto que se desplaza bajo el encabezado, como el de LGS y MOSAICO: barra oscura con la insignia "📢 LGS" y el
mensaje en el color elegido (se detiene con el cursor; con "reducir movimiento" queda quieto). Se ve en `/mi-panel`
(bajo la barra de secciones) y en `/panel` (bajo el buscador). Se configura en **Administración › Avisos de login ›
pestaña 📢 Ticker** (misma pantalla, MISMA opción `op.admin.aviso_login`: no hay migración de permisos).

- Un solo mensaje (máx. **1000** caracteres), color `#RRGGBB` (por defecto blanco) y interruptor. **Reemplazar** o
  **Agregar al final** (une con `✦`). Vive en `platform_config` (`ticker_texto|color|activo`); núcleo
  `catalog/application/ticker.ts`; auditoría `catalog.ticker_guardado`.
- `GET /api/ticker` (cualquier usuario con sesión, sin caché) entrega el vigente o `null`; `GET|PUT|DELETE
/api/catalog/ticker` es la administración (ver = `catalogo.ver`, escribir = `catalogo.gestionar` +
  `op.admin.aviso_login`). Componente `src/ui/Ticker.tsx` (`Ticker` consulta cada 5 min; `BarraTicker` es la barra,
  también la vista previa del editor). No se muestra en el login (allí van las imágenes).
- Prueba: `catalog/tests/ticker-integration.test.ts`.

## Pendientes conocidos

- **Acceso a la base de producción desde desarrollo**: `lgs-db` es un clúster
  COMPARTIDO con LGS. Para operar se agrega la IP (`doctl databases firewalls
append`), se conecta con el usuario PROPIO de KIDS (`kids2026_app`, nunca el
  administrador del clúster) y se quita la regla al terminar. Así se hizo el
  2026-10-05 (regla `51bc08e0…`, quitada) y el 2026-10-07 (`c2230e06…`, quitada). La
  regla ajena `38e66e06…` con la IP de desarrollo, que no había creado KIDS, ya no
  existe el 2026-10-07: alguien la quitó. No contar con que haya una abierta.
- **Endurecer la auth de servicio del intake de API-key a HMAC** (integridad +
  anti-replay + el secreto no viaja): alinear con el `crm-bridge` de MOSAICO.
  No urgente sobre HTTPS con rotación de clave.
- **Guía y sala de Zoom para los salones de OCTUBRE2026**: al 2026-10-05 solo JUNIOR
  01 y JUNIOR 11 tienen guía; los otros 10 siguen sin guía ni `meeting_url`. El
  programa arranca el **2026-10-19**; sin enlace, el botón "Entrar a clase" del niño
  no lleva a ninguna parte, y el enlace se HEREDA del guía asignado.
- **Las reservas de LGS se aprueban desde LGS, no desde KIDS** (ver "Estado de
  la conexión"). La primera (`02-10764-26#121290`) ya hizo el ciclo completo
  (2026-09-30): LGS la aprobó, el niño tiene usuario y la puerta académica lo
  devuelve ACTIVO. La integración está encendida y en uso.
- Procedimiento operativo para cuando el desfase CL–CO sea de 2 h (verano
  austral): el negocio lo definirá más adelante.
- Remoto GitHub `origin` = plataformalgsdigital-tech/lgskids. **CI activo**
  (`.github/workflows/ci.yml`: lint, tipos, pruebas CON integración contra un
  Postgres de servicio, arquitectura y build). Falta definir protección de `main`
  —hoy se empuja directo—.
  **Ramas (2026-09-21)**: se trabaja en `main`. `feature/bootstrap-platform` está
  sincronizada con su remota y TODO su contenido ya está en `main`: se puede borrar.
  **PRs de Dependabot abiertos, SIN mezclar a propósito** — cada uno pide revisión:
  - **#11** "dependencias-menores" (era el #10; Dependabot lo rehízo al empujar a
    `main`, así que el número cambia): sube Next 16.3.5, React 19.3, Zod 4.6,
    Prisma 7.10 y más. Probar con `verify` completo antes de mezclar.
  - #5 TypeScript 5.9.3 → 6.0.3: CI verde, pero ver la advertencia de Versiones (TS 7
    rompe Next/ESLint/depcruise); confirmar a mano antes de subir de versión mayor.
  - #1 setup-node 7, #2 checkout 7, #3 pnpm/action-setup 6: CI en ROJO; no mezclar
    hasta ver por qué fallan.
    Al empujar a `main`, Dependabot rebasa sus PRs solo; si choca con `pnpm-lock.yaml`,
    pedirle `@dependabot rebase`.
- Docker Desktop SÍ está instalado; `docker compose -f infra/docker/...` levanta
  Postgres local.
- **Escopar el registro de intentos de quiz al salón del guía**: `POST
/api/assessment/attempts` valida `evaluaciones.gestionar` pero NO que el niño
  pertenezca a un salón del guía (a diferencia de asistencia, que ya lo hace vía
  `verificarAccesoGuia`). El intento no lleva sesión/salón, así que hay que
  derivar la matrícula ACTIVA del niño y comparar `guia_user_id` con el actor
  cuando este no tenga `salones.gestionar`.
- **El enlace de `/nuevo-guia` NO fija contraseña**, y fue a propósito: un enlace
  que fija clave es, en la práctica, un enlace de recuperación. Desde 2026-09-21
  la clave se RESTABLECE desde el panel de usuarios (ver "Cuentas de usuario").
- **Respaldar `PASSWORD_VAULT_KEY` FUERA de DigitalOcean**: ya está generada y
  puesta en la app (2026-09-24), pero hoy su única copia vive en el spec cifrado.
  Si se pierde, las copias de las claves quedan ilegibles —las cuentas siguen
  entrando, porque el login usa el hash— y no hay script de recifrado.
- **La renovación por la puerta de LGS todavía no funciona**: desde 2026-09-22 un
  niño que vuelve se renueva con un contrato nuevo en Contratos y al aprobarlo
  recupera su cuenta, pero `crearReservaBeneficiario` (intake y `/panel/reservas`)
  crea SIEMPRE personas nuevas y rechaza el documento de un niño que ya existe
  (`exigirDocLibre`). Falta que la reserva reutilice a la persona existente
  (titular, apoderado y niño) en vez de rechazarla.
- **Arte de ORIGEN fuera del repositorio**: `arte/personajes-fuente/` (~34 MB) e
  `imagenes/` (~96 MB) están en `.gitignore` — git carga los binarios para siempre.
  Se conservan en disco; si se necesitan versionados, van a Drive o a Git LFS. Lo
  que SÍ está versionado es lo derivado que la app sirve (`public/personajes/`,
  `wp-theme/.../assets/`). Igual `Audios/`, `Libros/` y `Videos/`.
  **Trampa ya pagada (2026-09-21)**: esas reglas van ANCLADAS a la raíz (`/Videos/`).
  Sin la barra inicial valen para cualquier carpeta con ese nombre y, como en Windows
  git ignora mayúsculas (`core.ignorecase`), `Videos/` se comía
  `src/app/api/.../videos/` e `imagenes/` cualquier archivo nuevo de
  `src/app/panel/mantenimiento-cursos/imagenes/`: código que nunca se habría subido.
  Al sumar una regla, comprobar con `git check-ignore -v <ruta de código>`.
- **Hotspots del MAPA de YOUNGSTER** sin cargar: la pantalla "Avance" dibuja el mapa
  sin marcadores hasta que se marquen en `/panel/mantenimiento-cursos/mapa`.
- **Material del alumno por cargar** (2026-09-21): solo JUNIOR·ROOKIE tiene libro,
  PDF y sus 12 videos, y únicamente en la base LOCAL. **Producción ya existe
  (2026-09-24) y está VACÍA de material**: hay que subirlo por las pantallas de
  Mantenimiento Académico, empezando por el libro de Rookie. Ese libro es una conversión HECHA AQUÍ del CON_PASSPORT de diseño (los 12 videos
  cambiados por `videos/<página>-<n>.mp4`), no una entrega de diseño: **diseño tiene que
  exportar así** los próximos (guía en `docs/operacion/libro-interactivo-videos.md`).
  Faltan los otros 4 niveles de Junior y los 5 de Youngster; se suben por Material del
  alumno y Videos del libro, sin tocar código. Los originales están en
  `Libros/<Curso>/<Nivel>/` (ignorado por git).
- **El libro cargado el 2026-09-23 trae los videos DENTRO otra vez**: pesa **71,4 MB**
  (`LGS_Kids_JUNIOR_Rookie_CON_PASSPORT.html`) contra los 22,6 MB de la versión con
  videos aparte. Trae bien el permiso del guía, pero deshace lo de "Videos del libro":
  el niño vuelve a bajar los 12 videos antes de la página 1 y los que ya se subieron
  comprimidos quedan sin usar. Hay que pedirle a diseño que exporte con
  `videos/<página>-<n>.mp4` (guía en `docs/operacion/libro-interactivo-videos.md`) y
  volver a cargarlo.
- **El LIBRO ya se guarda en el servidor (2026-11-06)**, como REGISTRO y no como
  progresión (ver "Proyectos del libro"): la medalla sigue saliendo del cuestionario que
  registra el guía. Los cuatro libros "…_Interactivo_Proyectos.html" ya están cargados en
  producción (2026-11-07). Las evaluaciones y juegos que se ven en "Mis alumnos" son lo
  que REPORTÓ el navegador: referencia para el guía, no calificación.
- **Proyectos del libro de YOUNGSTER sin integrar** (2026-11-10): la revisión del guía
  (`proyectos-libro.ts`) está hecha para los libros de JUNIOR: claves `lgs-<nivel>-*` y
  `UNIDADES_PROYECTO = [1..4]`. El de YOUNGSTER·Elite usa `lgs-youngster-elite-*` y
  tiene CINCO proyectos (su guía, `Libros/Youngster/Elite/Elite_Guia_de_Uso_y_Verificacion.md`),
  así que sus entregas no llegan al guía hasta adaptar claves y unidades por curso·nivel.
- **Derechos de las canciones**: los videos de los libros son descargas de YouTube de
  terceros (Planet Pop, LARVA KIDS, ABCmouse, Lingokids, CoComelon, The Singing Walrus…).
  Subirlos a la plataforma es redistribuirlos: confirmar permiso o sustituirlos.
- **El libro de Rookie muestra las respuestas al niño**: trae un desplegable
  "Respuestas y pistas para el docente" dentro del mismo HTML. Es contenido de diseño,
  no de la plataforma, que sirve el archivo tal cual.
- **Almacenamiento**: en producción ya es Spaces (`lgs-kids`), y todo sale por las
  rutas AUTENTICADAS de la plataforma —nada de CDN público ni URL firmadas, que es
  lo que manda la regla 9 con datos de menores—. Queda por revisar si conviene
  servir el MATERIAL (libros de ~23 MB, arte) desde el CDN con URL firmada, sin
  perder la caja del libro (la CSP va en la respuesta y el iframe mantiene su
  `sandbox`). Y los videos se leen ENTEROS para responder un rango: con Spaces eso
  es una descarga completa por cada salto del reproductor — conviene pedir solo el
  tramo (`Range` hacia S3). Los temporales de compresión van a `os.tmpdir()` y se
  borran siempre; el contenedor necesita ahí unos cientos de MB libres.
- Restos en Hostinger: el título del sitio WordPress sigue siendo
  "lgskidsplataforma", el `/index.html` viejo sigue alcanzable y quedó el tema
  duplicado `lgs-kids-landing-old-6a8f390177c2e`.
- `prisma/schema.prisma` va DETRÁS de la base: las tablas desde `catalog_curso`
  (agosto) se crearon con SQL a mano en `prisma/migrations/` y no se reflejaron en
  el schema. `migrate deploy` funciona igual; **no correr `migrate dev`**, que
  diffea contra el schema y querría borrarlas.

<!-- BEGIN:nextjs-agent-rules -->

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->
