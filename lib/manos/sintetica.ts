import type { Punto } from "./normalizar";

// Mano hecha con ángulos, para los íconos y para probar las reglas

type V3 = [number, number, number];

// Nudillos (MCP) y largo de cada falange: índice, medio, anular, meñique.
const BASES: V3[] = [
  [-0.32, -0.94, 0],
  [-0.06, -1.0, 0],
  [0.19, -0.95, 0],
  [0.42, -0.84, 0],
];
const LARGOS = [
  [0.45, 0.27, 0.22],
  [0.5, 0.3, 0.24],
  [0.46, 0.28, 0.22],
  [0.36, 0.22, 0.2],
];
const CMC: V3 = [-0.3, -0.22, 0];
const LARGO_PULGAR = [0.36, 0.3, 0.25];

// Flexión de un dedo en grados
export type Dedo = { flex: [number, number, number]; abrir?: number };
// Pulgar: dirección de cada falange o la punta
export type Pulgar = { dirs: [V3, V3, V3] } | { punta: V3 };

export type Forma = {
  dedos: [Dedo, Dedo, Dedo, Dedo];
  pulgar: Pulgar;
  giro?: number; // grados, en el plano de la imagen (positivo = horario)
  ladeo?: number; // grados, alrededor del eje vertical (la palma mira de lado)
};

const rad = (g: number) => (g * Math.PI) / 180;
const norm = (v: V3): V3 => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const sumar = (a: V3, b: V3, k = 1): V3 => [a[0] + b[0] * k, a[1] + b[1] * k, a[2] + b[2] * k];

// Dedo extendido apunta a -y; al doblarse gira hacia la cámara (-z).
function dirDedo(angulo: number, abrir: number): V3 {
  const a = rad(angulo);
  const l = rad(abrir);
  return norm([Math.sin(l) * Math.cos(a), -Math.cos(l) * Math.cos(a), -Math.sin(a)]);
}

export function manoDe(f: Forma): V3[] {
  const p: V3[] = new Array(21);
  p[0] = [0, 0, 0];
  // Pulgar
  p[1] = CMC;
  if ("punta" in f.pulgar) {
    // Arco suave del CMC a la punta pedida.
    const objetivo = f.pulgar.punta;
    const medio = sumar(CMC, sumar(objetivo, CMC, -1), 0.5);
    const codo: V3 = sumar(medio, [-0.12, 0.05, -0.12]);
    p[2] = sumar(CMC, sumar(codo, CMC, -1), 0.7);
    p[3] = sumar(codo, sumar(objetivo, codo, -1), 0.45);
    p[4] = objetivo;
  } else {
    let q = CMC;
    for (let i = 0; i < 3; i++) {
      q = sumar(q, norm(f.pulgar.dirs[i]), LARGO_PULGAR[i]);
      p[2 + i] = q;
    }
  }
  // Dedos
  for (let d = 0; d < 4; d++) {
    const base = BASES[d];
    const { flex, abrir = 0 } = f.dedos[d];
    const separacion = (d - 1.2) * 4 + abrir;
    let q = base;
    p[5 + d * 4] = base;
    let acumulado = 0;
    for (let j = 0; j < 3; j++) {
      acumulado += flex[j];
      q = sumar(q, dirDedo(acumulado, separacion), LARGOS[d][j]);
      p[6 + d * 4 + j] = q;
    }
  }
  // Ladeo (alrededor de y) y giro (en el plano)
  const lad = rad(f.ladeo ?? 0);
  const gir = rad(f.giro ?? 0);
  return p.map(([x, y, z]) => {
    const x1 = x * Math.cos(lad) + z * Math.sin(lad);
    const z1 = -x * Math.sin(lad) + z * Math.cos(lad);
    return [x1 * Math.cos(gir) - y * Math.sin(gir), x1 * Math.sin(gir) + y * Math.cos(gir), z1];
  });
}

// A coordenadas de MediaPipe (0..1)
export function aImagen(p: V3[], o: { cx?: number; cy?: number; tam?: number; aspecto?: number; ruido?: number; espejo?: boolean } = {}): Punto[] {
  const { cx = 0.5, cy = 0.7, tam = 0.22, aspecto = 4 / 3, ruido = 0, espejo = false } = o;
  const r = () => (Math.random() * 2 - 1) * ruido;
  return p.map(([x, y, z]) => {
    const xx = (espejo ? -x : x) + r();
    return { x: cx + (xx * tam) / aspecto, y: cy + (y + r()) * tam, z: ((z + r()) * tam) / aspecto };
  });
}

// Formas de referencia
const recto: Dedo = { flex: [0, 0, 0] };
// Dedos estirados y juntos (sin el abanico natural).
const juntos = (d: number): Dedo => ({ flex: [0, 0, 0], abrir: -(d - 1.2) * 4 });
const puno: Dedo = { flex: [85, 100, 60] };
const curvo: Dedo = { flex: [25, 45, 35] };
const gancho: Dedo = { flex: [20, 95, 75] };

const PULGAR_AFUERA: Pulgar = { dirs: [[-0.7, -0.7, 0], [-0.85, -0.5, 0], [-0.9, -0.4, 0]] };
const PULGAR_ARRIBA_LADO: Pulgar = { dirs: [[-0.45, -0.9, -0.1], [-0.15, -1, -0.15], [-0.05, -1, -0.1]] };
const PULGAR_CRUZADO_PALMA: Pulgar = { punta: [0.12, -0.72, -0.18] };
const PULGAR_SOBRE_DEDOS: Pulgar = { punta: [0.0, -0.78, -0.42] };
const PULGAR_BAJO_PUNTAS: Pulgar = { punta: [0.02, -0.86, -0.32] };

// Mano de ejemplo de cada seña
export const FORMAS: Record<string, Forma> = {
  PALMA: { dedos: [{ flex: [0, 0, 0], abrir: -6 }, recto, recto, { flex: [0, 0, 0], abrir: 8 }], pulgar: PULGAR_AFUERA },
  PULGAR_ARRIBA: { dedos: [puno, puno, puno, puno], pulgar: PULGAR_AFUERA, giro: 90 },
  PULGAR_ABAJO: { dedos: [puno, puno, puno, puno], pulgar: PULGAR_AFUERA, giro: -90 },
  INDICE: { dedos: [recto, puno, puno, puno], pulgar: PULGAR_SOBRE_DEDOS },
  A: { dedos: [puno, puno, puno, puno], pulgar: PULGAR_ARRIBA_LADO },
  B: { dedos: [juntos(0), juntos(1), juntos(2), juntos(3)], pulgar: PULGAR_CRUZADO_PALMA },
  C: { dedos: [curvo, curvo, curvo, curvo], pulgar: { punta: [-0.55, -0.95, -0.55] }, ladeo: 55 },
  D: { dedos: [recto, { flex: [35, 60, 40] }, { flex: [35, 60, 40] }, { flex: [35, 60, 40] }], pulgar: { punta: [-0.1, -1.12, -0.55] } },
  E: { dedos: [gancho, gancho, gancho, gancho], pulgar: PULGAR_BAJO_PUNTAS },

  I: { dedos: [puno, puno, puno, recto], pulgar: PULGAR_SOBRE_DEDOS },
  L: { dedos: [recto, puno, puno, puno], pulgar: PULGAR_AFUERA },
  O: { dedos: [{ flex: [35, 55, 30] }, { flex: [35, 55, 30] }, { flex: [35, 55, 30] }, { flex: [35, 55, 30] }], pulgar: { punta: [-0.28, -1.12, -0.62] }, ladeo: 50 },
  S: { dedos: [puno, puno, puno, puno], pulgar: PULGAR_SOBRE_DEDOS },
  U: { dedos: [{ flex: [0, 0, 0], abrir: 6 }, { flex: [0, 0, 0], abrir: -1 }, puno, puno], pulgar: PULGAR_SOBRE_DEDOS },
  V: { dedos: [{ flex: [0, 0, 0], abrir: -12 }, { flex: [0, 0, 0], abrir: 12 }, puno, puno], pulgar: PULGAR_SOBRE_DEDOS },
  R: { dedos: [{ flex: [0, 0, 0], abrir: 14 }, { flex: [0, 0, 0], abrir: -14 }, puno, puno], pulgar: PULGAR_SOBRE_DEDOS },
  W: { dedos: [{ flex: [0, 0, 0], abrir: -10 }, recto, { flex: [0, 0, 0], abrir: 10 }, puno], pulgar: { punta: [0.3, -0.7, -0.4] } },
  Y: { dedos: [puno, puno, puno, recto], pulgar: PULGAR_AFUERA },
};
