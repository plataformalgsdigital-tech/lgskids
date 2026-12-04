// Correcciones de CONTENIDO del libro JUNIOR Rookie (el objeto `D`).
//
// Reglas de oficio (acordadas con el negocio):
//  - "Rocky" es el mapache; "Rookie" es el nivel. El libro escribía "Rooky" para el
//    personaje. Se corrige el texto VISIBLE; los identificadores internos (`who:"rooky"`,
//    `D.assets.rooky`, `ROOKY` en la plataforma) no se tocan.
//  - Nada de lo que aquí se escribe se da por escuchado ni por revisado: el audio se
//    genera y se revisa aparte (ver el inventario que produce `construir.mjs`).

/** Reemplaza "Rooky" por "Rocky" en todo texto de `valor` (no toca imágenes ni claves). */
export function renombrarPersonaje(valor) {
  if (typeof valor === "string") return valor.replace(/\bRooky\b/g, "Rocky");
  if (Array.isArray(valor)) return valor.map(renombrarPersonaje);
  if (valor && typeof valor === "object") {
    const salida = {};
    for (const [k, v] of Object.entries(valor)) {
      salida[k] = k === "assets" ? v : renombrarPersonaje(v);
    }
    return salida;
  }
  return valor;
}

// —— El equipo —————————————————————————————————————————————————————————————
// Cada uno se presenta ANTES de cualquier pregunta que exija reconocerlo.
export const EQUIPO = [
  {
    who: "guide",
    nombre: "Emma",
    rol: "La guía",
    tts: "Hello, explorers! I’m Emma, your guide.",
    es: "¡Hola, exploradores! Soy Emma, su guía.",
  },
  {
    who: "simba",
    nombre: "Simba",
    rol: "La perrita",
    tts: "Hi! I’m Simba. I can run!",
    es: "¡Hola! Soy Simba. ¡Puedo correr!",
  },
  {
    who: "rooky",
    nombre: "Rocky",
    rol: "El mapache",
    tts: "Hi! I’m Rocky. I can jump!",
    es: "¡Hola! Soy Rocky. ¡Puedo saltar!",
  },
  {
    who: "dodo",
    nombre: "Dodo",
    rol: "El pájaro",
    tts: "Hi! I’m Dodo. I can sing!",
    es: "¡Hola! Soy Dodo. ¡Puedo cantar!",
  },
];

// —— Story Time: diálogos cortos, uno por línea, con quién habla ————————————————
// Todo lo que una pregunta de comprensión de la unidad pregunta sobre la historia
// aparece aquí (ver `verificar.mjs`, que lo comprueba).
export const HISTORIAS = {
  0: [
    {
      who: "guide",
      text: "Welcome, explorers! I’m Emma, your guide.",
      es: "¡Bienvenidos, exploradores! Soy Emma, su guía.",
    },
    {
      who: "guide",
      text: "This is Simba. This is Rocky. This is Dodo.",
      es: "Ellos son Simba, Rocky y Dodo.",
    },
    { who: "simba", text: "Hi! I’m Simba.", es: "¡Hola! Soy Simba." },
    { who: "rooky", text: "Hi! I’m Rocky.", es: "¡Hola! Soy Rocky." },
    { who: "dodo", text: "Hi! I’m Dodo.", es: "¡Hola! Soy Dodo." },
    { who: "guide", text: "Let’s go!", es: "¡Vamos!" },
  ],
  1: [
    {
      who: "guide",
      text: "Good morning, explorers! We are at the lighthouse.",
      es: "¡Buenos días, exploradores! Estamos en el faro.",
    },
    { who: "dodo", text: "Hello! What’s your name?", es: "¡Hola! ¿Cómo te llamas?" },
    { who: "simba", text: "My name is Simba. I’m tired.", es: "Me llamo Simba. Estoy cansada." },
    { who: "rooky", text: "Hello! I’m Rocky. I’m happy!", es: "¡Hola! Soy Rocky. ¡Estoy feliz!" },
    { who: "rooky", text: "Look, Dodo! Five keys.", es: "¡Mira, Dodo! Cinco llaves." },
    { who: "guide", text: "What color is the door?", es: "¿De qué color es la puerta?" },
    { who: "dodo", text: "It’s blue!", es: "¡Es azul!" },
    {
      who: "simba",
      text: "One, two, three, four, five. Five lights!",
      es: "Uno, dos, tres, cuatro, cinco. ¡Cinco luces!",
    },
    {
      who: "guide",
      text: "Five children are here. Hello, children!",
      es: "Aquí hay cinco niños. ¡Hola, niños!",
    },
    { who: "guide", text: "Great job! Goodbye for now!", es: "¡Buen trabajo! ¡Adiós por ahora!" },
  ],
  2: [
    { who: "guide", text: "Look! A path to the camp.", es: "¡Mira! Un camino al campamento." },
    {
      who: "dodo",
      text: "I’m Dodo. I can sing! A, B, C!",
      es: "Soy Dodo. ¡Puedo cantar! ¡A, B, C!",
    },
    { who: "rooky", text: "I can jump!", es: "¡Yo puedo saltar!" },
    { who: "simba", text: "I can run!", es: "¡Yo puedo correr!" },
    { who: "dodo", text: "A big box. A small box.", es: "Una caja grande. Una caja pequeña." },
    {
      who: "guide",
      text: "Let’s find the lens in the small box!",
      es: "¡Busquemos la lente en la caja pequeña!",
    },
  ],
  3: [
    {
      who: "guide",
      text: "Look outside! It’s snowy. It’s cold.",
      es: "¡Mira afuera! Está nevando. Hace frío.",
    },
    { who: "rooky", text: "Let’s put on a coat!", es: "¡Pongámonos un abrigo!" },
    { who: "guide", text: "In the day, we play.", es: "De día, jugamos." },
    { who: "guide", text: "At night, we sleep.", es: "De noche, dormimos." },
    { who: "dodo", text: "Good night, Simba!", es: "¡Buenas noches, Simba!" },
    { who: "simba", text: "Good night!", es: "¡Buenas noches!" },
  ],
  4: [
    {
      who: "guide",
      text: "Today is Monday. We read at school.",
      es: "Hoy es lunes. Leemos en la escuela.",
    },
    {
      who: "dodo",
      text: "Saturday and Sunday are the weekend.",
      es: "Sábado y domingo son el fin de semana.",
    },
    { who: "rooky", text: "Let’s play!", es: "¡Vamos a jugar!" },
    { who: "simba", text: "You are first, Rocky!", es: "¡Tú eres el primero, Rocky!" },
  ],
};

// —— Nombres de las letras (audio) ————————————————————————————————————————————
// Lo VISIBLE sigue siendo la letra ("A", "H", "W"); el texto con el que se genera el
// audio es una grafía que un motor de voz inglés dice como el NOMBRE de la letra.
// El motor no puede probarse sin escucharlo: cada alias queda "pendiente de revisión".
export const NOMBRE_LETRA = {
  A: { tts: "ay", ipa: "/eɪ/" },
  B: { tts: "bee", ipa: "/biː/" },
  C: { tts: "see", ipa: "/siː/" },
  D: { tts: "dee", ipa: "/diː/" },
  E: { tts: "ee", ipa: "/iː/" },
  F: { tts: "eff", ipa: "/ɛf/" },
  G: { tts: "gee", ipa: "/dʒiː/" },
  H: { tts: "aitch", ipa: "/eɪtʃ/" },
  I: { tts: "eye", ipa: "/aɪ/" },
  J: { tts: "jay", ipa: "/dʒeɪ/" },
  K: { tts: "kay", ipa: "/keɪ/" },
  L: { tts: "ell", ipa: "/ɛl/" },
  M: { tts: "em", ipa: "/ɛm/" },
  N: { tts: "en", ipa: "/ɛn/" },
  O: { tts: "oh", ipa: "/oʊ/" },
  P: { tts: "pee", ipa: "/piː/" },
  Q: { tts: "cue", ipa: "/kjuː/" },
  R: { tts: "ar", ipa: "/ɑr/" },
  S: { tts: "ess", ipa: "/ɛs/" },
  T: { tts: "tee", ipa: "/tiː/" },
  U: { tts: "you", ipa: "/juː/" },
  V: { tts: "vee", ipa: "/viː/" },
  W: { tts: "double-you", ipa: "/ˈdʌbəljuː/" },
  X: { tts: "ex", ipa: "/ɛks/" },
  Y: { tts: "why", ipa: "/waɪ/" },
  Z: { tts: "zee", ipa: "/ziː/" },
};

/** Fabricantes de preguntas (misma forma que las del libro). */
const q = (prompt, opts, answer, tip, extra = {}) => ({ prompt, opts, answer, tip, ...extra });
const ex = (prompt, opts, answer, topic, scene, sceneAlt) => ({
  prompt,
  opts,
  answer,
  topic,
  scene,
  sceneAlt: sceneAlt ?? `Ilustración: ${prompt}`,
});

/** Aplica las correcciones de páginas. `D.pages[n-1]` es la página n del libro. */
export function corregirPaginas(D) {
  const pagina = (n) => D.pages[n - 1];

  // Página 3 · Numbers on board — dos objetivos distintos, sin duplicado:
  // cantidad (contar manzanas) y secuencia (completar), con números ya enseñados (1–5).
  pagina(3).qs = [
    q(
      "Cuenta las manzanas: 🍎 🍎 🍎 🍎",
      ["Three", "Four", "Five"],
      1,
      "Señala cada manzana: one, two, three, four.",
      {
        kind: "count",
      },
    ),
    q(
      "Completa la secuencia: three, four, …",
      ["Two", "Five", "One"],
      1,
      "Después de four viene five.",
      {
        kind: "sequence",
      },
    ),
  ];

  // Página 4 · Letters on the map — letra INICIAL de una palabra (con imagen y audio, sin
  // mostrar la palabra antes de responder) y, aparte, el NOMBRE de una letra.
  const p4 = pagina(4);
  p4.explain =
    "Las letras forman palabras. Aquí reconocemos A, B y C; aprenderemos el alfabeto completo en la Unidad 2. " +
    "Ojo: el nombre de una letra (bee) no es lo mismo que la letra con la que empieza una palabra (ball).";
  p4.cards = [
    ["🍎", "A · apple", "Manzana", "ay, apple"],
    ["⚽", "B · ball", "Pelota", "bee, ball"],
    ["🐱", "C · cat", "Gato", "see, cat"],
  ];
  p4.qs = [
    q(
      "Mira la imagen y escucha la palabra. ¿Con qué letra empieza?",
      ["A", "B", "C"],
      1,
      "La palabra es ball: empieza con B.",
      {
        kind: "initial",
        img: "⚽",
        imgAlt: "Imagen: una pelota",
        speak: "ball",
        reveal: "ball",
        initial: "b",
      },
    ),
    q(
      "Mira la imagen y escucha la palabra. ¿Con qué letra empieza?",
      ["B", "A", "C"],
      2,
      "La palabra es cat: empieza con C.",
      {
        kind: "initial",
        img: "🐱",
        imgAlt: "Imagen: un gato",
        speak: "cat",
        reveal: "cat",
        initial: "c",
      },
    ),
    q(
      "Escucha el NOMBRE de una letra. ¿Cuál es?",
      ["A", "B", "C"],
      1,
      "Escuchaste el nombre de la letra B (bee).",
      {
        kind: "letter-name",
        speak: "B",
      },
    ),
  ];

  // Página 12 · The alphabet trail — las 26 letras, con el nombre en inglés.
  const p12 = pagina(12);
  p12.cards = Object.keys(NOMBRE_LETRA).map((L) => [L, L, `Letra ${L}`, NOMBRE_LETRA[L].tts]);
  p12.say = "A, B, C, D, E, F, G, H, I, J, K, L, M, N, O, P, Q, R, S, T, U, V, W, X, Y, Z.";
  p12.sayLetters = Object.keys(NOMBRE_LETRA);
  p12.qs = [
    q("¿Qué letra sigue? A, B, …", ["D", "C", "G"], 1, "A, B, C."),
    q("¿Qué letra falta? X, __, Z", ["Y", "V", "W"], 0, "X, Y, Z."),
    q("¿Con qué letra empieza Dodo?", ["B", "D", "S"], 1, "Dodo empieza con D."),
  ];

  // Página 13 · Action words — cada acción se dice dentro de una frase corta: una palabra
  // suelta puede salir con un sonido de más al final (walk). El audio queda por revisar.
  const p13 = pagina(13);
  p13.cards = [
    ["🏃", "Run", "Correr", "I can run."],
    ["🦘", "Jump", "Saltar", "I can jump."],
    ["👏", "Clap", "Aplaudir", "I can clap."],
    ["🎤", "Sing", "Cantar", "I can sing."],
    ["💃", "Dance", "Bailar", "I can dance."],
    ["📖", "Read", "Leer", "I can read."],
    ["✍️", "Write", "Escribir", "I can write."],
    ["🚶", "Walk", "Caminar", "I can walk."],
  ];

  // Página 15 · Describe the boxes — otro ejemplo de adjetivo + sustantivo (a small box,
  // con su imagen) y la canción "The Noun Song" sale: ver `quitarCancion`.
  const p15 = pagina(15);
  p15.explain =
    "Los adjetivos describen. En estas frases, el adjetivo va antes del objeto: a small box. " +
    "Observa tamaño, longitud y temperatura.";
  p15.qs = [
    p15.qs[0],
    p15.qs[1],
    q(
      "Mira la caja. Orden natural en inglés:",
      ["A box small", "A small box", "Small a box"],
      1,
      "El adjetivo small va antes de box.",
      {
        imgAsset: "visual_smallbox",
        imgAlt: "Imagen: una caja pequeña junto a Emma y sus amigos",
      },
    ),
  ];
  p15.chant = {
    titulo: "Little chant · Canto corto",
    nota: "Texto original de LGS para decir en voz alta. La versión cantada con música está pendiente de producción.",
    lines: [
      { who: "dodo", text: "A big box, a small box.", es: "Una caja grande, una caja pequeña." },
      { who: "dodo", text: "A hot cup, a cold cup.", es: "Una taza caliente, una taza fría." },
      {
        who: "dodo",
        text: "Big, small. Hot, cold. Clap, clap, clap!",
        es: "Grande, pequeño. Caliente, frío. ¡Aplaude!",
      },
    ],
  };

  // Página 17 · Mission 2 — la pista repetida basada en "small" cambia por otro adjetivo ya
  // enseñado (tall, con su imagen); el audio de la tarjeta C dice el nombre de la letra.
  const p17 = pagina(17);
  p17.cards = [
    ["🔤", "C", "Busca esta letra.", NOMBRE_LETRA.C.tts],
    ["📦", "A small box", "La caja pequeña."],
    ["👏", "Clap!", "Aplaude para celebrar."],
  ];
  p17.qs = [
    q(
      "Dodo está sobre la torre de cubos. La pista dice tall. La torre es…",
      ["Alta", "Pequeña", "Fría"],
      0,
      "Tall significa alto o alta.",
      {
        imgAsset: "visual_tall",
        imgAlt: "Imagen: Dodo sobre una torre muy alta de cubos",
      },
    ),
    p17.qs[1],
    p17.qs[2],
  ];

  // Página 18 · Day and night — actividades de vocabulario con imagen y audio, basadas en las
  // páginas impresas 3–4. Se quita todo lo que dependía de "el cuento".
  const p18 = pagina(18);
  p18.explain =
    "Day es día y night es noche. Usamos “during the day” y “at night”. " +
    "Algunas cosas se ven de día y de noche (por ejemplo, la luna): estas tarjetas son ejemplos, no reglas.";
  p18.lead = "During the day, I can see… At night, I can see…";
  p18.cards = [
    ["☁️", "Clouds", "Nubes"],
    ["☀️", "Sun", "Sol"],
    ["🌈", "Rainbow", "Arcoíris"],
    ["🦋", "Butterfly", "Mariposa"],
    ["🔵", "Blue sky", "Cielo azul"],
    ["🌙", "Moon", "Luna"],
    ["⭐", "Stars", "Estrellas"],
    ["🦇", "Bat", "Murciélago"],
    ["🎆", "Fireworks", "Fuegos artificiales"],
    ["⬛", "Dark sky", "Cielo oscuro"],
  ];
  p18.qs = [
    q(
      "Escucha la palabra y elige la imagen.",
      ["☀️", "🌙", "⭐"],
      0,
      "Escuchaste sun: es el sol.",
      {
        kind: "listen",
        speak: "sun",
        optLabels: ["El sol", "La luna", "Las estrellas"],
      },
    ),
    q(
      "Escucha la palabra y elige la imagen.",
      ["🦇", "🦋", "🎆"],
      1,
      "Escuchaste butterfly: es una mariposa.",
      {
        kind: "listen",
        speak: "butterfly",
        optLabels: ["Un murciélago", "Una mariposa", "Fuegos artificiales"],
      },
    ),
    q(
      "Escucha la palabra y elige la imagen.",
      ["🌈", "☁️", "🎆"],
      2,
      "Escuchaste fireworks: son fuegos artificiales.",
      {
        kind: "listen",
        speak: "fireworks",
        optLabels: ["Un arcoíris", "Nubes", "Fuegos artificiales"],
      },
    ),
  ];
  p18.say = "During the day, I can see the sun. At night, I can see the moon and the stars.";

  // Página 19 · My day, my night — rutinas (páginas impresas 5–6), sin "el cuento".
  const p19 = pagina(19);
  p19.explain =
    "What do you do every day? What do you do at night? Escucha cada acción y conecta la palabra con la imagen. " +
    "Las rutinas cambian en cada familia: aquí practicamos el vocabulario.";
  p19.lead = "What do you do every day?";
  p19.cards = [
    ["⏰", "Wake up", "Despertarme"],
    ["🪥", "Brush my teeth", "Cepillarme los dientes"],
    ["🥣", "Have breakfast", "Desayunar"],
    ["🐱", "Feed my pet", "Dar de comer a mi mascota"],
    ["🧸", "Play", "Jugar"],
    ["🎒", "Go to school", "Ir a la escuela"],
    ["🧹", "Do my chores", "Hacer mis tareas del hogar"],
    ["🛁", "Take a bath / shower", "Bañarme"],
    ["🍽️", "Wash the dishes", "Lavar los platos"],
    ["🗑️", "Take out the trash", "Sacar la basura"],
    ["🧽", "Vacuum the floor", "Pasar la aspiradora"],
    ["📝", "Do my homework", "Hacer mi tarea"],
    ["📖", "Read or listen to a bedtime story", "Leer o escuchar un cuento antes de dormir"],
    ["🛏️", "Go to sleep", "Ir a dormir"],
    ["💭", "Dream", "Soñar"],
  ];
  p19.qs = [
    q(
      "Escucha la acción y elige la imagen.",
      ["🍽️", "🛁", "🗑️"],
      0,
      "Escuchaste wash the dishes: lavar los platos.",
      {
        kind: "listen",
        speak: "Wash the dishes",
        optLabels: ["Lavar los platos", "Bañarse", "Sacar la basura"],
      },
    ),
    q(
      "¿Qué acción muestra la imagen? 🪥",
      ["Brush my teeth", "Wake up", "Go to school"],
      0,
      "Brush my teeth: cepillarme los dientes.",
    ),
    q(
      "Es de noche y vas a descansar. Elige la acción: 🛏️",
      ["Go to sleep", "Do my homework", "Take out the trash"],
      0,
      "Go to sleep: ir a dormir.",
    ),
  ];
  p19.say = "I wake up. I brush my teeth. I have breakfast. I go to school. I go to sleep.";

  // Página 20 · tiempo y ropa (páginas impresas 16–33). `extra:'weatherwear'` lo dibuja la capa.
  const p20 = pagina(20);
  p20.title = "Weather and clothes";
  p20.lead = "What’s the weather?";
  p20.explain =
    "Pregunta “What’s the weather?” y responde “It’s sunny / cloudy / snowy / windy / stormy”. " +
    "Después elige qué te pones: “On sunny days, I wear…”. “Cloudy” no significa frío: depende de la temperatura.";
  p20.cards = [
    ["☀️", "It’s sunny!", "Está soleado."],
    ["☁️", "It’s cloudy!", "Está nublado."],
    ["🌨️", "It’s snowy!", "Está nevando."],
    ["💨", "It’s windy!", "Hace viento."],
    ["⛈️", "It’s stormy!", "Hay tormenta."],
  ];
  p20.weatherwear = [
    {
      clave: "sunny",
      frase: "It’s sunny!",
      es: "Está soleado.",
      icono: "☀️",
      encabezado: "On sunny days, I wear:",
      items: [
        ["🧢", "Cap / hat", "Gorra / sombrero", "On sunny days, I wear a cap."],
        ["👕", "T-shirt", "Camiseta", "On sunny days, I wear a T-shirt."],
        ["🩳", "Shorts", "Pantalón corto", "On sunny days, I wear shorts."],
        ["🕶️", "Sunglasses", "Gafas de sol", "On sunny days, I wear sunglasses."],
      ],
    },
    {
      clave: "cloudy",
      frase: "It’s cloudy!",
      es: "Está nublado.",
      icono: "☁️",
      encabezado: "On a cloudy day, I wear:",
      items: [
        ["👕", "T-shirt", "Camiseta", "On a cloudy day, I wear a T-shirt."],
        ["👖", "Pants / trousers", "Pantalón largo", "On a cloudy day, I wear pants."],
      ],
    },
    {
      clave: "snowy",
      frase: "It’s snowy!",
      es: "Está nevando.",
      icono: "🌨️",
      encabezado: "On snowy days, I wear:",
      items: [
        ["🧤", "Gloves", "Guantes", "On snowy days, I wear gloves."],
        ["🧣", "Scarf", "Bufanda", "On snowy days, I wear a scarf."],
        ["🧥", "Coat", "Abrigo", "On snowy days, I wear a coat."],
        ["🧢", "Hat", "Gorro", "On snowy days, I wear a hat."],
      ],
    },
    {
      clave: "windy",
      frase: "It’s windy!",
      es: "Hace viento.",
      icono: "💨",
      encabezado: "On windy days, I wear:",
      items: [
        ["🧶", "Sweater", "Suéter", "On windy days, I wear a sweater."],
        ["👖", "Pants / trousers", "Pantalón largo", "On windy days, I wear pants."],
        ["🧦", "Socks", "Calcetines", "On windy days, I wear socks."],
        ["🧥", "Jacket", "Chaqueta", "On windy days, I wear a jacket."],
      ],
    },
    {
      clave: "stormy",
      frase: "It’s stormy!",
      es: "Hay tormenta.",
      icono: "⛈️",
      encabezado: "On stormy days, I can:",
      palabras: [
        ["⚡", "Lightning", "Relámpago", "Lightning is in the sky."],
        ["🌩️", "Thunder", "Trueno", "Thunder is loud."],
      ],
      items: [
        ["📖", "Read a story", "Leer un cuento", "On stormy days, I can read a story."],
        ["🏠", "Play inside", "Jugar adentro", "On stormy days, I can play inside."],
        ["🎬", "Watch a movie", "Ver una película", "On stormy days, I can watch a movie."],
        ["🎮", "Play video games", "Jugar videojuegos", "On stormy days, I can play video games."],
      ],
    },
  ];
  p20.qs = [
    q(
      "What’s the weather? 🌨️",
      ["It’s snowy.", "It’s sunny.", "It’s windy."],
      0,
      "Snowy se relaciona con la nieve.",
    ),
    q(
      "Hace 30 grados y el cielo está despejado. ¿Qué te pones? 🌞",
      ["A cap and shorts", "A scarf and gloves", "A coat and a hat"],
      0,
      "Con calor y sol: cap, T-shirt, shorts, sunglasses.",
    ),
    q(
      "Está nublado y la temperatura es agradable (22 °C). Elige una opción razonable.",
      ["A T-shirt and pants", "Gloves and a scarf", "A coat and a hat"],
      0,
      "Cloudy describe el cielo, no la temperatura: con 22 °C, una camiseta y un pantalón largo son razonables (también valdría una chaqueta ligera).",
    ),
    q(
      "It’s stormy. ¿Qué puedes hacer dentro de casa?",
      ["Watch a movie", "Wear sunglasses", "Wear shorts"],
      0,
      "En un día de tormenta puedes jugar adentro o ver una película.",
    ),
  ];
  p20.say = "What’s the weather? It’s sunny. On sunny days, I wear a cap.";

  // Página 19–22 · ya no hablan de "el cuento".
  pagina(22).explain =
    "Emma mira por el telescopio. Es de día y está nevando. El equipo toma sus abrigos y lleva la lente al castillo.";
}

/** Quita "The Noun Song" (audio poco claro, derechos sin confirmar) de la página 15. */
export function quitarCancion(finalVideos) {
  const salida = {};
  for (const [pagina, lista] of Object.entries(finalVideos)) {
    salida[pagina] = lista.filter((v) => v.title !== "The Noun Song");
    if (salida[pagina].length === 0) delete salida[pagina];
  }
  return salida;
}

// —— Evaluaciones ————————————————————————————————————————————————————————————
export function corregirEvaluaciones(D) {
  const e = D.exams;

  // Unidad 2 · versión A, preguntas 1 y 3: las dos tenían "small" como respuesta.
  // La 1 pasa a evaluar OTRO contenido enseñado (la acción walk), con su imagen.
  e["2"][0][0] = ex(
    "¿Qué acción es walk?",
    ["Correr", "Caminar", "Saltar"],
    1,
    "Action words",
    "walk",
    "Ilustración: Rocky camina por el campamento.",
  );

  // Unidad 2: lo que se repetía en las tres versiones.
  // "El opuesto de big" (A3, B3, C6): queda en A; B y C evalúan otro adjetivo/otra mirada.
  e["2"][1][2] = ex(
    "El opuesto de tall es…",
    ["Long", "Short", "Hot"],
    1,
    "Opposite pairs",
    "tall",
    "Ilustración: una torre muy alta de cubos.",
  );
  e["2"][2][5] = ex(
    "Un ratón junto a un elefante es…",
    ["Big", "Short", "Small"],
    2,
    "Describe the boxes",
    "elephantmouse",
    "Ilustración: un elefante grande y un ratón pequeño.",
  );
  // "El opuesto de hot" (A7, B1, C2): queda en A; B y C lo evalúan de otra forma.
  e["2"][1][0] = ex(
    "El fuego del campamento es…",
    ["Cold", "Hot", "Tall"],
    1,
    "Opposite pairs",
    "hot",
    "Ilustración: la fogata del campamento.",
  );
  e["2"][2][1] = ex(
    "El opuesto de cold es…",
    ["Hot", "Big", "Tall"],
    0,
    "Opposite pairs",
    "hot",
    "Ilustración: la fogata del campamento.",
  );
  // "A big box" (A9, C10): C usa la caja pequeña.
  e["2"][2][9] = ex(
    "Mira la caja. Orden natural en inglés:",
    ["A box small", "A small box", "Small a box"],
    1,
    "Describe the boxes",
    "smallbox",
    "Ilustración: una caja pequeña.",
  );

  // Unidad 1: lo que se repetía en las tres versiones y las repeticiones de dos.
  // "Llegas por la mañana → Good morning" (A5, B1, C7) y "Simba cansada" (A7, B10, C8).
  e["1"][1][0] = ex(
    "Te vas a dormir. ¿Qué dices?",
    ["Good morning!", "Good night!", "Hello!"],
    1,
    "Hello at the lighthouse",
    "sleep",
    "Ilustración: Simba duerme en su cama.",
  );
  e["1"][2][6] = ex(
    "Dodo ve el amanecer. Elige el saludo.",
    ["Goodbye!", "Good night!", "Good morning!"],
    2,
    "Hello at the lighthouse",
    "morning",
    "Ilustración: Emma y los niños al amanecer.",
  );
  e["1"][1][9] = ex(
    "¿Qué significa I’m sad?",
    ["Estoy feliz.", "Estoy triste.", "Tengo miedo."],
    1,
    "Feelings and emotions",
    "sad",
    "Ilustración: Simba está triste.",
  );
  e["1"][2][7] = ex(
    "I’m happy. ¿Qué cara lo representa?",
    ["😠", "😴", "😊"],
    2,
    "Feelings and emotions",
    "happy",
    "Ilustración: Simba juega con su pelota roja, contenta.",
  );
  // "What’s your name → My name is Simba" (A1, C9), "I’m Rooky" (A3, B4), "green" (A8, C2).
  e["1"][2][8] = ex(
    "Dodo pregunta: What’s your name? Rocky responde…",
    ["My name is Rocky.", "It is blue.", "Good night."],
    0,
    "Meet the team",
    "waving",
    "Ilustración: el equipo saluda en el puerto.",
  );
  e["1"][1][3] = ex(
    "¿Qué significa I’m Simba?",
    ["Adiós, Simba.", "Soy Simba.", "Simba salta."],
    1,
    "Meet the team",
    "happy",
    "Ilustración: Simba, contenta, con su pelota roja.",
  );
  e["1"][2][1] = ex(
    "What color is it? 🔵",
    ["It’s red.", "It’s blue.", "It’s green."],
    1,
    "The color door",
    "blueicon",
    "Ilustración: un icono azul.",
  );

  // Unidad 3: ninguna pregunta puede depender de "el cuento".
  const desayuno = (v, i) =>
    (e["3"][v][i] = ex(
      "Mira la imagen: es de mañana y desayunan. Elige.",
      ["In the morning", "At midnight", "At night"],
      0,
      "My day, my night",
      "breakfast",
      "Ilustración: Simba, Emma y Rocky desayunan por la mañana.",
    ));
  desayuno(0, 2);
  desayuno(1, 0);
}
