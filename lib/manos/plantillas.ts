import type { Dataset } from "./dataset";
import { DIM_POSE, distancia, rebasar, remuestrear } from "./normalizar";

// Señas grabadas: poses por vecino más cercano y movimiento con DTW

export type EventoSena = { tipo: "pose" | "movimiento"; etiqueta: string; confianza: number };

export type Lectura = {
  etiqueta: string | null; // lo que ve ahorita
  confianza: number;
  distancia: number;
  moviendo: boolean;
};

const LARGO_DTW = 24; // cuadros por secuencia
const BANDA = 6;

function dtw(a: number[][], b: number[][]) {
  const n = a.length;
  const m = b.length;
  const inf = Number.POSITIVE_INFINITY;
  let prev = new Array<number>(m + 1).fill(inf);
  let cur = new Array<number>(m + 1).fill(inf);
  prev[0] = 0;
  for (let i = 1; i <= n; i++) {
    cur.fill(inf);
    const desde = Math.max(1, i - BANDA);
    const hasta = Math.min(m, i + BANDA);
    for (let j = desde; j <= hasta; j++) {
      const c = distancia(a[i - 1], b[j - 1]);
      cur[j] = c + Math.min(prev[j], cur[j - 1], prev[j - 1]);
    }
    [prev, cur] = [cur, prev];
  }
  return prev[m] / (n + m);
}

export class Reconocedor {
  private poses: { etiqueta: string; v: number[] }[] = [];
  private secuencias: { etiqueta: string; s: number[][] }[] = [];
  private umbralPose = 1.2;
  private umbralDtw = 0.6;

  private racha = { etiqueta: "", n: 0 };
  private ultimaAceptada = "";
  private ventana: { cuadro: number[]; t: number }[] = [];
  private enfriarHasta = 0;
  private ultimoDtw = 0;

  constructor(d: Dataset | null, private opciones = { cuadrosParaAceptar: 8, k: 5 }) {
    if (!d) return;
    for (const [etiqueta, vs] of Object.entries(d.estaticas)) for (const v of vs) this.poses.push({ etiqueta, v });
    for (const [etiqueta, ms] of Object.entries(d.dinamicas)) for (const s of ms) if (s.length > 3) this.secuencias.push({ etiqueta, s: remuestrear(rebasar(s), LARGO_DTW) });
    this.calibrar();
  }

  get vacio() {
    return !this.poses.length && !this.secuencias.length;
  }

  // Umbral según la distancia entre muestras de la misma seña
  private calibrar() {
    const dp: number[] = [];
    for (let i = 0; i < this.poses.length; i += Math.max(1, Math.floor(this.poses.length / 300))) {
      const p = this.poses[i];
      let mejor = Infinity;
      for (const q of this.poses) if (q !== p && q.etiqueta === p.etiqueta) mejor = Math.min(mejor, distancia(p.v, q.v, DIM_POSE));
      if (Number.isFinite(mejor)) dp.push(mejor);
    }
    if (dp.length) this.umbralPose = Math.max(0.35, mediana(dp) * 4);

    const ds: number[] = [];
    for (const a of this.secuencias) {
      let mejor = Infinity;
      for (const b of this.secuencias) if (a !== b && a.etiqueta === b.etiqueta) mejor = Math.min(mejor, dtw(a.s, b.s));
      if (Number.isFinite(mejor)) ds.push(mejor);
    }
    if (ds.length) this.umbralDtw = Math.max(0.15, mediana(ds) * 2.2);
  }

  // Clasifica una pose
  clasificarPose(v: number[]) {
    if (!this.poses.length) return { etiqueta: null as string | null, confianza: 0, distancia: Infinity };
    const cercanos = this.poses
      .map((p) => ({ etiqueta: p.etiqueta, d: distancia(v, p.v, DIM_POSE) }))
      .sort((a, b) => a.d - b.d)
      .slice(0, this.opciones.k);
    const votos = new Map<string, number>();
    for (const c of cercanos) votos.set(c.etiqueta, (votos.get(c.etiqueta) || 0) + 1 / (c.d + 0.05));
    let etiqueta = "";
    let mejor = 0;
    let total = 0;
    for (const [e, w] of votos) {
      total += w;
      if (w > mejor) [etiqueta, mejor] = [e, w];
    }
    return { etiqueta, confianza: mejor / total, distancia: cercanos[0].d };
  }

  private clasificarMovimiento() {
    if (!this.secuencias.length || this.ventana.length < 10) return null;
    const seq = remuestrear(rebasar(this.ventana.map((c) => c.cuadro)), LARGO_DTW);
    // Mejor muestra de cada seña
    const porEtiqueta = new Map<string, number>();
    for (const t of this.secuencias) {
      const d = dtw(seq, t.s);
      if (d < (porEtiqueta.get(t.etiqueta) ?? Infinity)) porEtiqueta.set(t.etiqueta, d);
    }
    const orden = [...porEtiqueta.entries()].sort((a, b) => a[1] - b[1]);
    const [etiqueta, d] = orden[0];
    const segunda = orden[1]?.[1] ?? Infinity;
    return { etiqueta, d, margen: segunda - d };
  }

  // Un cuadro: pose + muñeca, o null sin mano
  alimentar(cuadro: number[] | null, t: number): { lectura: Lectura; evento: EventoSena | null } {
    const nada: Lectura = { etiqueta: null, confianza: 0, distancia: Infinity, moviendo: false };
    if (!cuadro) {
      this.racha = { etiqueta: "", n: 0 };
      this.ultimaAceptada = ""; // bajar la mano permite repetir letra
      this.ventana = [];
      return { lectura: nada, evento: null };
    }

    this.ventana.push({ cuadro, t });
    while (this.ventana.length && t - this.ventana[0].t > 1600) this.ventana.shift();
    const moviendo = movimiento(this.ventana) > 0.9;

    // Con movimiento
    if (moviendo && t > this.enfriarHasta && t - this.ultimoDtw > 200) {
      this.ultimoDtw = t;
      const m = this.clasificarMovimiento();
      if (m && m.d < this.umbralDtw && m.margen > this.umbralDtw * 0.15) {
        this.enfriarHasta = t + 1200;
        this.ventana = [];
        this.racha = { etiqueta: "", n: 0 };
        this.ultimaAceptada = m.etiqueta;
        const confianza = Math.max(0, Math.min(1, 1 - m.d / this.umbralDtw));
        return {
          lectura: { etiqueta: m.etiqueta, confianza, distancia: m.d, moviendo },
          evento: { tipo: "movimiento", etiqueta: m.etiqueta, confianza },
        };
      }
    }

    // Quieta
    const p = this.clasificarPose(cuadro);
    const lectura: Lectura = { etiqueta: p.etiqueta, confianza: p.confianza, distancia: p.distancia, moviendo };
    if (moviendo || !p.etiqueta || p.confianza < 0.6 || p.distancia > this.umbralPose || t < this.enfriarHasta) {
      this.racha = { etiqueta: "", n: 0 };
      return { lectura, evento: null };
    }
    this.racha = this.racha.etiqueta === p.etiqueta ? { etiqueta: p.etiqueta, n: this.racha.n + 1 } : { etiqueta: p.etiqueta, n: 1 };
    if (this.racha.n === this.opciones.cuadrosParaAceptar && p.etiqueta !== this.ultimaAceptada) {
      this.ultimaAceptada = p.etiqueta;
      return { lectura, evento: { tipo: "pose", etiqueta: p.etiqueta, confianza: p.confianza } };
    }
    return { lectura, evento: null };
  }

  // Umbrales para /senas
  get umbrales() {
    return { pose: this.umbralPose, movimiento: this.umbralDtw };
  }
}

function mediana(v: number[]) {
  const s = [...v].sort((a, b) => a - b);
  return s[Math.floor(s.length / 2)];
}

// Cuánto se movió la mano en ~400 ms
function movimiento(v: { cuadro: number[]; t: number }[]) {
  if (v.length < 4) return 0;
  const fin = v[v.length - 1];
  let i = v.length - 1;
  while (i > 0 && fin.t - v[i].t < 400) i--;
  const ini = v[i];
  const dMuneca = Math.hypot(fin.cuadro[DIM_POSE] - ini.cuadro[DIM_POSE], fin.cuadro[DIM_POSE + 1] - ini.cuadro[DIM_POSE + 1]);
  const dForma = distancia(fin.cuadro, ini.cuadro, DIM_POSE) / 3;
  return dMuneca + dForma;
}
