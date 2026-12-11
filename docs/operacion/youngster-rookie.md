# YOUNGSTER Rookie — mejoras del libro (2026-12-10)

Revisado y autorizado el 2026-12-10: Pop Quiz y Level Up salen como propuesta. El código va a producción; el libro se sube después en Material del alumno (queda como borrador hasta Publicar) y sus voces se generan en "Voces del libro".

## Cómo revisarlo

1. Construir: `node scripts/libros/youngster-rookie/construir.mjs`
2. Comprobar: `node scripts/libros/youngster-rookie/verificar.mjs`
3. Abrir en el navegador `Libros/Youngster/Rockie/Interactivo/LGS_YOUNGSTER_Rookie_Interactivo_REVISION.html`.

El archivo suelto sirve para revisar contenido, actividades y evaluaciones. Entregar proyectos y oír las voces grabadas solo funciona dentro de la plataforma. Para abrir todas las unidades en el archivo suelto, en la consola del navegador: `localStorage.setItem('lgs-autorizaciones','{"v":1,"unidades":[0,1,2,3,4]}'); location.reload()`.

La base del constructor es `…_Interactivo_Autorizacion.html` (la única con el permiso del guía). El usuario confirmó (2026-12-10) que ese es el publicado en producción.

## Qué cambia

- Navegación por las 18 clases del catálogo, con ids estables (`yr-c01`…`yr-c18`). Las 30 microlecciones, los 4 checkpoints, los listening y el pasaporte del libro original se conservan sin cambios.
- Actividades nuevas por clase (números, abecedario, ordinales, mapa de países, clima, ropa, etc.).
- Pantalla "Misión y cierre" por unidad; proyecto entregado al advisor (mismo contrato que Junior). Con el proyecto recibido y sin revisar se puede seguir; el souvenir exige la aprobación.
- Tres intentos por evaluación, también en el servidor (solo YOUNGSTER Rookie).
- El avance guardado por el libro anterior se migra por id de lección; la clave vieja no se borra. Lo nuevo no queda marcado como hecho.
- Audio: lista explícita de 796 frases (`youngster-rookie-audio.csv`), velocidad lenta, y las evaluaciones sin transcripción ni ayudas.

En la plataforma (código compartido): el pasaporte de Rookie recibe el curso; "Voces del libro" lee `D.audio` en cualquier formato; el puente reproduce lento cuando el libro lo pide (`VERSION_PUENTE` 6).

## Correspondencia

| Clase | Título en el libro                  | Catálogo (unidad · lección) | Sección | Microlecciones               |
| ----- | ----------------------------------- | --------------------------- | ------- | ---------------------------- |
| 1     | Presentación y Welcome              | Unidad 0 · Leccion 0        | Welcome | 0.1, 1.2, 0.2, 0.3, 0.4      |
| 2     | Tecnología y comandos               | Unidad 0 · Leccion 1        | Welcome | —                            |
| 3     | Farm animals                        | Unidad 1 · Leccion 2        | Welcome | 1.7                          |
| 4     | Fruits                              | Unidad 1 · Leccion 3        | Welcome | —                            |
| 5     | Saludos, emociones y cardinales     | Unidad 1 · Leccion 4        | Unit 1  | 1.1, 1.2, 1.5                |
| 6     | Países y nacionalidades             | Unidad 1 · Leccion 5        | Unit 1  | 1.3, 1.4                     |
| 7     | Colores, animales y cardinales      | Unidad 2 · Leccion 6        | Unit 2  | 1.6, 1.7, 1.5                |
| 8     | El alfabeto                         | Unidad 2 · Leccion 7        | Unit 2  | 2.1                          |
| 9     | Sports and hobbies                  | Unidad 2 · Leccion 8        | Unit 2  | 2.2, 2.3                     |
| 10    | Acciones y habilidades              | Unidad 2 · Leccion 9        | Unit 2  | 2.4, 2.5                     |
| 11    | Adjetivos para describir            | Unidad 2 · Leccion 10       | Unit 2  | 2.6                          |
| 12    | Repaso 0–2 y Pop Quiz               | Evaluacion 1 · Leccion 11   | Repaso  | —                            |
| 13    | Ordinales y posiciones              | Unidad 3 · Leccion 12       | Unit 3  | 3.1, 3.5                     |
| 14    | Días, meses, fechas y celebraciones | Unidad 3 · Leccion 13       | Unit 3  | 3.2, 3.3, 3.4, 3.5, 3.6, 3.7 |
| 15    | Estaciones y tiempo                 | Unidad 4 · Leccion 14       | Unit 4  | 4.1, 4.2, 4.5                |
| 16    | Ropa y accesorios                   | Unidad 4 · Leccion 15       | Unit 4  | 4.3, 4.4                     |
| 17    | Repaso general                      | Repaso 1 · Leccion 16       | Repaso  | 4.6                          |
| 18    | Level Up                            | Evaluacion 2 · Leccion 17   | Repaso  | —                            |

La identidad estable entre bases es curso · nivel · unidad · lección: los UUID del CSV de referencia **no coinciden** con los de la base local. El catálogo no se modificó.

## Audios (2026-12-10)

Las 796 frases se generaron con ElevenLabs **solo en local** (base y almacenamiento de desarrollo), todas con la voz de Emma, sin errores. **Nadie las ha escuchado todavía**: la columna `estado` de `youngster-rookie-audio.csv` sigue en pendiente de revisión. Para escucharlas: `Libros/Youngster/Rockie/Audio/escuchar.html` (fuera de git). Revisar sobre todo letras, números y palabras de una o dos sílabas, que el modelo puede pronunciar como si fueran de otro idioma. En producción habrá que generarlas otra vez desde "Voces del libro" (unos 13.300 caracteres), después de desplegar este código.

## Decisiones académicas

1. La clase 7 del catálogo anuncia ordinales y enseña cardinales; la 13 al revés.
2. Granja y frutas figuran en Unidad 1 en el catálogo y en Welcome en el libro.
3. Los bancos de Pop Quiz y Level Up son una **propuesta** (3 versiones de 10): no aprueban ni bloquean hasta que se validen y se fije la nota de corte.
4. El checkpoint de cada unidad exige ahora también las actividades nuevas de sus clases.
5. No existe en la plataforma una forma de autorizar un cuarto intento de evaluación.
6. Alex, Mia y los demás personajes usan la voz de Emma hasta que se elijan sus voces.

## Faltan

- Los cuestionarios anteriores de Pop Quiz y Level Up.
- El JSON original de actividades de las 4 filas del CSV que llegaron como `[object Object]`.
- Arte propio para las ilustraciones (hoy emojis). El mapa de países usa los contornos de Natural Earth 1:50m (dominio público): `scripts/libros/youngster-rookie/mapa.json`, que se regenera con `generar-mapa.mjs <geojson>`. Las banderas de las tarjetas son de flag-icons (licencia MIT): `banderas.json`, con `generar-banderas.mjs <carpeta de SVG>`.
- Los DIGIBOOK (PPSX) de Youngster Rookie están en disco, pero no se abrieron ni se reutilizó su material.

## Pendiente técnico

- Probar dentro de la plataforma real (subir como borrador en Material del alumno › Reemplazar) con un niño de prueba.
- Probar en iPad y Android, y escuchar las frases con barra ("gray / grey").
- "Mis alumnos › Libro" muestra las evaluaciones de las unidades 1–4, no Pop Quiz ni Level Up.
