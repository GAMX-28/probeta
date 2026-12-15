import type { Punto } from "./normalizar";

// Reconoce la forma de la mano con reglas sobre los 21 puntos

type V = { x: number; y: number; z: number };

const resta = (a: V, b: V): V => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const largo = (a: V) => Math.hypot(a.x, a.y, a.z);
const dist = (a: V, b: V) => largo(resta(a, b));
const punto = (a: V, b: V) => a.x * b.x + a.y * b.y + a.z * b.z;
const unitario = (a: V): V => {
  const l = largo(a) || 1e-9;
  return { x: a.x / l, y: a.y / l, z: a.z / l };
};

// 0 abajo de a, 1 arriba de b
export const sube = (v: number, a: number, b: number) => {
  const t = Math.min(1, Math.max(0, (v - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const baja = (v: number, a: number, b: number) => 1 - sube(v, a, b);

const DEDOS = [
  [5, 6, 7, 8],
  [9, 10, 11, 12],
  [13, 14, 15, 16],
  [17, 18, 19, 20],
];

export type Rasgos = {
  estirado: number[]; // índice a meñique, 0 a 1
  cerrado: number[];
  recta: number[];
  pulgarEstirado: number;
  pulgarDir: { x: number; y: number };
  pulgarCruce: number; // 0 en el índice, 1 en el meñique
  pulgarA: number[]; // distancias en palmas
  pulgarLejos: number;
  pulgarCentro: number;
  alturaPuntas: number[];
  alturaPulgar: number;
  separacion: number[];
  cruzados: number;
  arriba: { x: number; y: number }; // hacia dónde apunta la mano
  nudillosVertical: number;
  anguloL: number;
};

// aspecto = ancho / alto del video
export function rasgosDe(puntos: Punto[], aspecto = 4 / 3): Rasgos {
  const p: V[] = puntos.map((q) => ({ x: q.x * aspecto, y: q.y, z: q.z * aspecto }));
  const palma = dist(p[0], p[9]) || 1e-6;

  const recta = DEDOS.map(([a, b, c, d]) => dist(p[a], p[d]) / (dist(p[a], p[b]) + dist(p[b], p[c]) + dist(p[c], p[d]) || 1e-6));
  // Estirado: recto y con la punta lejos de la muñeca
  const lejos = DEDOS.map(([, b, , d]) => sube(dist(p[d], p[0]) - dist(p[b], p[0]), 0.05 * palma, 0.25 * palma));
  const estirado = recta.map((r, i) => Math.min(sube(r, 0.8, 0.93), lejos[i]));
  const cerrado = DEDOS.map(([a, , , d], i) => Math.max(baja(recta[i], 0.5, 0.72), baja(dist(p[d], p[0]) / palma, 0.95, 1.15) * baja(recta[i], 0.7, 0.85)) * baja(dist(p[d], p[a]) / palma, 0.45, 0.7));

  const rectaPulgar = dist(p[2], p[4]) / (dist(p[2], p[3]) + dist(p[3], p[4]) || 1e-6);
  const pulgarLejos = dist(p[4], p[5]) / palma;
  const pulgarCentro = dist(p[4], p[9]) / palma;
  // Recto no basta, también lejos del centro
  const pulgarEstirado = Math.min(sube(rectaPulgar, 0.82, 0.95), sube(dist(p[4], p[2]) / palma, 0.35, 0.5), sube(pulgarCentro, 0.62, 0.82));
  const dirP = unitario(resta(p[4], p[2]));

  const nud = resta(p[17], p[5]);
  const largoNud = largo(nud) || 1e-6;
  const pulgarCruce = punto(resta(p[4], p[5]), nud) / (largoNud * largoNud);

  const arriba = unitario(resta(p[9], p[0]));
  const alto = (q: V) => punto(resta(q, p[0]), arriba) / palma;

  const puntas = [8, 12, 16, 20];
  const separacion = [0, 1, 2].map((i) => dist(p[puntas[i]], p[puntas[i + 1]]) / palma);

  // Índice cruzado sobre el medio
  const ejeNud = unitario(nud);
  const orden = (i: number) => punto(resta(p[i], p[5]), ejeNud);
  const cruzados = sube(orden(8) - orden(12), 0.02 * palma, 0.12 * palma);

  const nud2 = { x: nud.x / largoNud, y: nud.y / largoNud };
  const vInd = unitario(resta(p[8], p[5]));
  const anguloL = (Math.acos(Math.max(-1, Math.min(1, punto(dirP, vInd)))) * 180) / Math.PI;

  return {
    estirado,
    cerrado,
    recta,
    pulgarEstirado,
    pulgarDir: { x: dirP.x, y: dirP.y },
    pulgarCruce,
    pulgarA: puntas.map((i) => dist(p[4], p[i]) / palma),
    pulgarLejos,
    pulgarCentro,
    alturaPuntas: puntas.map((i) => alto(p[i])),
    alturaPulgar: alto(p[4]),
    separacion,
    cruzados,
    arriba: { x: arriba.x, y: arriba.y },
    nudillosVertical: Math.abs(nud2.y) / (Math.abs(nud2.x) + Math.abs(nud2.y) || 1),
    anguloL,
  };
}

const y = (...v: number[]) => Math.min(...v);
const prom = (v: number[]) => v.reduce((a, b) => a + b, 0) / v.length;

// Partes comunes
const dedosCerrados = (r: Rasgos, cuales: number[]) => Math.min(...cuales.map((i) => r.cerrado[i]));
const dedosEstirados = (r: Rasgos, cuales: number[]) => Math.min(...cuales.map((i) => r.estirado[i]));
const manoDerecha = (r: Rasgos) => sube(-r.arriba.y, 0.35, 0.65); // dedos hacia arriba
const pulgarGuardado = (r: Rasgos) => baja(r.pulgarEstirado, 0.4, 0.8);

// Gestos para manejar el lab
const GESTOS: Record<string, (r: Rasgos) => number> = {
  PALMA: (r) => y(dedosEstirados(r, [0, 1, 2, 3]), r.pulgarEstirado, baja(r.pulgarCruce, -0.05, 0.1)),
  PULGAR_ARRIBA: (r) => y(dedosCerrados(r, [0, 1, 2, 3]), r.pulgarEstirado, sube(-r.pulgarDir.y, 0.6, 0.85), sube(r.nudillosVertical, 0.55, 0.75)),
  PULGAR_ABAJO: (r) => y(dedosCerrados(r, [0, 1, 2, 3]), r.pulgarEstirado, sube(r.pulgarDir.y, 0.6, 0.85), sube(r.nudillosVertical, 0.55, 0.75)),
  INDICE: (r) => y(r.estirado[0], dedosCerrados(r, [1, 2, 3]), manoDerecha(r), pulgarGuardado(r)),
  V: (r) => y(dedosEstirados(r, [0, 1]), dedosCerrados(r, [2, 3]), sube(r.separacion[0], 0.36, 0.48), baja(r.cruzados, 0.3, 0.6), pulgarGuardado(r)),
  Y: (r) => y(r.estirado[3], dedosCerrados(r, [0, 1, 2]), r.pulgarEstirado),
};

// Letras fijas de LSM
const LETRAS: Record<string, (r: Rasgos) => number> = {
  A: (r) => y(dedosCerrados(r, [0, 1, 2, 3]), manoDerecha(r), baja(r.nudillosVertical, 0.45, 0.6), sube(r.pulgarCruce, -0.45, -0.25) * baja(r.pulgarCruce, 0.05, 0.15), sube(r.alturaPulgar, 0.6, 0.8)),
  B: (r) => y(dedosEstirados(r, [0, 1, 2, 3]), baja(prom(r.separacion), 0.34, 0.46), sube(r.pulgarCruce, 0.12, 0.25), pulgarGuardado(r)),
  C: (r) => y(sube(prom(r.recta), 0.55, 0.65) * baja(prom(r.recta), 0.88, 0.95), baja(r.estirado[0], 0.5, 0.8), sube(r.pulgarA[0], 0.3, 0.42) * baja(r.pulgarA[0], 1.0, 1.25), sube(r.pulgarLejos, 0.35, 0.5)),
  D: (r) => y(r.estirado[0], baja(Math.max(r.estirado[1], r.estirado[2], r.estirado[3]), 0.55, 0.85), baja(Math.min(r.pulgarA[1], r.pulgarA[2]), 0.42, 0.58)),
  E: (r) => y(baja(Math.max(...r.estirado), 0.2, 0.5), sube(prom(r.alturaPuntas), 0.8, 0.9), sube(prom(r.alturaPuntas) - r.alturaPulgar, 0.0, 0.08), sube(r.pulgarCruce, 0.1, 0.25), baja(prom(r.pulgarA), 0.45, 0.6)),
  I: (r) => y(r.estirado[3], dedosCerrados(r, [0, 1, 2]), pulgarGuardado(r)),
  L: (r) => y(r.estirado[0], dedosCerrados(r, [1, 2, 3]), r.pulgarEstirado, sube(r.anguloL, 38, 52) * baja(r.anguloL, 120, 140)),
  O: (r) => y(baja(Math.max(...r.estirado), 0.3, 0.6), baja(r.pulgarA[0], 0.22, 0.32), baja(r.pulgarA[1], 0.32, 0.45), sube(prom(r.recta), 0.45, 0.55)),
  R: (r) => y(dedosEstirados(r, [0, 1]), dedosCerrados(r, [2, 3]), r.cruzados),
  S: (r) => y(dedosCerrados(r, [0, 1, 2, 3]), manoDerecha(r), baja(prom(r.alturaPuntas), 0.8, 0.9), sube(r.pulgarCruce, 0.12, 0.25), sube(r.alturaPulgar - prom(r.alturaPuntas), 0.0, 0.08)),
  U: (r) => y(dedosEstirados(r, [0, 1]), dedosCerrados(r, [2, 3]), baja(r.separacion[0], 0.32, 0.42), baja(r.cruzados, 0.3, 0.6), pulgarGuardado(r)),
  V: (r) => GESTOS.V(r),
  W: (r) => y(dedosEstirados(r, [0, 1, 2]), r.cerrado[3], sube(Math.min(r.separacion[0], r.separacion[1]), 0.18, 0.28)),
  Y: (r) => GESTOS.Y(r),
};

export const LETRAS_POR_REGLAS = Object.keys(LETRAS);

export type Puntaje = { etiqueta: string | null; confianza: number; segunda: number };

function mejor(tabla: Record<string, (r: Rasgos) => number>, r: Rasgos): Puntaje {
  let etiqueta: string | null = null;
  let a = 0;
  let b = 0;
  for (const [e, f] of Object.entries(tabla)) {
    const v = f(r);
    if (v > a) {
      b = a;
      a = v;
      etiqueta = e;
    } else if (v > b) b = v;
  }
  return { etiqueta: a > 0 ? etiqueta : null, confianza: a, segunda: b };
}

export const gestoDe = (r: Rasgos) => mejor(GESTOS, r);
export const letraDe = (r: Rasgos) => mejor(LETRAS, r);

// Deletreo: letras más enviar y borrar
export function deletreoDe(r: Rasgos): Puntaje {
  const edicion = mejor({ PULGAR_ARRIBA: GESTOS.PULGAR_ARRIBA, PULGAR_ABAJO: GESTOS.PULGAR_ABAJO }, r);
  const letra = letraDe(r);
  return edicion.confianza > letra.confianza ? { ...edicion, segunda: Math.max(edicion.segunda, letra.confianza) } : { ...letra, segunda: Math.max(letra.segunda, edicion.confianza) };
}
