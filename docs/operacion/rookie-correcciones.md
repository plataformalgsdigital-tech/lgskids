# Libro JUNIOR Rookie — correcciones (rama `feat/rookie-correcciones`)

El libro es UN HTML de ~75 MB que diseño entrega y que **no está en git** (`Libros/`). Las
correcciones se aplican con un constructor reproducible que no toca el original:

```
node --experimental-strip-types scripts/libros/rookie-correcciones/construir.mjs [origen.html] [destino.html]
node --experimental-strip-types scripts/libros/rookie-correcciones/verificar.mjs <destino.html>
```

Origen por defecto: `Libros/Junior/Rookie/Interactivo/LGS_Kids_JUNIOR_Rookie_Interactivo_Proyectos.html`.
Cada parche tiene ancla: si el libro de origen cambia y un ancla desaparece, el script FALLA.
Escribe también `docs/operacion/rookie-audio-inventario.csv`. **Subir el resultado** (Material
del alumno › Reemplazar) es una acción de la persona: nada se publicó.

## Qué cambió (por observación)

| Observación                                    | Cambio                                                                                                                                                                                                                                                                     | Dónde                                                                                                        |
| ---------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------ |
| «Rocky» = mapache; nivel = «Rookie»            | «Rooky» → «Rocky» en datos, código, voces e intervenciones                                                                                                                                                                                                                 | `datos.mjs` (`renombrarPersonaje`), migración `20261201000000_rocky_intervenciones`                          |
| Audio por personaje, con control e inventario  | `D.audio` (texto + quién) recogido por «Voces del libro»; botones Escuchar/Repetir con estados; inventario CSV                                                                                                                                                             | `capa/contenido.js`, `audio.mjs`, `voz-libro.ts`                                                             |
| Welcome p3                                     | dos preguntas distintas: cantidad (Four) y secuencia (Five)                                                                                                                                                                                                                | `datos.mjs` `corregirPaginas`                                                                                |
| Welcome p4                                     | letra inicial con imagen (⚽ y 🐱), sin mostrar la palabra antes de responder; pregunta aparte por el nombre de la letra                                                                                                                                                   | ídem                                                                                                         |
| Unidad 1: presentación                         | Emma, Simba, Rocky y Dodo se presentan antes del cuestionario                                                                                                                                                                                                              | `D.team`, `capa/contenido.js`                                                                                |
| Unidad 1: Story Time                           | diálogos cortos por personaje (imagen, nombre y audio por línea), transcripción desplegable; la escena larga se retiró                                                                                                                                                     | `HISTORIAS`, `window.StoryTime`                                                                              |
| Comprensión contestable con el cuento          | el cuento ahora dice nombre y cansancio de Simba, cinco llaves, puerta azul, cinco luces                                                                                                                                                                                   | `HISTORIAS`                                                                                                  |
| Evaluación: Q1/Q3 «small» y repeticiones A/B/C | U2·A·Q1 evalúa «walk»; menos repeticiones en U1–U2; U3 sin «cuento»                                                                                                                                                                                                        | `corregirEvaluaciones`                                                                                       |
| Proyectos                                      | cuatro estados separados; «Siguiente unidad» con evaluación + juego + proyecto ENTREGADO; souvenir/passport siguen pidiendo aprobación del advisor; «¡Proyecto enviado!» solo con confirmación real del servidor; sin doble envío; rechazo honesto con el texto recuperado | `proyectos.mjs`, `capa/proyectos.js`, `proyectos-libro.ts` (`received_at`, `conRechazos`), `libro-alumno.ts` |
| Juegos                                         | secuencia unificada (puertas, sendero, equipaje, expedición) con persistencia y contador de práctica                                                                                                                                                                       | `capa/juegos.js`                                                                                             |
| p12                                            | 26 letras con su nombre propio (`D.tts`: «double-you», «bee»…)                                                                                                                                                                                                             | `NOMBRE_LETRA`                                                                                               |
| p13                                            | «Walk» se dice dentro de «I can walk.»                                                                                                                                                                                                                                     | `corregirPaginas`                                                                                            |
| p15                                            | sin «The Noun Song»; canto corto original; ejemplo «small box» con imagen                                                                                                                                                                                                  | ídem                                                                                                         |
| p17                                            | tarjeta C dice «see»; pista repetida «small» → «tall»                                                                                                                                                                                                                      | ídem                                                                                                         |
| p18                                            | 10 tarjetas día/noche y «dark sky» (no «black sky»)                                                                                                                                                                                                                        | ídem                                                                                                         |
| p20                                            | cinco climas con ropa y actividades; «On sunny days», «On a cloudy day», «lightning»                                                                                                                                                                                       | `weatherwear`                                                                                                |

## Pruebas

- Vitest (CI): `voz-libro.test.ts` (D.audio, intro con diálogo, `sayLetters`), `proyectos-libro.test.ts` (`conRechazos`).
- Locales (el libro no está en git): `verificar.mjs` (274 frases recogidas por la plataforma, evaluaciones íntegras, sin «Rooky») y un arnés jsdom fuera del repo que ejercita contenido, audio, Story Time, juegos y envío de proyectos.

## PENDIENTE — no declarado como hecho

- **Audio**: ninguna de las 274 frases (+ las intervenciones) está **generada ni escuchada**. Hay que correr «Voces del libro» y revisar a oído, en especial el nombre de cada letra, «walk», «Rocky» y la voz de cada personaje. El estado de cada una está en `rookie-audio-inventario.csv` (PENDIENTE). Los audios de **sonido inicial** (fonema) no se produjeron.
- **Canción**: «The Noun Song» se quitó; la versión musical está pendiente.
- **Imágenes**: ropa/clima usan emoji e ilustraciones existentes; las láminas impresas traen errores incrustados. Las ilustraciones de examen con texto dibujado («I'm Rooky.», «My name is Simba.») necesitan rediseño.
- **Unidad 4**: el examen repite las mismas 20 preguntas en A/B/C (no se cambió).
- **DIGIBOOK**: ver la sección siguiente. Sus errores son del material antiguo y no están en el libro interactivo; corregirlos en los .ppsx es tarea de diseño.
- **Navegador real**: solo se probó en jsdom; falta revisar en escritorio y móvil.
- Publicación, despliegue y fusión de la rama: pendientes de decisión.

## Revisión de los DIGIBOOK (2026-12-03)

Los cuatro DIGIBOOK de JUNIOR Rookie (`docs/oldbooks/`, ignorado por git) se revisaron **solo en su
texto** (extraído de cada diapositiva). **No se revisaron** las imágenes (el texto dibujado en ellas
no se leyó), los videos ni los audios. Las diapositivas sin texto (U0-1 32–37, U2 21–23) no se
revisaron. El de la Unidad 3 llegó cifrado la primera vez; la copia del 2026-12-03 ya abre.

| Archivo                   | Diapositivas | Tema                                              |
| ------------------------- | ------------ | ------------------------------------------------- |
| DIGIBOOK-UNIT 0-1 JUN-ROO | 38           | Welcome + All about me                            |
| DIGIBOOK-UNIT 2 JUN-ROO   | 24           | I can! (alfabeto, sustantivos, verbos, adjetivos) |
| DIGIBOOK-UNIT 3 JUN-ROO   | 24           | How is the weather?                               |
| DIGIBOOK-UNIT 4 JUN-ROO   | 14           | Days of the week + pasaporte                      |

La Unidad 3 confirma lo corregido en la página 20 del libro interactivo (cinco climas, _lightning_,
ropa por clima), que antes se había corregido solo con el PRINTBOOK. Ninguna de las frases con error
de abajo aparece en el libro interactivo corregido (búsqueda en el HTML generado).

### Errores de inglés

| Unidad | Dice                                                        | Debe decir                                                     |
| ------ | ----------------------------------------------------------- | -------------------------------------------------------------- |
| U0-1   | «Boy you doing pretty good!»                                | «You're doing great!»                                          |
| U0-1   | «Check you NEW BADGE»                                       | «Check your new badge!»                                        |
| U0-1   | «Match the pictures and its greetings»                      | «Match the pictures with their greetings»                      |
| U0-1   | Canción _Counting by Ten_: «Highlight greetings vocabulary» | «Highlight the numbers» (copiado de la diapositiva de saludos) |
| U2     | «at the beginning of sentence»                              | «of a sentence»                                                |
| U2     | «Let's go for the THIRD badge»                              | Es la Unidad 2: revisar qué insignia es                        |
| U3     | «When is hot / When is cold»                                | «When it's hot / When it's cold»                               |
| U3     | «lightnings»                                                | «lightning»                                                    |
| U3     | «in a rainy / sunny / cloudy / windy day»                   | «on a … day»                                                   |
| U3     | «Today it will be a sunny all day»                          | «Today it will be sunny all day»                               |
| U3     | «This getting better, we are to close to a promotion»       | «This is getting better, we are so close…»                     |
| U3     | «YOU DOING BETTER & BETTER, Look how far you has get it!»   | «You're doing better and better! Look how far you've come!»    |
| U4     | «Can believe!… we almost done»                              | «Can't believe it! We're almost done»                          |
| U4     | «Visit to my friends / family»                              | «Visit my friends / family»                                    |
| U4     | «Go to the church»                                          | «Go to church»                                                 |
| U4     | «You.ve get all badges needed!»                             | «You've got all the badges you need!»                          |
| U4     | «Wow! We finish!»                                           | «Wow! We finished!»                                            |

### Errores de español

Faltan los signos de apertura y las tildes: «Listo para esta Aventura de aprender Ingles?», «Cantar si
sabes?», «Muestrame tus habilidades Pintando, dime lo conoces?», «Yo tambien se contar, SI! peludo y se
contar!», «Contar o comer,te ayudo?», «Cuentame», «Que como me siento ?» y «solo se ahullar» (es
_aullar_).

### Contenido para revisar con diseño

- **U2, descripciones**: «He's tall and fat» junto a «Dodo es bajo y gordito / Simba es alto y
  delgado». El inglés y el español se contradicen, y «fat» no conviene para describir personajes ante
  niños de 5 a 9 años.
- **U4, pasaporte**: el de nivel Rookie trae el código «ELITE04LGS7145», de otro nivel, y una línea de
  emoticones sin sentido.
- **U2, ejercicio Noun / Verb / Adjective**: la respuesta está en la misma diapositiva. Puede aparecer
  con animación; no se comprobó.
- **Canciones de terceros**: Planet Pop, LarvaKIDS, ABCmouse, Numberock, Lingokids, Hannah Braun,
  TheBazillions, The Singing Walrus y Super Simple Songs (mismo tema de derechos de los pendientes de
  `CLAUDE.md`).
- **Créditos**: «Photos by Unknown Author is licensed under CC BY-SA-NC» no dice de quién son ni de
  dónde salen.
