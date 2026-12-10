// CONTENIDO de las 18 clases de YOUNGSTER Rookie (datos, sin lógica de pantalla).
// Fuente: Prompt_Youngster_Rookie_VSCode.md. Las 30 microlecciones del libro original se
// CONSERVAN: cada clase las referencia por su id ("0.1") y les suma bloques nuevos.
//
// Identidad: cada clase, bloque e ítem tiene un id ESTABLE. El avance del niño se guarda por
// esos ids, nunca por la posición en un arreglo: no renombrarlos ni reutilizarlos.

const UNIDADES = [
  "zero",
  "one",
  "two",
  "three",
  "four",
  "five",
  "six",
  "seven",
  "eight",
  "nine",
  "ten",
  "eleven",
  "twelve",
  "thirteen",
  "fourteen",
  "fifteen",
  "sixteen",
  "seventeen",
  "eighteen",
  "nineteen",
];
const DECENAS = [
  "",
  "",
  "twenty",
  "thirty",
  "forty",
  "fifty",
  "sixty",
  "seventy",
  "eighty",
  "ninety",
];

export function cardinal(n) {
  if (n === 100) return "one hundred";
  if (n < 20) return UNIDADES[n];
  const d = DECENAS[Math.floor(n / 10)];
  return n % 10 === 0 ? d : `${d}-${UNIDADES[n % 10]}`;
}

const ORDINAL_IRREGULAR = {
  one: "first",
  two: "second",
  three: "third",
  five: "fifth",
  eight: "eighth",
  nine: "ninth",
  twelve: "twelfth",
};

export function ordinal(n) {
  const palabra = cardinal(n);
  const partes = palabra.split("-");
  let ultima = partes.pop();
  ultima =
    ORDINAL_IRREGULAR[ultima] ??
    (ultima.endsWith("y") ? `${ultima.slice(0, -1)}ieth` : `${ultima}th`);
  return [...partes, ultima].join("-");
}

export function sufijoOrdinal(n) {
  const s = n % 100 >= 11 && n % 100 <= 13 ? "th" : (["th", "st", "nd", "rd"][n % 10] ?? "th");
  return `${n}${s}`;
}

const rango = (a, b) => Array.from({ length: b - a + 1 }, (_, i) => a + i);

// ── Constructores de bloques ────────────────────────────────────────────────
const micro = (id) => ({ t: "micro", ref: id });
/** Tarjetas de enseñanza: palabra aislada y, si la hay, frase modelo. [en, es, frase, visual] */
const cards = (id, titulo, filas, extra = {}) => ({
  t: "cards",
  id,
  titulo,
  ...extra,
  items: filas.map(([en, es, frase, visual]) => ({
    en,
    es: es ?? "",
    frase: frase ?? "",
    visual: visual ?? "",
  })),
});
/** Elegir una respuesta. [consigna, opciones, índice correcto, {audio, visual, tip}] */
const choose = (id, titulo, filas, extra = {}) => ({
  t: "choose",
  id,
  titulo,
  ...extra,
  items: filas.map(([prompt, opts, answer, mas], i) => ({
    id: `${id}.${i + 1}`,
    prompt,
    opts,
    answer,
    ...(mas ?? {}),
  })),
});
/** Escribir la respuesta. [consigna, [aceptadas], {visual}] */
const write = (id, titulo, filas, extra = {}) => ({
  t: "write",
  id,
  titulo,
  ...extra,
  items: filas.map(([prompt, answers, mas], i) => ({
    id: `${id}.${i + 1}`,
    prompt,
    answers,
    ...(mas ?? {}),
  })),
});
/** Letras revueltas: [palabra, pista visual]. Las letras salen DE la solución. */
const unscramble = (id, titulo, filas, extra = {}) => ({
  t: "unscramble",
  id,
  titulo,
  ...extra,
  items: filas.map(([word, visual], i) => ({ id: `${id}.${i + 1}`, word, visual: visual ?? "" })),
});
/** Ordenar palabras de una oración. */
const order = (id, titulo, frases, extra = {}) => ({
  t: "order",
  id,
  titulo,
  ...extra,
  items: frases.map((s, i) => ({ id: `${id}.${i + 1}`, sentence: s })),
});
const match = (id, titulo, pairs, extra = {}) => ({ t: "match", id, titulo, pairs, ...extra });
/** Clasificar: cada elemento puede pertenecer a VARIAS categorías. [texto, [índices válidos]] */
const sort = (id, titulo, categorias, filas, extra = {}) => ({
  t: "sort",
  id,
  titulo,
  categorias,
  ...extra,
  items: filas.map(([text, ok], i) => ({ id: `${id}.${i + 1}`, text, ok })),
});
/** Producción libre: se guarda, no se califica automáticamente. */
const note = (id, titulo, prompt, extra = {}) => ({ t: "note", id, titulo, prompt, ...extra });
const aviso = (texto) => ({ t: "info", texto });

// ── Listas ──────────────────────────────────────────────────────────────────
const GRANJA = [
  ["duck", "pato", "🦆"],
  ["turkey", "pavo", "🦃"],
  ["goat", "cabra", "🐐"],
  ["rabbit", "conejo", "🐇"],
  ["cow", "vaca", "🐄"],
  ["dog", "perro", "🐕"],
  ["pig", "cerdo", "🐖"],
  ["horse", "caballo", "🐎"],
  ["sheep", "oveja", "🐑"],
  ["rooster", "gallo", "🐓"],
  ["bull", "toro", "🐂"],
  ["mule", "mula", ""],
];
const FRUTAS = [
  ["strawberry", "fresa / frutilla", "🍓"],
  ["banana", "banano / plátano", "🍌"],
  ["watermelon", "sandía", "🍉"],
  ["apple", "manzana", "🍎"],
  ["orange", "naranja", "🍊"],
  ["mango", "mango", "🥭"],
  ["coconut", "coco", "🥥"],
];
/** [país, nacionalidad(es), latitud, longitud] */
export const PAISES = [
  ["Chile", ["Chilean"], -33, -71],
  ["Colombia", ["Colombian"], 4, -73],
  ["Ecuador", ["Ecuadorian"], -1, -78],
  ["Peru", ["Peruvian"], -10, -75],
  ["Brazil", ["Brazilian"], -10, -52],
  ["Spain", ["Spanish"], 40, -4],
  ["Italy", ["Italian"], 43, 12],
  ["Paraguay", ["Paraguayan"], -23, -58],
  ["Argentina", ["Argentinian", "Argentine"], -36, -64],
  ["Cuba", ["Cuban"], 22, -79],
  ["United States", ["American"], 39, -98],
  ["France", ["French"], 47, 2],
  ["Canada", ["Canadian"], 57, -106],
  ["Germany", ["German"], 51, 10],
  ["Bolivia", ["Bolivian"], -17, -65],
  ["Uruguay", ["Uruguayan"], -33, -56],
];
const COLORES = [
  ["yellow", "amarillo", "#f6d32d"],
  ["blue", "azul", "#2864c8"],
  ["red", "rojo", "#d63031"],
  ["white", "blanco", "#ffffff"],
  ["green", "verde", "#2e9e4f"],
  ["orange", "naranja", "#f58a1f"],
  ["brown", "café / marrón", "#7a4a21"],
  ["gray / grey", "gris", "#8b939c"],
  ["pink", "rosado", "#f58fb8"],
  ["sky blue", "celeste", "#8fd3f4"],
  ["purple", "morado", "#7e4bb3"],
];
const ANIMALES = [
  ["cat", "gato", "🐈"],
  ["frog", "rana", "🐸"],
  ["pig", "cerdo", "🐖"],
  ["dog", "perro", "🐕"],
  ["zebra", "cebra", "🦓"],
  ["hippo", "hipopótamo", "🦛"],
  ["octopus", "pulpo", "🐙"],
  ["whale", "ballena", "🐋"],
  ["panda", "panda", "🐼"],
  ["snail", "caracol", "🐌"],
  ["cow", "vaca", "🐄"],
  ["bee", "abeja", "🐝"],
  ["bat", "murciélago", "🦇"],
  ["crocodile", "cocodrilo", "🐊"],
  ["rabbit", "conejo", "🐇"],
  ["starfish", "estrella de mar", ""],
  ["camel", "camello", "🐫"],
  ["lizard", "lagartija", "🦎"],
  ["rhino", "rinoceronte", "🦏"],
  ["horse", "caballo", "🐎"],
  ["bear", "oso", "🐻"],
  ["sheep", "oveja", "🐑"],
  ["turtle", "tortuga", "🐢"],
  ["snake", "serpiente", "🐍"],
];
const LETRAS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ".split("");
/** Palabra ejemplo de cada letra, para distinguir el NOMBRE de la letra de su sonido inicial. */
const EJEMPLO = {
  A: "apple",
  B: "banana",
  C: "cat",
  D: "dog",
  E: "egg",
  F: "frog",
  G: "goat",
  H: "horse",
  I: "igloo",
  J: "jacket",
  K: "kite",
  L: "lizard",
  M: "moose",
  N: "nest",
  O: "octopus",
  P: "peacock",
  Q: "queen",
  R: "rabbit",
  S: "snake",
  T: "turtle",
  U: "umbrella",
  V: "van",
  W: "whale",
  X: "box (final)",
  Y: "yellow",
  Z: "zebra",
};
const MESES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
];
const DIAS = ["Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday", "Sunday"];
const CELEBRACIONES = [
  ["Thanksgiving", "Día de Acción de Gracias (EE. UU. y Canadá, en fechas distintas)"],
  ["Christmas", "Navidad"],
  ["New Year’s Eve", "Víspera de Año Nuevo"],
  ["Easter", "Pascua (la fecha cambia cada año)"],
  ["Valentine’s Day", "Día de San Valentín"],
  ["birthday", "cumpleaños (celebración personal, no es feriado)"],
  ["Mother’s Day", "Día de la Madre (cambia según el país)"],
  ["April Fools’ Day", "Día de las bromas"],
  ["Carnival", "Carnaval (fechas y costumbres cambian)"],
  ["Labor Day", "Día del Trabajo (fecha distinta según el país)"],
  ["Children’s Day", "Día del Niño (fecha distinta según el país)"],
  ["Halloween", "Noche de brujas"],
];
const ROPA = [
  ["umbrella", "paraguas", "☂️"],
  ["raincoat", "impermeable", ""],
  ["rain boots", "botas de lluvia", ""],
  ["cap", "gorra", "🧢"],
  ["hat", "sombrero", "👒"],
  ["shorts", "pantalón corto", "🩳"],
  ["sunglasses", "gafas de sol", "🕶️"],
  ["T-shirt", "camiseta", "👕"],
  ["pants / trousers", "pantalones", "👖"],
  ["coat", "abrigo", "🧥"],
  ["gloves", "guantes", "🧤"],
  ["scarf", "bufanda", "🧣"],
  ["sweater", "suéter", ""],
  ["socks", "calcetines / medias", "🧦"],
  ["jacket", "chaqueta", ""],
];

const tarjetas = (id, titulo, lista, frase) =>
  cards(
    id,
    titulo,
    lista.map(([en, es, v]) => [en, es, frase ? frase(en) : "", v]),
  );
const articulo = (w) => (/^[aeiou]/i.test(w) ? "an" : "a");

// ── Las 18 clases ───────────────────────────────────────────────────────────
export function clases() {
  return [
    {
      id: "yr-c01",
      n: 1,
      unit: 0,
      title: "Presentación y Welcome",
      goal: "Introduce yourself: name, age, favorite movie and food.",
      blocks: [
        micro("0.1"),
        micro("1.2"),
        cards("c01.about", "About me", [
          ["My name is…", "Me llamo…", "My name is Alex."],
          ["I am … years old.", "Tengo … años.", "I am twelve years old."],
          [
            "My favorite movie is…",
            "Mi película favorita es…",
            "My favorite movie is a space adventure.",
          ],
          ["My favorite food is…", "Mi comida favorita es…", "My favorite food is pasta."],
        ]),
        cards("c01.sweets", "Sweet treats", [
          ["cookie", "galleta", "It’s a cookie.", "🍪"],
          ["lollipop", "paleta / chupetín", "It’s a lollipop.", "🍭"],
          ["chocolate", "chocolate", "It’s chocolate.", "🍫"],
          ["marshmallow", "malvavisco", "It’s a marshmallow.", ""],
        ]),
        micro("0.2"),
        cards("c01.colors", "Colors in a sentence", [
          ["red", "rojo", "It’s red.", "#d63031"],
          ["blue", "azul", "It’s blue.", "#2864c8"],
          ["yellow", "amarillo", "It’s yellow.", "#f6d32d"],
          ["green", "verde", "It’s green.", "#2e9e4f"],
        ]),
        aviso(
          "En el muelle: Alex acaba de llegar a la isla. Emma cuenta los pases de explorador porque cada persona necesita uno para entrar a las estaciones.",
        ),
        micro("0.3"),
        micro("0.4"),
        note(
          "c01.me",
          "Your profile",
          "Write four sentences: My name is… / I am … years old. / My favorite movie is… / My favorite food is…. You can invent the data.",
        ),
      ],
    },
    {
      id: "yr-c02",
      n: 2,
      unit: 0,
      title: "Tecnología y comandos",
      goal: "Understand the basic commands of an online class.",
      blocks: [
        cards("c02.words", "Class technology", [
          ["computer", "computador", "This is my computer.", "💻"],
          ["microphone", "micrófono", "Turn on your microphone.", "🎤"],
          ["audio", "audio / sonido", "Can you hear the audio?", "🔊"],
          ["camera on", "cámara encendida", "My camera is on.", "📷"],
          ["camera off", "cámara apagada", "My camera is off.", "📷🚫"],
          ["mute", "silenciar el micrófono", "Please mute your microphone.", "🔇"],
          ["unmute", "activar el micrófono", "Please unmute your microphone.", "🎙️"],
        ]),
        cards("c02.commands", "Commands", [
          ["Raise your hand.", "Levanta la mano.", "", "✋"],
          ["Listen.", "Escucha.", "", "👂"],
          ["Turn on your camera.", "Enciende tu cámara.", "", "📷"],
          ["Turn on your microphone.", "Enciende tu micrófono.", "", "🎤"],
          ["Write in the chat.", "Escribe en el chat.", "", "💬"],
        ]),
        aviso(
          "Para resolver estas actividades NO tienes que encender tu cámara ni tu micrófono: solo elige el ícono.",
        ),
        choose(
          "c02.listen",
          "Listen and choose the icon",
          [
            ["Listen to the command.", ["✋", "👂", "💬"], 0, { audio: "Raise your hand." }],
            ["Listen to the command.", ["📷", "💬", "👂"], 1, { audio: "Write in the chat." }],
            ["Listen to the command.", ["🎤", "✋", "📷"], 2, { audio: "Turn on your camera." }],
            [
              "Listen to the command.",
              ["💬", "🎤", "👂"],
              1,
              { audio: "Turn on your microphone." },
            ],
            ["Listen to the command.", ["👂", "✋", "💬"], 0, { audio: "Listen." }],
          ],
          { escucha: true },
        ),
        choose("c02.mute", "Mute or unmute?", [
          [
            "There is a lot of noise at home. Your teammate is speaking. You…",
            ["mute", "unmute"],
            0,
          ],
          ["It is your turn to speak. You…", ["mute", "unmute"], 1],
          ["🔇 This icon means your microphone is…", ["muted", "unmuted"], 0],
        ]),
        order("c02.order", "Build the command", ["Turn on your camera.", "Write in the chat."]),
      ],
    },
    {
      id: "yr-c03",
      n: 3,
      unit: 0,
      title: "Farm animals",
      goal: "Name farm animals and count them.",
      blocks: [
        tarjetas("c03.words", "On the farm", GRANJA, (w) =>
          w === "sheep" ? "There are two sheep." : `This is ${articulo(w)} ${w}.`,
        ),
        aviso(
          "No todas las granjas tienen todos estos animales. “Sheep” no cambia en plural: one sheep, three sheep.",
        ),
        micro("1.7"),
        choose(
          "c03.listen",
          "Listen and choose the picture",
          [
            ["Which animal do you hear?", ["🦆", "🐄", "🐖", "🐓"], 0, { audio: "duck" }],
            ["Which animal do you hear?", ["🐎", "🐐", "🦃", "🐕"], 1, { audio: "goat" }],
            ["Which animal do you hear?", ["🐖", "🐑", "🐓", "🐂"], 2, { audio: "rooster" }],
            ["Which animal do you hear?", ["🐇", "🐄", "🦆", "🦃"], 3, { audio: "turkey" }],
            ["Which animal do you hear?", ["🐑", "🐎", "🐕", "🐖"], 0, { audio: "sheep" }],
          ],
          { escucha: true },
        ),
        choose("c03.count", "Count the animals", [
          [
            "How many ducks are there?",
            ["three", "four", "five"],
            1,
            { visual: "🦆🦆🦆🦆 🐄🐄", descripcion: "four ducks and two cows" },
          ],
          [
            "How many sheep are there?",
            ["six", "seven", "eight"],
            0,
            { visual: "🐑🐑🐑🐑🐑🐑 🐎", descripcion: "six sheep and one horse" },
          ],
          [
            "How many pigs are there?",
            ["eight", "nine", "ten"],
            2,
            { visual: "🐖🐖🐖🐖🐖🐖🐖🐖🐖🐖", descripcion: "ten pigs" },
          ],
          [
            "How many roosters are there?",
            ["one", "two", "three"],
            0,
            { visual: "🐓 🐐🐐🐐", descripcion: "one rooster and three goats" },
          ],
        ]),
        order("c03.order", "Build the sentence", ["There are three sheep.", "The horse is brown."]),
      ],
    },
    {
      id: "yr-c04",
      n: 4,
      unit: 0,
      title: "Fruits",
      goal: "Name fruits, count them and talk about your favorite one.",
      blocks: [
        tarjetas("c04.words", "Fruit basket", FRUTAS, (w) => `It’s ${articulo(w)} ${w}.`),
        aviso("Cuenta frutas enteras. Una rodaja (slice) de sandía no es una sandía entera."),
        choose("c04.count", "Count the whole fruits", [
          [
            "How many apples are in the basket?",
            ["five", "six", "seven"],
            0,
            { visual: "🧺 🍎🍎🍎🍎🍎 🍌🍌", descripcion: "five apples and two bananas" },
          ],
          [
            "How many bananas are in the basket?",
            ["two", "three", "four"],
            1,
            { visual: "🧺 🍌🍌🍌 🥭🥭🥭🥭", descripcion: "three bananas and four mangoes" },
          ],
          [
            "How many strawberries are there?",
            ["seven", "eight", "nine"],
            2,
            { visual: "🍓🍓🍓🍓🍓🍓🍓🍓🍓", descripcion: "nine strawberries" },
          ],
          [
            "How many coconuts are there?",
            ["one", "two", "three"],
            1,
            { visual: "🥥🥥 🍊🍊🍊", descripcion: "two coconuts and three oranges" },
          ],
        ]),
        cards("c04.favorite", "Favorite fruit", [
          ["What is your favorite fruit?", "¿Cuál es tu fruta favorita?"],
          ["My favorite fruit is mango.", "Mi fruta favorita es el mango."],
        ]),
        order("c04.order", "Build the conversation", [
          "What is your favorite fruit?",
          "My favorite fruit is watermelon.",
        ]),
        note("c04.me", "Your answer", "What is your favorite fruit? Write: My favorite fruit is…"),
      ],
    },
    {
      id: "yr-c05",
      n: 5,
      unit: 1,
      title: "Saludos, emociones y cardinales",
      goal: "Greet, say how you feel and count to one hundred.",
      blocks: [
        micro("1.1"),
        micro("1.2"),
        cards("c05.greet", "Greetings and goodbyes", [
          ["Hello!", "Saludo"],
          ["Good morning!", "Saludo de la mañana"],
          ["Good afternoon!", "Saludo de la tarde"],
          ["Good evening!", "Saludo al anochecer"],
          ["Good night!", "Despedida al irse o antes de dormir"],
          ["Nice to meet you.", "Mucho gusto"],
          ["Goodbye!", "Despedida"],
          ["How are you?", "¿Cómo estás?"],
        ]),
        cards("c05.feel", "Feelings", [
          ["angry", "enojado", "I am angry.", "😠"],
          ["surprised", "sorprendido", "I am surprised.", "😲"],
          ["excited", "entusiasmado", "I am excited.", "🤩"],
          ["scared", "asustado", "I am scared.", "😨"],
          ["happy", "feliz", "I am happy.", "😊"],
          ["sad", "triste", "I am sad.", "😢"],
        ]),
        match("c05.match", "Match the feeling and the face", [
          ["happy", "😊"],
          ["sad", "😢"],
          ["angry", "😠"],
          ["scared", "😨"],
          ["surprised", "😲"],
          ["excited", "🤩"],
        ]),
        choose("c05.sit", "What do you say or feel?", [
          [
            "You arrive at the club at 7 p.m. You say…",
            ["Good evening!", "Good night!", "Good morning!"],
            0,
          ],
          [
            "You are going to bed. You say…",
            ["Good evening!", "Good night!", "Nice to meet you."],
            1,
          ],
          [
            "Your team wins a prize you did not expect. You are…",
            ["surprised", "angry", "scared"],
            0,
          ],
          ["Your best friend moves to another city. You are…", ["excited", "sad", "happy"], 1],
          [
            "Tomorrow is the big trip and you cannot wait. You are…",
            ["scared", "angry", "excited"],
            2,
          ],
        ]),
        micro("1.5"),
        cards(
          "c05.tens",
          "Counting by tens",
          rango(1, 10).map((d) => [cardinal(d * 10), String(d * 10)]),
        ),
        { t: "numeros", id: "c05.numbers", titulo: "Cardinal numbers 1–100", desde: 1, hasta: 100 },
        write("c05.math", "Solve and write the number", [
          ["twenty + five = ? (write it in words)", ["twenty-five", "twenty five"]],
          ["forty + eight = ?", ["forty-eight", "forty eight"]],
          ["ninety − thirty = ?", ["sixty"]],
          ["fifty + fifty = ?", ["one hundred", "a hundred", "hundred"]],
        ]),
        choose("c05.tensunits", "Tens and units", [
          ["Which number has 6 tens and 3 units?", ["thirty-six", "sixty-three", "sixty"], 1],
          ["Which number has 8 tens and 0 units?", ["eight", "eighteen", "eighty"], 2],
          ["Order from smallest to biggest.", ["14, 40, 44", "40, 14, 44", "44, 40, 14"], 0],
        ]),
      ],
    },
    {
      id: "yr-c06",
      n: 6,
      unit: 1,
      title: "Países y nacionalidades",
      goal: "Say where you are from and your nationality.",
      blocks: [
        micro("1.3"),
        micro("1.4"),
        cards(
          "c06.words",
          "Countries and nationalities",
          PAISES.map(([p, n]) => [
            p,
            n.join(" / "),
            `I am from ${p === "United States" ? "the United States" : p}. I am ${n[0]}.`,
          ]),
        ),
        {
          t: "mapa",
          id: "c06.map",
          titulo: "Find the country on the map",
          preguntas: ["Chile", "Canada", "Spain", "Brazil", "Cuba", "Germany", "Peru", "Italy"],
        },
        write("c06.nat", "Write the nationality", [
          ["Italy → I am …", ["Italian"]],
          ["Argentina → She is …", ["Argentinian", "Argentine"]],
          ["France → He is …", ["French"]],
          ["Germany → I am …", ["German"]],
          ["the United States → She is …", ["American"]],
          ["Uruguay → We are …", ["Uruguayan"]],
        ]),
        choose("c06.kind", "Country or nationality?", [
          ["“Bolivia” is a…", ["country", "nationality"], 0],
          ["“Paraguayan” is a…", ["country", "nationality"], 1],
          ["“Canadian” is a…", ["country", "nationality"], 1],
          ["“Ecuador” is a…", ["country", "nationality"], 0],
        ]),
        aviso(
          "La nacionalidad no se adivina por la apariencia de una persona: se pregunta. Where are you from?",
        ),
      ],
    },
    {
      id: "yr-c07",
      n: 7,
      unit: 2,
      title: "Colores, animales y cardinales",
      goal: "Describe animals with colors and numbers.",
      blocks: [
        micro("1.6"),
        micro("1.7"),
        micro("1.5"),
        cards(
          "c07.colors",
          "All the colors",
          COLORES.map(([en, es, hex]) => [en, es, `It’s ${en.split(" / ")[0]}.`, hex]),
        ),
        tarjetas("c07.animals", "Animals", ANIMALES),
        match("c07.match", "Match the animal", [
          ["frog", "🐸"],
          ["zebra", "🦓"],
          ["octopus", "🐙"],
          ["whale", "🐋"],
          ["crocodile", "🐊"],
          ["turtle", "🐢"],
        ]),
        choose("c07.describe", "Choose the description", [
          ["🐸", ["a green frog", "a pink whale", "a purple camel"], 0],
          ["🦓", ["a brown bear", "a black and white zebra", "an orange cat"], 1],
          ["🐖", ["a green lizard", "a gray rhino", "a pink pig"], 2],
        ]),
        { t: "numeros", id: "c07.numbers", titulo: "Cardinal numbers 1–100", desde: 1, hasta: 100 },
        write("c07.count", "Write the number in words", [
          ["47", ["forty-seven", "forty seven"]],
          ["72", ["seventy-two", "seventy two"]],
          ["100", ["one hundred", "a hundred", "hundred"]],
        ]),
      ],
    },
    {
      id: "yr-c08",
      n: 8,
      unit: 2,
      title: "El alfabeto",
      goal: "Name the letters and spell words.",
      blocks: [
        micro("2.1"),
        aviso(
          "Cada letra tiene un NOMBRE (el que usas para deletrear) y un SONIDO dentro de las palabras. Toca la letra para oír su nombre y la palabra para oír el sonido inicial.",
        ),
        {
          t: "letras",
          id: "c08.letters",
          titulo: "The alphabet, letter by letter",
          items: LETRAS.map((L) => ({ letra: L, ejemplo: EJEMPLO[L] })),
        },
        cards("c08.words", "Animals to spell", [
          ["ostrich", "avestruz"],
          ["moose", "alce"],
          ["squirrel", "ardilla", "", "🐿️"],
          ["octopus", "pulpo", "", "🐙"],
          ["starfish", "estrella de mar"],
          ["lizard", "lagartija", "", "🦎"],
          ["peacock", "pavo real", "", "🦚"],
          ["mosquito", "mosquito", "", "🦟"],
        ]),
        unscramble("c08.unscramble", "Unscramble the animals", [
          ["ostrich"],
          ["moose"],
          ["squirrel"],
          ["octopus"],
          ["starfish"],
          ["lizard"],
          ["peacock"],
          ["mosquito"],
        ]),
        choose(
          "c08.listen",
          "Listen to the spelling",
          [
            [
              "Which word do you hear?",
              ["lizard", "wizard", "wizards"],
              0,
              { audio: "L. I. Z. A. R. D." },
            ],
            [
              "Which word do you hear?",
              ["mouse", "moose", "goose"],
              1,
              { audio: "M. O. O. S. E." },
            ],
            [
              "Which word do you hear?",
              ["pencil", "peanut", "peacock"],
              2,
              { audio: "P. E. A. C. O. C. K." },
            ],
          ],
          { escucha: true },
        ),
      ],
    },
    {
      id: "yr-c09",
      n: 9,
      unit: 2,
      title: "Sports and hobbies",
      goal: "Talk about sports and hobbies.",
      blocks: [
        micro("2.2"),
        micro("2.3"),
        cards("c09.words", "What do you like doing?", [
          ["playing tennis", "jugar tenis", "I like playing tennis.", "🎾"],
          ["playing video games", "jugar videojuegos", "I like playing video games.", "🎮"],
          ["riding a bike", "andar en bicicleta", "I like riding a bike.", "🚴"],
          ["skating", "patinar", "I like skating.", "🛼"],
          ["dancing", "bailar", "I like dancing.", "💃"],
          ["playing the piano", "tocar el piano", "I like playing the piano.", "🎹"],
          ["taking photos", "tomar fotos", "I like taking photos.", "📸"],
          ["watching TV", "ver televisión", "I like watching TV.", "📺"],
          ["listening to music", "escuchar música", "I like listening to music.", "🎧"],
          ["running", "correr", "I like running.", "🏃"],
          ["reading", "leer", "I like reading.", "📖"],
          ["swimming", "nadar", "I like swimming.", "🏊"],
          ["painting", "pintar", "I like painting.", "🎨"],
          ["playing basketball", "jugar baloncesto", "I like playing basketball.", "🏀"],
        ]),
        match("c09.match", "Match the picture and the phrase", [
          ["playing tennis", "🎾"],
          ["playing the piano", "🎹"],
          ["watching TV", "📺"],
          ["listening to music", "🎧"],
          ["painting", "🎨"],
          ["playing basketball", "🏀"],
        ]),
        sort(
          "c09.sort",
          "Sport, hobby or both?",
          ["Sport", "Hobby", "Both"],
          [
            ["playing basketball", [0, 2]],
            ["swimming", [0, 2]],
            ["running", [0, 2]],
            ["playing the piano", [1]],
            ["watching TV", [1]],
            ["reading", [1]],
            ["skating", [0, 2, 1]],
            ["dancing", [1, 2, 0]],
          ],
          {
            ayuda:
              "Muchas actividades son deporte y pasatiempo a la vez: “Both” es una respuesta válida cuando aplica.",
          },
        ),
        note(
          "c09.me",
          "Your free time",
          "Write two sentences: I like … and … / My hobby is … / My hobbies are …",
        ),
      ],
    },
    {
      id: "yr-c10",
      n: 10,
      unit: 2,
      title: "Acciones y habilidades",
      goal: "Say what people and animals can and can’t do.",
      blocks: [
        micro("2.4"),
        micro("2.5"),
        cards("c10.words", "Abilities", [
          ["swim", "nadar", "I can swim.", "🏊"],
          ["ride a bike", "andar en bicicleta", "I can ride a bike.", "🚲"],
          ["climb a tree", "trepar un árbol", "I can climb a tree.", "🌳"],
          ["speak English", "hablar inglés", "I can speak English.", "💬"],
          ["sing a song", "cantar", "I can sing a song.", "🎵"],
          ["clean my room", "limpiar mi cuarto", "I can clean my room.", "🧹"],
          ["take a bath", "bañarse", "I can take a bath.", "🛁"],
          ["dance", "bailar", "I can dance.", "💃"],
          ["draw a picture", "dibujar", "I can draw a picture.", "✏️"],
        ]),
        aviso(
          "Después de can y can’t va el verbo en su forma base: she can swim (no “can swims” ni “can to swim”).",
        ),
        choose("c10.can", "Can or can’t?", [
          ["A fish … swim.", ["can", "can’t"], 0],
          ["A fish … ride a bike.", ["can", "can’t"], 1],
          ["A monkey … climb a tree.", ["can", "can’t"], 0],
          ["A snail … sing a song.", ["can", "can’t"], 1],
          ["A whale … climb a tree.", ["can", "can’t"], 1],
        ]),
        choose("c10.base", "Choose the correct sentence", [
          [
            "Mia plays the piano very well.",
            ["She can plays the piano.", "She can play the piano.", "She can to play the piano."],
            1,
          ],
          [
            "Alex is learning. Today he draws a map.",
            ["He can draw a map.", "He cans draw a map.", "He can draws a map."],
            0,
          ],
        ]),
        note("c10.me", "What can you do?", "Write: I can … / I can’t …"),
      ],
    },
    {
      id: "yr-c11",
      n: 11,
      unit: 2,
      title: "Adjetivos para describir",
      goal: "Describe characters and objects respectfully.",
      blocks: [
        micro("2.6"),
        cards("c11.words", "Opposites and contrasts", [
          ["strong / weak", "fuerte / débil", "The rope is strong. The old branch is weak.", "🪢"],
          ["tall / short", "alto / bajo", "The tower is tall. The fence is short.", "🗼"],
          [
            "thin / fat",
            "delgado / gordo (úsalo con cuidado)",
            "This book is thin. That book is fat.",
            "📚",
          ],
          [
            "ugly / beautiful",
            "feo / bonito",
            "The cartoon monster says: I am ugly and beautiful!",
            "👾",
          ],
          ["young / old", "joven / viejo", "The puppy is young. The ship is old.", "🐶"],
          ["big / small", "grande / pequeño", "The suitcase is big. The bag is small.", "🧳"],
          [
            "intelligent / stupid",
            "inteligente / tonto (palabra ofensiva)",
            "The robot solves the puzzle. It is intelligent.",
            "🤖",
          ],
          [
            "shy / confident",
            "tímido / seguro de sí",
            "Dodo hides before singing: he feels shy today.",
            "🐦",
          ],
          ["fast / slow", "rápido / lento", "The train is fast. The snail is slow.", "🐌"],
        ]),
        aviso(
          "Fat, ugly y stupid pueden herir. Reconócelas, pero no las uses para describir a compañeros, cuerpos ni a ti. Puedes decir: heavy, different, “not sure yet”. Shy y confident no son opuestos exactos: dependen de la situación.",
        ),
        choose("c11.cases", "The suitcases", [
          [
            "🧳 (a huge suitcase) 👜 (a tiny bag). The suitcase is…",
            ["big", "small"],
            0,
            { visual: "🧳 👜" },
          ],
          ["The bag is…", ["big", "small"], 1],
          ["The old map has yellow paper and holes. It is…", ["young", "old"], 1],
          ["The rocket arrives in two seconds. It is…", ["fast", "slow"], 0],
        ]),
        choose("c11.story", "Read the situation", [
          [
            "It is Sam’s first day. Sam speaks very quietly and waits before joining. Today Sam feels…",
            ["shy", "confident"],
            0,
          ],
          [
            "Mia practised a lot. She raises her hand and presents first. She feels…",
            ["shy", "confident"],
            1,
          ],
          [
            "The robot reads the clues and opens the lock. In this story it is…",
            ["intelligent", "weak"],
            0,
          ],
        ]),
        note(
          "c11.me",
          "Describe an object",
          "Describe your backpack or an imaginary suitcase with three adjectives.",
        ),
      ],
    },
    {
      id: "yr-c12",
      n: 12,
      unit: null,
      after: 2,
      title: "Repaso 0–2 y Pop Quiz",
      evaluacion: "pop",
      goal: "Review Welcome, Unit 1 and Unit 2, then try the Pop Quiz.",
      blocks: [
        aviso("Repaso para practicar sin gastar intentos. El Pop Quiz está al final."),
        write("c12.profile", "Complete the profile", [
          ["My name ___ Sofia.", ["is"]],
          ["I ___ twelve years old.", ["am"]],
          ["I am ___ Ecuador.", ["from"]],
        ]),
        choose("c12.odd", "Odd one out", [
          ["Which one is not a farm animal here?", ["cow", "sheep", "octopus", "goat"], 2],
          ["Which one is not a feeling?", ["happy", "banana", "sad", "scared"], 1],
          ["Which one is a goodbye?", ["Good night!", "Good morning!", "Nice to meet you."], 0],
        ]),
        choose("c12.faces", "Faces in context", [
          ["Her ice cream falls on the floor. 😢 She is…", ["sad", "excited"], 0],
          ["A box jumps and says “Boo!”. 😨 He is…", ["bored", "scared"], 1],
        ]),
        sort(
          "c12.country",
          "Country or nationality?",
          ["Country", "Nationality"],
          [
            ["Peru", [0]],
            ["Chilean", [1]],
            ["Spain", [0]],
            ["Brazilian", [1]],
          ],
        ),
        sort(
          "c12.habitat",
          "Where can it live?",
          ["Water", "Land", "Air"],
          [
            ["whale", [0]],
            ["frog", [0, 1]],
            ["camel", [1]],
            ["bee", [2, 1]],
            ["crocodile", [0, 1]],
            ["bat", [2, 1]],
          ],
          { ayuda: "Algunos animales viven en más de un lugar: cualquiera de ellos es correcto." },
        ),
        choose("c12.numbers", "Number sequences", [
          ["ten, twenty, thirty, …", ["thirty-one", "forty", "fourteen"], 1],
          ["fifteen, sixteen, seventeen, …", ["eighteen", "eighty", "nineteen"], 0],
        ]),
        unscramble("c12.animals", "Unscramble", [
          ["zebra", "🦓"],
          ["turtle", "🐢"],
          ["rabbit", "🐇"],
        ]),
        sort(
          "c12.sports",
          "Sport, hobby or both?",
          ["Sport", "Hobby", "Both"],
          [
            ["swimming", [0, 2]],
            ["painting", [1]],
            ["playing tennis", [0, 2]],
          ],
        ),
        sort(
          "c12.adj",
          "What does it describe?",
          ["Size", "Speed", "Age"],
          [
            ["big", [0]],
            ["fast", [1]],
            ["young", [2]],
            ["small", [0]],
            ["slow", [1]],
            ["old", [2]],
          ],
        ),
      ],
    },
    {
      id: "yr-c13",
      n: 13,
      unit: 3,
      title: "Ordinales y posiciones",
      goal: "Use ordinal numbers from first to thirty-first.",
      blocks: [
        micro("3.1"),
        micro("3.5"),
        {
          t: "ordinales",
          id: "c13.ordinals",
          titulo: "Ordinals 1st–31st",
          items: rango(1, 31).map((n) => ({ corto: sufijoOrdinal(n), palabra: ordinal(n) })),
        },
        aviso(
          "Atención a first, second, third, fifth, eighth, ninth, twelfth, twentieth, twenty-first, thirtieth y thirty-first. 11th, 12th y 13th terminan en “th”.",
        ),
        choose(
          "c13.race",
          "The fruit race: 🏁 🍌 🍎 🍓 🍊 🥭 (🍌 is in front)",
          [
            ["Which fruit is first?", ["🍌", "🍎", "🥭"], 0],
            ["Which fruit is third?", ["🍊", "🍓", "🍎"], 1],
            ["The mango is…", ["fourth", "fifth", "third"], 1],
            ["The apple is…", ["second", "first", "fourth"], 0],
          ],
          { visual: "🏁 1·🍌 2·🍎 3·🍓 4·🍊 5·🥭" },
        ),
        match("c13.match", "Match number and word", [
          ["12th", "twelfth"],
          ["20th", "twentieth"],
          ["21st", "twenty-first"],
          ["30th", "thirtieth"],
          ["3rd", "third"],
          ["9th", "ninth"],
        ]),
        write("c13.write", "Write the ordinal in words", [
          ["2nd", ["second"]],
          ["5th", ["fifth"]],
          ["8th", ["eighth"]],
          ["13th", ["thirteenth"]],
          ["31st", ["thirty-first", "thirty first"]],
        ]),
      ],
    },
    {
      id: "yr-c14",
      n: 14,
      unit: 3,
      title: "Días, meses, fechas y celebraciones",
      goal: "Talk about days, months, dates and celebrations.",
      blocks: [
        micro("3.2"),
        micro("3.3"),
        micro("3.4"),
        micro("3.5"),
        micro("3.6"),
        micro("3.7"),
        cards(
          "c14.days",
          "Days of the week",
          DIAS.map((d) => [d, "", `Today is ${d}.`]),
        ),
        choose("c14.schedule", "School days and weekend", [
          ["Saturday and Sunday are…", ["the weekend", "school days"], 0],
          ["The day after Tuesday is…", ["Thursday", "Wednesday", "Monday"], 1],
          ["The day before Friday is…", ["Thursday", "Saturday", "Sunday"], 0],
        ]),
        unscramble("c14.unscramble", "Unscramble the days", [
          ["monday"],
          ["tuesday"],
          ["thursday"],
          ["saturday"],
        ]),
        cards(
          "c14.months",
          "Months of the year",
          MESES.map((m, i) => [m, `mes ${i + 1}`, `My birthday is in ${m}.`]),
        ),
        aviso(
          "En este libro las fechas se escriben mes + día (May 3 = May third). En inglés británico se escribe día + mes (3 May): las dos son correctas. Puedes inventar tu cumpleaños; no necesitamos tu año de nacimiento.",
        ),
        choose(
          "c14.birthdays",
          "Birthday board: Mia — April 2 · Alex — July 21 · Sam — October 30",
          [
            ["When is Mia’s birthday?", ["April second", "April twelfth", "July second"], 0],
            ["Whose birthday is July twenty-first?", ["Sam", "Alex", "Mia"], 1],
            ["Sam’s birthday is on October…", ["thirteenth", "third", "thirtieth"], 2],
          ],
        ),
        write("c14.dates", "Write the date as you say it", [
          ["July 25 → July twenty-…", ["fifth", "twenty-fifth", "july twenty-fifth"]],
          ["May 1 → May …", ["first"]],
        ]),
        cards(
          "c14.party",
          "Celebrations",
          CELEBRACIONES.map(([en, es]) => [en, es]),
        ),
        {
          t: "decorar",
          id: "c14.room",
          titulo: "Decorate the party room",
          ayuda:
            "Toca una decoración para ponerla o quitarla. No hay una única forma correcta: elige al menos tres y di qué celebran.",
          piezas: [
            ["🎈", "balloons"],
            ["🎂", "cake"],
            ["🎁", "present"],
            ["🕯️", "candles"],
            ["🎄", "tree"],
            ["🎃", "pumpkin"],
            ["💐", "flowers"],
            ["🎉", "confetti"],
          ],
          minimo: 3,
        },
        note(
          "c14.invite",
          "Your invitation",
          "Write an invitation for an imaginary celebration with a day, a month and a date.",
        ),
      ],
    },
    {
      id: "yr-c15",
      n: 15,
      unit: 4,
      title: "Estaciones y tiempo",
      goal: "Describe seasons, weather and temperature.",
      blocks: [
        micro("4.1"),
        micro("4.2"),
        micro("4.5"),
        cards("c15.weather", "Weather", [
          ["sunny", "soleado", "It’s sunny.", "☀️"],
          ["cloudy", "nublado", "It’s cloudy.", "☁️"],
          ["stormy", "tormentoso", "It’s stormy.", "⛈️"],
          ["windy", "ventoso", "It’s windy.", "🌬️"],
          ["snowy", "nevado", "It’s snowy.", "🌨️"],
          ["rainy", "lluvioso", "It’s rainy.", "🌧️"],
          ["foggy", "con neblina", "It’s foggy.", "🌫️"],
          ["hot", "caluroso", "It’s hot.", "🥵"],
          ["cold", "frío", "It’s cold.", "🥶"],
        ]),
        cards("c15.things", "In the sky and on the ground", [
          ["rainbow", "arcoíris", "There is a rainbow.", "🌈"],
          ["rain", "lluvia", "There is rain.", "🌧️"],
          ["clouds", "nubes", "There are clouds.", "☁️"],
          ["sun", "sol", "The sun is bright.", "☀️"],
          ["snow", "nieve", "There is snow.", "❄️"],
          ["snowman / snowmen", "muñeco(s) de nieve", "There are two snowmen.", "⛄"],
          ["snowflake", "copo de nieve", "This is a snowflake.", "❄️"],
          ["wind", "viento", "The wind is strong.", "🌬️"],
          ["leaves", "hojas", "The leaves are orange.", "🍂"],
          ["lightning", "relámpago(s)", "There is lightning.", "⚡"],
          ["thunder", "trueno", "I can hear thunder.", "🌩️"],
        ]),
        aviso(
          "Rainbow es un sustantivo: “There is a rainbow” (no “It’s rainbow”). Lightning no lleva plural. Las estaciones cambian según el hemisferio (en Chile el verano empieza en diciembre) y en muchos lugares se habla de temporada de lluvias y temporada seca.",
        ),
        choose("c15.riddle", "Weather riddles", [
          ["I am white and soft. You can make a person with me.", ["rain", "snow", "wind"], 1],
          ["You see me after rain, with many colors.", ["a rainbow", "a cloud", "thunder"], 0],
          ["You cannot see far. Everything looks gray and soft.", ["sunny", "windy", "foggy"], 2],
        ]),
        choose(
          "c15.compare",
          "Compare the scenes: A = ⛈️⚡🌧️   B = ☀️🍂🌬️",
          [
            ["Which scene is stormy?", ["A", "B"], 0],
            ["Which scene is windy and sunny?", ["A", "B"], 1],
            ["Where can you see lightning?", ["A", "B"], 0],
          ],
          { visual: "A  ⛈️⚡🌧️      B  ☀️🍂🌬️" },
        ),
        {
          t: "mapaclima",
          id: "c15.map",
          titulo: "Weather map of the island",
          zonas: [
            ["North beach", "☀️", "sunny"],
            ["Mountain", "🌨️", "snowy"],
            ["Forest", "🌫️", "foggy"],
            ["Harbor", "🌬️", "windy"],
          ],
        },
        {
          t: "termometro",
          id: "c15.thermo",
          titulo: "Thermometer",
          retos: [
            ["Show a hot day.", "hot"],
            ["Show a cold day.", "cold"],
          ],
        },
      ],
    },
    {
      id: "yr-c16",
      n: 16,
      unit: 4,
      title: "Ropa y accesorios",
      goal: "Choose clothes for the weather and use this, that, these, those.",
      blocks: [
        micro("4.3"),
        micro("4.4"),
        cards(
          "c16.words",
          "Clothes and accessories",
          ROPA.map(([en, es, v]) => [en, es, "", v]),
        ),
        aviso(
          "Cap = gorra con visera; hat = sombrero. Socks, shorts, pants y gloves casi siempre van en plural.",
        ),
        {
          t: "vestir",
          id: "c16.dress",
          titulo: "Dress the explorer",
          escenarios: [
            {
              id: "rain",
              texto: "It is rainy and 12 °C. 🌧️",
              requeridos: [["raincoat", "umbrella"], ["rain boots"]],
              evitar: ["sunglasses", "shorts"],
            },
            {
              id: "beach",
              texto: "It is sunny and 30 °C at the beach. ☀️",
              requeridos: [["T-shirt"], ["cap", "hat", "sunglasses"]],
              evitar: ["coat", "scarf", "gloves", "sweater"],
            },
            {
              id: "snow",
              texto: "It is snowy and −2 °C. 🌨️",
              requeridos: [["coat", "jacket"], ["gloves", "scarf"], ["pants / trousers"]],
              evitar: ["shorts", "T-shirt"],
            },
          ],
          prendas: [
            "umbrella",
            "raincoat",
            "rain boots",
            "cap",
            "hat",
            "shorts",
            "sunglasses",
            "T-shirt",
            "pants / trousers",
            "coat",
            "gloves",
            "scarf",
            "sweater",
            "socks",
            "jacket",
          ],
        },
        write("c16.name", "Write the name", [
          ["What is this?", ["umbrella", "an umbrella"], { visual: "☂️" }],
          ["What are these?", ["socks"], { visual: "🧦" }],
          ["What is this?", ["scarf", "a scarf"], { visual: "🧣" }],
          ["What are these?", ["gloves"], { visual: "🧤" }],
          ["What is this?", ["coat", "a coat", "jacket", "a jacket"], { visual: "🧥" }],
        ]),
        cards("c16.demo", "This, that, these, those", [
          ["This cap is blue.", "uno, cerca", "", "🧢"],
          ["That cap is red.", "uno, lejos", "", "👉 🧢"],
          ["These socks are warm.", "varios, cerca", "", "🧦🧦"],
          ["Those socks are green.", "varios, lejos", "", "👉 🧦🧦"],
        ]),
        choose("c16.choose", "Near or far? One or many?", [
          ["One hat in your hand: … hat is big.", ["This", "That", "These"], 0, { visual: "🤲👒" }],
          [
            "Two boots at the door, far from you: … boots are wet.",
            ["These", "Those", "That"],
            1,
            { visual: "🧍 ———— 🚪👢👢" },
          ],
          [
            "Gloves you are wearing: … gloves are new.",
            ["This", "Those", "These"],
            2,
            { visual: "🧤" },
          ],
          [
            "One coat across the room: … coat is long.",
            ["That", "This", "Those"],
            0,
            { visual: "🧍 ———— 🧥" },
          ],
        ]),
        note("c16.outfit", "Pick your outfit for today", "Write: Today it is … I am wearing …"),
      ],
    },
    {
      id: "yr-c17",
      n: 17,
      unit: null,
      after: 4,
      title: "Repaso general",
      goal: "Review the whole expedition. Free practice: no attempts are used.",
      blocks: [
        micro("4.6"),
        choose("c17.hello", "Hello and numbers", [
          ["A new teammate arrives. You say…", ["Nice to meet you.", "Good night.", "Goodbye."], 0],
          ["Your name?", ["My name is Alex.", "I am twelve.", "I am from Chile."], 0],
          ["sixty + seven =", ["sixty-seven", "seventy-six", "sixteen"], 0],
          ["A person from Germany is…", ["French", "German", "Spanish"], 1],
        ]),
        choose("c17.world", "Animals, letters and actions", [
          ["It has eight arms.", ["octopus", "whale", "camel"], 0],
          ["How do you spell BEE?", ["B-E-E", "B-I-I", "P-E-E"], 0],
          ["She can … a tree.", ["climbs", "climb", "climbing"], 1],
          ["The snail is very…", ["fast", "slow", "tall"], 1],
        ]),
        choose("c17.race", "Race and dates", [
          ["The runner who arrives before everyone is…", ["first", "third", "last"], 0],
          ["December 31 is December…", ["thirty-first", "thirtieth", "thirteenth"], 0],
        ]),
        choose("c17.days", "Day clues", [
          ["I come after Sunday.", ["Monday", "Saturday", "Tuesday"], 0],
          ["I am in the middle of Monday–Friday.", ["Tuesday", "Wednesday", "Thursday"], 1],
        ]),
        choose("c17.year", "The year", [
          ["The month after August is…", ["July", "September", "October"], 1],
          ["The first month is…", ["January", "March", "December"], 0],
        ]),
        choose("c17.box", "Mystery box of the seasons", [
          ["🍂 + 🌬️ + a scarf. The season is…", ["fall / autumn", "summer"], 0],
          ["🌸 + 🐝. The season is…", ["winter", "spring"], 1],
        ]),
        choose(
          "c17.clothes",
          "Listen and choose the clothes",
          [
            ["Choose what you hear.", ["🧣", "🧤", "🧦"], 0, { audio: "scarf" }],
            ["Choose what you hear.", ["👕", "🩳", "👖"], 1, { audio: "shorts" }],
          ],
          { escucha: true },
        ),
        choose("c17.wrong", "What is not a good idea?", [
          [
            "It is 31 °C at the beach. Which item is not a good idea?",
            ["a T-shirt", "sunglasses", "a thick coat"],
            2,
          ],
          [
            "It is snowing in the mountain. Which is not a good idea?",
            ["shorts", "gloves", "a scarf"],
            0,
          ],
        ]),
        cards("c17.daynight", "Day and night (get ready for the Level Up)", [
          ["day", "día", "It is day.", "🌞"],
          ["night", "noche", "It is night.", "🌙"],
          ["moon", "luna", "The moon is in the sky.", "🌙"],
          ["star", "estrella", "I can see a star.", "⭐"],
          ["bed", "cama", "The bed is big.", "🛏️"],
          ["lamp", "lámpara", "Turn on the lamp.", "💡"],
          ["alarm clock", "despertador", "The alarm clock rings.", "⏰"],
          ["toothbrush", "cepillo de dientes", "This is my toothbrush.", "🪥"],
          ["breakfast", "desayuno", "I eat breakfast in the morning.", "🥣"],
        ]),
        note(
          "c17.talk",
          "Your expedition in six sentences",
          "Write six sentences: greeting, country, animal, ability, favorite day and weather.",
        ),
      ],
    },
    {
      id: "yr-c18",
      n: 18,
      unit: null,
      after: 4,
      title: "Level Up",
      evaluacion: "levelup",
      goal: "Show what you learned in Rookie.",
      blocks: [],
    },
  ];
}

// ── Evaluaciones acumulativas: BANCO PROPUESTO ──────────────────────────────
// El CSV del catálogo tiene las filas pero NO las preguntas, y no se aportó el cuestionario
// anterior. Esto es una PROPUESTA para revisión académica; no es el cuestionario recuperado.
// Cada objetivo trae una variante por versión (A, B, C), así las tres quedan equivalentes.
const q = (prompt, opts, answer, extra = {}) => ({ prompt, opts, answer, ...extra });
const matriz = (objetivos) =>
  [0, 1, 2].map((v) => objetivos.map(([objetivo, variantes]) => ({ objetivo, ...variantes[v] })));

export const EVALUACIONES = {
  pop: {
    titulo: "Pop Quiz 0–2",
    estado: "propuesta",
    versiones: matriz([
      [
        "Responder en un diálogo",
        [
          q("“How are you?”", ["I am happy, thanks.", "I am from Chile.", "My name is Sam."], 0),
          q("“Where are you from?”", ["I am twelve.", "I am from Peru.", "I like tennis."], 1),
          q("“Nice to meet you.”", ["Good night.", "I can swim.", "Nice to meet you, too."], 2),
        ],
      ],
      [
        "Responder en un diálogo",
        [
          q("“Can you draw?”", ["Yes, I can.", "Yes, I am.", "I am drawing."], 0),
          q("“What’s your name?”", ["I am fine.", "My name is Mia.", "It is blue."], 1),
          q("“How old are you?”", ["I am from Cuba.", "I am happy.", "I am eleven."], 2),
        ],
      ],
      [
        "Emoción según la situación",
        [
          q("You get a surprise party. You are…", ["surprised", "angry", "sad"], 0),
          q("A big spider appears near your hand. You are…", ["excited", "scared", "happy"], 1),
          q("Your game was deleted. You are…", ["happy", "excited", "angry"], 2),
        ],
      ],
      [
        "Emoción según la situación",
        [
          q("Your pet is lost. You are…", ["sad", "excited", "surprised"], 0),
          q(
            "Tomorrow you travel with your friends and you can’t wait. You are…",
            ["sad", "excited", "angry"],
            1,
          ),
          q("You hear a good joke and laugh. You are…", ["scared", "sad", "happy"], 2),
        ],
      ],
      [
        "Reconocer un animal parcialmente visible",
        [
          q("Which animal is it?", ["zebra", "frog", "whale"], 0, { parcial: "🦓" }),
          q("Which animal is it?", ["bat", "turtle", "camel"], 1, { parcial: "🐢" }),
          q("Which animal is it?", ["bee", "pig", "octopus"], 2, { parcial: "🐙" }),
        ],
      ],
      [
        "Reconocer un animal parcialmente visible",
        [
          q("Which animal is it?", ["crocodile", "rabbit", "cow"], 0, { parcial: "🐊" }),
          q("Which animal is it?", ["cat", "panda", "snake"], 1, { parcial: "🐼" }),
          q("Which animal is it?", ["horse", "dog", "snail"], 2, { parcial: "🐌" }),
        ],
      ],
      [
        "Completar la letra que falta",
        [
          q("squi_rel", ["r", "l", "n"], 0),
          q("liz_rd", ["e", "a", "o"], 1),
          q("octop_s", ["o", "a", "u"], 2),
        ],
      ],
      [
        "Completar la letra que falta",
        [
          q("pea_ock", ["c", "k", "s"], 0),
          q("ostri_h", ["s", "c", "k"], 1),
          q("star_ish", ["v", "p", "f"], 2),
        ],
      ],
      [
        "Escuchar el deletreo",
        [
          q("Which word do you hear?", ["moose", "mouse", "goose"], 0, { audio: "M. O. O. S. E." }),
          q("Which word do you hear?", ["ship", "sheep", "shop"], 1, { audio: "S. H. E. E. P." }),
          q("Which word do you hear?", ["frag", "fork", "frog"], 2, { audio: "F. R. O. G." }),
        ],
      ],
      [
        "Lectura breve con acciones",
        [
          q(
            "“I can swim and I like reading. I can’t ride a bike.” What can’t the writer do?",
            ["ride a bike", "swim", "read"],
            0,
          ),
          q(
            "“Mia can sing. She likes painting. She can’t climb a tree.” What can Mia do?",
            ["climb a tree", "sing", "skate"],
            1,
          ),
          q(
            "“Alex likes running. He can dance, but he can’t draw.” What does Alex like?",
            ["drawing", "dancing", "running"],
            2,
          ),
        ],
      ],
    ]),
    produccion:
      "Describe the Monster: draw or imagine a monster. Write four sentences about its color, size, what it has and what it can do. Your advisor reviews it with the rubric; it is not graded automatically.",
  },
  levelup: {
    titulo: "Level Up",
    estado: "propuesta",
    versiones: matriz([
      [
        "Saludo (escucha)",
        [
          q(
            "Listen. When is it used?",
            ["in the morning", "before sleeping", "to say goodbye in the afternoon"],
            0,
            { audio: "Good morning!" },
          ),
          q(
            "Listen. When is it used?",
            ["when you wake up", "before sleeping", "to ask a name"],
            1,
            { audio: "Good night!" },
          ),
          q(
            "Listen. What is the best answer?",
            ["Good night.", "I am twelve.", "Nice to meet you, too."],
            2,
            { audio: "Nice to meet you." },
          ),
        ],
      ],
      [
        "Saludo (escucha)",
        [
          q("Listen and answer.", ["I’m fine, thanks.", "I’m from Italy.", "It’s Monday."], 0, {
            audio: "How are you?",
          }),
          q("Listen and answer.", ["I’m fine.", "My name is Sam.", "I’m ten."], 1, {
            audio: "What is your name?",
          }),
          q("Listen and answer.", ["It is sunny.", "I can swim.", "I am from Chile."], 2, {
            audio: "Where are you from?",
          }),
        ],
      ],
      [
        "Horario y días",
        [
          q(
            "Schedule: Monday tennis · Wednesday piano · Saturday free. When is piano?",
            ["Wednesday", "Monday", "Saturday"],
            0,
          ),
          q(
            "Schedule: Tuesday art · Thursday swimming · Sunday free. When is swimming?",
            ["Tuesday", "Thursday", "Sunday"],
            1,
          ),
          q(
            "Schedule: Monday science · Friday basketball · Saturday free. When is basketball?",
            ["Monday", "Saturday", "Friday"],
            2,
          ),
        ],
      ],
      [
        "Tiempo libre",
        [
          q(
            "“On Saturday I am free. I like skating.” What does the speaker do in free time?",
            ["skate", "study science", "play the piano"],
            0,
          ),
          q(
            "“On Sunday I paint with my cousin.” When does the speaker paint?",
            ["on Monday", "on Sunday", "on Friday"],
            1,
          ),
          q(
            "“At the weekend I listen to music.” The weekend is…",
            ["Monday and Tuesday", "Thursday and Friday", "Saturday and Sunday"],
            2,
          ),
        ],
      ],
      [
        "Ropa y clima",
        [
          q(
            "It is rainy. Who is ready? A: shorts and sunglasses · B: raincoat and boots",
            ["B", "A"],
            0,
          ),
          q("It is very hot. Who is ready? A: coat and scarf · B: T-shirt and cap", ["A", "B"], 1),
          q("It is snowy. Who is ready? A: coat and gloves · B: shorts and T-shirt", ["A", "B"], 0),
        ],
      ],
      [
        "Ropa y clima",
        [
          q(
            "What is different? Picture A: a cap. Picture B: a scarf. B is for…",
            ["a cold day", "a hot day"],
            0,
          ),
          q("Picture A: 🌧️. Picture B: ☀️. The umbrella goes with…", ["B", "A"], 1),
          q(
            "Picture A: gloves. Picture B: sunglasses. A is for…",
            ["a cold day", "a sunny beach"],
            0,
          ),
        ],
      ],
      [
        "Escuchar letras y formar palabras",
        [
          q("Which word did you hear?", ["coat", "boat", "goat"], 0, { audio: "C. O. A. T." }),
          q("Which word did you hear?", ["moon", "noon", "soon"], 0, { audio: "M. O. O. N." }),
          q("Which word did you hear?", ["star", "scar", "stay"], 0, { audio: "S. T. A. R." }),
        ],
      ],
      [
        "Escuchar letras y formar palabras",
        [
          q("Which word did you hear?", ["bad", "bed", "bid"], 1, { audio: "B. E. D." }),
          q("Which word did you hear?", ["lamb", "limp", "lamp"], 2, { audio: "L. A. M. P." }),
          q("Which word did you hear?", ["rain", "ran", "run"], 0, { audio: "R. A. I. N." }),
        ],
      ],
      [
        "Escena de día o noche (escucha)",
        [
          q("Night scene. Choose the object you hear.", ["🌙", "🛏️", "💡"], 0, { audio: "moon" }),
          q("Night scene. Choose the object you hear.", ["⭐", "🛏️", "🪥"], 1, { audio: "bed" }),
          q("Night scene. Choose the object you hear.", ["🌙", "⏰", "💡"], 2, { audio: "lamp" }),
        ],
      ],
      [
        "Escena de día o noche (escucha)",
        [
          q("Morning scene. Choose the object you hear.", ["⏰", "🥣", "🪥"], 0, {
            audio: "alarm clock",
          }),
          q("Morning scene. Choose the object you hear.", ["⏰", "🥣", "🪥"], 1, {
            audio: "breakfast",
          }),
          q("Morning scene. Choose the object you hear.", ["⏰", "🥣", "🪥"], 2, {
            audio: "toothbrush",
          }),
        ],
      ],
    ]),
    produccion: "",
  },
};
