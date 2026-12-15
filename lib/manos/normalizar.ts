// Centra la mano en la muñeca, la escala por la palma y voltea la izquierda

export type Punto = { x: number; y: number; z: number };

export const PUNTOS = 21;
export const DIM_POSE = PUNTOS * 3; // 63
export const DIM_CUADRO = DIM_POSE + 2; // + posición de la muñeca

export const CONEXIONES: [number, number][] = [
  [0, 1], [1, 2], [2, 3], [3, 4],
  [0, 5], [5, 6], [6, 7], [7, 8],
  [5, 9], [9, 10], [10, 11], [11, 12],
  [9, 13], [13, 14], [14, 15], [15, 16],
  [13, 17], [17, 18], [18, 19], [19, 20], [0, 17],
];

export const escalaDe = (p: Punto[]) => Math.hypot(p[9].x - p[0].x, p[9].y - p[0].y, p[9].z - p[0].z) || 1e-6;

export function normalizar(p: Punto[], esIzquierda: boolean): number[] {
  const m = p[0];
  const s = escalaDe(p);
  const out = new Array<number>(DIM_POSE);
  for (let i = 0; i < PUNTOS; i++) {
    const x = (p[i].x - m.x) / s;
    out[i * 3] = esIzquierda ? -x : x;
    out[i * 3 + 1] = (p[i].y - m.y) / s;
    out[i * 3 + 2] = (p[i].z - m.z) / s;
  }
  return out;
}

// Pose + posición de la muñeca
export function cuadroDe(pose: number[], muneca: { x: number; y: number }, escala: number, esIzquierda: boolean) {
  const x = muneca.x / escala;
  return [...pose, esIzquierda ? -x : x, muneca.y / escala];
}

// La secuencia empieza en (0, 0)
export function rebasar(seq: number[][]): number[][] {
  if (!seq.length) return seq;
  const x0 = seq[0][DIM_POSE];
  const y0 = seq[0][DIM_POSE + 1];
  return seq.map((c) => {
    const r = c.slice();
    r[DIM_POSE] = c[DIM_POSE] - x0;
    r[DIM_POSE + 1] = c[DIM_POSE + 1] - y0;
    return r;
  });
}

export const redondear = (v: number[]) => v.map((x) => Math.round(x * 1000) / 1000);

export function distancia(a: number[], b: number[], n = Math.min(a.length, b.length)) {
  let s = 0;
  for (let i = 0; i < n; i++) {
    const d = a[i] - b[i];
    s += d * d;
  }
  return Math.sqrt(s);
}

// Remuestrea a n cuadros
export function remuestrear(seq: number[][], n: number): number[][] {
  if (seq.length === 0) return [];
  if (seq.length === 1) return Array.from({ length: n }, () => seq[0]);
  const out: number[][] = [];
  for (let i = 0; i < n; i++) {
    const t = (i * (seq.length - 1)) / (n - 1);
    const a = Math.floor(t);
    const b = Math.min(seq.length - 1, a + 1);
    const f = t - a;
    out.push(seq[a].map((v, k) => v + (seq[b][k] - v) * f));
  }
  return out;
}
