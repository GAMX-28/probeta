import type { Idioma } from "../tipos";

// Lecciones para aprender LSM con la cámara

type Texto = Record<Idioma, string>;

export type TipoLeccion = "letras" | "gestos" | "palabras" | "referencia";

export type Leccion = {
  id: string;
  tipo: TipoLeccion;
  titulo: Texto;
  resumen: Texto;
  senas: string[]; // vacío en palabras y referencia
};

export type Palabra = { texto: string; letras: string };

export type LetraReferencia = { letra: string; movimiento: boolean; forma: Texto };

// Señas que la cámara sí revisa: forma de la mano en una línea
export const SENAS: Record<string, { nombre: Texto; forma: Texto; accion?: Texto }> = {
  A: { nombre: { es: "A", en: "A" }, forma: { es: "Puño cerrado con el pulgar estirado junto al índice.", en: "Closed fist with the thumb straight beside the index." } },
  B: { nombre: { es: "B", en: "B" }, forma: { es: "Cuatro dedos estirados y juntos, el pulgar doblado sobre la palma.", en: "Four fingers straight and together, thumb folded across the palm." } },
  C: { nombre: { es: "C", en: "C" }, forma: { es: "Mano curva en forma de C, vista de lado.", en: "Hand curved into a C, seen from the side." } },
  D: { nombre: { es: "D", en: "D" }, forma: { es: "Índice arriba, los otros dedos curvos tocando el pulgar.", en: "Index up, the other fingers curved to touch the thumb." } },
  E: { nombre: { es: "E", en: "E" }, forma: { es: "Dedos doblados con las puntas sobre el pulgar.", en: "Fingers bent with the tips resting on the thumb." } },
  I: { nombre: { es: "I", en: "I" }, forma: { es: "Meñique arriba, los demás dedos en puño.", en: "Pinky up, the rest in a fist." } },
  L: { nombre: { es: "L", en: "L" }, forma: { es: "Índice arriba y pulgar de lado, en forma de L.", en: "Index up and thumb out to the side, like an L." } },
  O: { nombre: { es: "O", en: "O" }, forma: { es: "Todos los dedos curvos tocan el pulgar y forman un círculo.", en: "All fingers curve to meet the thumb in a circle." } },
  R: { nombre: { es: "R", en: "R" }, forma: { es: "Índice y medio estirados y cruzados.", en: "Index and middle straight and crossed." } },
  S: { nombre: { es: "S", en: "S" }, forma: { es: "Puño con el pulgar cruzado por delante de los dedos.", en: "Fist with the thumb across the front of the fingers." } },
  U: { nombre: { es: "U", en: "U" }, forma: { es: "Índice y medio arriba y juntos.", en: "Index and middle up, together." } },
  V: { nombre: { es: "V", en: "V" }, forma: { es: "Índice y medio arriba y separados.", en: "Index and middle up, apart." } },
  W: { nombre: { es: "W", en: "W" }, forma: { es: "Índice, medio y anular arriba y separados.", en: "Index, middle and ring fingers up and apart." } },
  Y: { nombre: { es: "Y", en: "Y" }, forma: { es: "Pulgar y meñique estirados, los demás doblados.", en: "Thumb and pinky out, the rest folded." } },
};

// Gestos del laboratorio; V y Y usan la misma mano que las letras
export const GESTOS: Record<string, { nombre: Texto; conArticulo: Texto; forma: Texto; accion: Texto }> = {
  PULGAR_ARRIBA: {
    nombre: { es: "Pulgar arriba", en: "Thumb up" },
    conArticulo: { es: "el pulgar arriba", en: "a thumb up" },
    forma: { es: "Puño con el pulgar hacia arriba.", en: "Fist with the thumb pointing up." },
    accion: { es: "Seguir, o lanzar el experimento", en: "Continue, or launch the run" },
  },
  PALMA: {
    nombre: { es: "Mano abierta", en: "Open hand" },
    conArticulo: { es: "la mano abierta", en: "an open hand" },
    forma: { es: "Todos los dedos estirados y el pulgar afuera, la palma hacia la cámara.", en: "All fingers straight, thumb out, palm toward the camera." },
    accion: { es: "Pausa", en: "Pause" },
  },
  V: {
    nombre: { es: "Dos dedos", en: "Two fingers" },
    conArticulo: { es: "los dos dedos", en: "two fingers" },
    forma: { es: "Índice y medio arriba y separados.", en: "Index and middle up, apart." },
    accion: { es: "Repetir lo último", en: "Repeat the last part" },
  },
  PULGAR_ABAJO: {
    nombre: { es: "Pulgar abajo", en: "Thumb down" },
    conArticulo: { es: "el pulgar abajo", en: "a thumb down" },
    forma: { es: "Puño con el pulgar hacia abajo.", en: "Fist with the thumb pointing down." },
    accion: { es: "No entiendo", en: "I don't understand" },
  },
  Y: {
    nombre: { es: "Pulgar y meñique", en: "Thumb and pinky" },
    conArticulo: { es: "el pulgar y meñique", en: "thumb and pinky" },
    forma: { es: "Pulgar y meñique estirados, los demás doblados.", en: "Thumb and pinky out, the rest folded." },
    accion: { es: "Otro ejemplo", en: "Another example" },
  },
  INDICE: {
    nombre: { es: "Índice arriba", en: "Index up" },
    conArticulo: { es: "el índice arriba", en: "an index up" },
    forma: { es: "Solo el índice estirado hacia arriba.", en: "Only the index finger pointing up." },
    accion: { es: "Hacer una pregunta, luego la deletreas", en: "Ask a question, then spell it" },
  },
};

// Palabras cortas con solo las letras que revisa la cámara, sin letras repetidas seguidas
export const PALABRAS: Record<Idioma, Palabra[]> = {
  es: [
    { texto: "Sí", letras: "SI" },
    { texto: "Sol", letras: "SOL" },
    { texto: "Sal", letras: "SAL" },
    { texto: "Aire", letras: "AIRE" },
    { texto: "Rayo", letras: "RAYO" },
    { texto: "Calor", letras: "CALOR" },
    { texto: "Ácido", letras: "ACIDO" },
    { texto: "Célula", letras: "CELULA" },
  ],
  en: [
    { texto: "Yes", letras: "YES" },
    { texto: "Ice", letras: "ICE" },
    { texto: "Air", letras: "AIR" },
    { texto: "Lab", letras: "LAB" },
    { texto: "Wave", letras: "WAVE" },
    { texto: "Acid", letras: "ACID" },
    { texto: "Cold", letras: "COLD" },
    { texto: "Cloud", letras: "CLOUD" },
  ],
};

// El resto del abecedario, solo para consulta
export const REFERENCIA: LetraReferencia[] = [
  { letra: "F", movimiento: false, forma: { es: "Índice doblado tocando la punta del pulgar, los otros tres dedos estirados.", en: "Index bent to touch the thumb tip, the other three fingers straight." } },
  { letra: "G", movimiento: false, forma: { es: "Índice y pulgar estirados y paralelos, apuntando de lado.", en: "Index and thumb straight and parallel, pointing sideways." } },
  { letra: "H", movimiento: false, forma: { es: "Índice y medio estirados y juntos, apuntando de lado.", en: "Index and middle straight and together, pointing sideways." } },
  { letra: "J", movimiento: true, forma: { es: "Meñique estirado, como la I, que dibuja una J en el aire.", en: "Pinky out, like the I, drawing a J in the air." } },
  { letra: "K", movimiento: true, forma: { es: "Índice y medio arriba con el pulgar entre ellos, con un movimiento corto.", en: "Index and middle up with the thumb between them, plus a short move." } },
  { letra: "M", movimiento: false, forma: { es: "Índice, medio y anular doblados hacia abajo sobre el pulgar.", en: "Index, middle and ring fingers bent down over the thumb." } },
  { letra: "N", movimiento: false, forma: { es: "Índice y medio doblados hacia abajo sobre el pulgar.", en: "Index and middle bent down over the thumb." } },
  { letra: "Ñ", movimiento: true, forma: { es: "La forma de la N, moviendo la mano de lado a lado.", en: "The N handshape, moving side to side." } },
  { letra: "P", movimiento: false, forma: { es: "Índice y medio estirados con el pulgar apoyado entre ellos, la mano quieta.", en: "Index and middle straight with the thumb resting between them, hand still." } },
  { letra: "Q", movimiento: true, forma: { es: "Índice y pulgar doblados en gancho, con un movimiento de la mano.", en: "Index and thumb hooked, with a movement of the hand." } },
  { letra: "T", movimiento: false, forma: { es: "Índice doblado sobre el pulgar, los otros tres dedos estirados y separados.", en: "Index bent over the thumb, the other three fingers straight and spread." } },
  { letra: "X", movimiento: true, forma: { es: "Índice doblado en gancho, con un movimiento corto.", en: "Index hooked, with a short move." } },
  { letra: "Z", movimiento: true, forma: { es: "Índice estirado que dibuja una Z en el aire.", en: "Index out, drawing a Z in the air." } },
];

export const LECCIONES: Leccion[] = [
  { id: "letras-1", tipo: "letras", titulo: { es: "Letras A a E", en: "Letters A to E" }, resumen: { es: "Cinco letras con la mano quieta", en: "Five letters, hand still" }, senas: ["A", "B", "C", "D", "E"] },
  { id: "letras-2", tipo: "letras", titulo: { es: "Letras I a S", en: "Letters I to S" }, resumen: { es: "Cinco letras más", en: "Five more letters" }, senas: ["I", "L", "O", "R", "S"] },
  { id: "letras-3", tipo: "letras", titulo: { es: "Letras U a Y", en: "Letters U to Y" }, resumen: { es: "Las que se parecen entre sí", en: "The ones that look alike" }, senas: ["U", "V", "W", "Y"] },
  { id: "gestos", tipo: "gestos", titulo: { es: "Señas del laboratorio", en: "Lab signs" }, resumen: { es: "Pausa, seguir, preguntar", en: "Pause, continue, ask" }, senas: ["PULGAR_ARRIBA", "PALMA", "V", "PULGAR_ABAJO", "Y", "INDICE"] },
  { id: "palabras", tipo: "palabras", titulo: { es: "Palabras cortas", en: "Short words" }, resumen: { es: "Deletrea letra por letra", en: "Spell them letter by letter" }, senas: [] },
  { id: "referencia", tipo: "referencia", titulo: { es: "El resto del abecedario", en: "Rest of the alphabet" }, resumen: { es: "Para consulta, sin cámara", en: "Reference, no camera check" }, senas: [] },
];

// Clave para guardar el avance
export const claveDe = (tipo: TipoLeccion, objetivo: string, idioma: Idioma) =>
  tipo === "gestos" ? `gesto:${objetivo}` : tipo === "palabras" ? `palabra:${idioma}:${objetivo}` : `letra:${objetivo}`;

// Lo que se practica en cada lección
export function objetivosDe(l: Leccion, idioma: Idioma): string[] {
  if (l.tipo === "palabras") return PALABRAS[idioma].map((p) => p.letras);
  if (l.tipo === "referencia") return [];
  return l.senas;
}

export const TEXTOS = {
  es: {
    titulo: "Aprende LSM",
    encabezado: "Aprende Lengua de Señas Mexicana",
    intro: "Practica el alfabeto manual y las seis señas que manejan un laboratorio. La cámara revisa tu mano aquí mismo y el video no sale de tu dispositivo.",
    lecciones: "Lecciones",
    deTotal: (n: number, t: number) => `${n} de ${t}`,
    soloConsulta: (n: number) => `${n} letras para consulta`,
    tarjeta: (n: number, t: number) => `Seña ${n} de ${t}`,
    palabra: (n: number, t: number) => `Palabra ${n} de ${t}`,
    letraDe: (n: number, t: number) => `Letra ${n} de ${t}`,
    enElLab: "En el laboratorio",
    anterior: "Anterior",
    siguiente: "Siguiente",
    otraVez: "Practicar otra vez",
    siguienteLeccion: "Siguiente lección",
    leccionLista: (t: number) => `Lección completa. La cámara revisó las ${t} señas.`,
    leccionVista: (n: number, t: number) => `Llegaste al final. La cámara revisó ${n} de ${t}.`,
    prender: "Prender la cámara",
    apagar: "Apagar la cámara",
    sinCamara: "Sin cámara también puedes estudiar cada seña. El avance solo cuenta cuando la cámara la ve.",
    consejo: "Usa la mano con la que escribes, dentro del cuadro y a un antebrazo de distancia.",
    ponMano: "Muestra tu mano a la cámara",
    sostener: "Así, sostenla",
    logrado: "Eso es",
    pareceOtra: (vista: string, meta: string) => `Veo una ${vista}. Busca la ${meta}.`,
    pareceGesto: (vista: string, meta: string) => `Veo ${vista}. Busca ${meta}.`,
    cerca: "Ya casi",
    ajusta: "Sigue acomodando la mano",
    veo: "Veo",
    cercania: "Qué tanto se parece",
    deletrea: (p: string) => `Deletrea ${p}`,
    revisada: "Revisada con la cámara",
    referenciaNota: "Estas letras son parte de la LSM, pero la cámara todavía no las revisa. Las que llevan movimiento necesitan más de un cuadro para leerse.",
    dobles: "La LL y la RR también se deletrean con movimiento.",
    conMovimiento: "Con movimiento",
    quieta: "Mano quieta",
    notaGestos: "Mientras deletreas una pregunta, pulgar arriba la envía y pulgar abajo borra una letra.",
    volver: "Volver al inicio",
  },
  en: {
    titulo: "Learn LSM",
    encabezado: "Learn Mexican Sign Language",
    intro: "Practice the manual alphabet and the six signs that run a lab. The camera checks your hand right here, and the video never leaves your device.",
    lecciones: "Lessons",
    deTotal: (n: number, t: number) => `${n} of ${t}`,
    soloConsulta: (n: number) => `${n} letters to look up`,
    tarjeta: (n: number, t: number) => `Sign ${n} of ${t}`,
    palabra: (n: number, t: number) => `Word ${n} of ${t}`,
    letraDe: (n: number, t: number) => `Letter ${n} of ${t}`,
    enElLab: "In the lab",
    anterior: "Previous",
    siguiente: "Next",
    otraVez: "Practice again",
    siguienteLeccion: "Next lesson",
    leccionLista: (t: number) => `Lesson done. The camera checked all ${t} signs.`,
    leccionVista: (n: number, t: number) => `You reached the end. The camera checked ${n} of ${t}.`,
    prender: "Turn on camera",
    apagar: "Turn off camera",
    sinCamara: "You can study every sign without a camera. Progress only counts when the camera sees it.",
    consejo: "Use the hand you write with, inside the frame, about a forearm away.",
    ponMano: "Show your hand to the camera",
    sostener: "That's it, hold it",
    logrado: "Got it",
    pareceOtra: (vista: string, meta: string) => `I see ${vista}. Aim for ${meta}.`,
    pareceGesto: (vista: string, meta: string) => `I see ${vista}. Aim for ${meta}.`,
    cerca: "Almost there",
    ajusta: "Keep shaping your hand",
    veo: "I see",
    cercania: "How close you are",
    deletrea: (p: string) => `Spell ${p}`,
    revisada: "Checked by the camera",
    referenciaNota: "These letters are part of LSM, but the camera doesn't check them yet. The ones with movement need more than one frame to read.",
    dobles: "LL and RR are also spelled with movement.",
    conMovimiento: "Moves",
    quieta: "Hand still",
    notaGestos: "While you spell a question, thumb up sends it and thumb down deletes a letter.",
    volver: "Back to home",
  },
};
