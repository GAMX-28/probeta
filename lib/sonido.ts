// Gráficas con sonido: y es el tono, x el tiempo y el paneo

export const FREC_MIN = 220;
export const FREC_MAX = 880;

// 0..1 a frecuencia, escala logarítmica
export function frecuenciaPara(n: number) {
  const v = Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0.5));
  return FREC_MIN * Math.pow(FREC_MAX / FREC_MIN, v);
}

// 0..1 a paneo, de izquierda a derecha
export function panPara(n: number) {
  const v = Math.min(1, Math.max(0, Number.isFinite(n) ? n : 0.5));
  return -0.9 + 1.8 * v;
}

// Duración total, hasta unos 3 s
export function duracionPara(cuantos: number) {
  return Math.round(Math.min(3000, Math.max(1200, cuantos * 40)));
}

export type Nota = { t: number; frec: number; pan: number };
export type Marca = { t: number; tipo: "maximo" | "minimo" | "cero" };
export type Plan = { duracion: number; notas: Nota[]; marcas: Marca[] };

const MAX_NOTAS = 240;

// Plan de notas en ms, sin audio
export function planSonificacion(puntos: [number, number][], duracionMs?: number): Plan {
  const validos = puntos.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (validos.length < 2) return { duracion: 0, notas: [], marcas: [] };
  const duracion = duracionMs ?? duracionPara(validos.length);

  let xmin = Infinity;
  let xmax = -Infinity;
  let ymin = Infinity;
  let ymax = -Infinity;
  let iMax = 0;
  let iMin = 0;
  validos.forEach(([x, y], i) => {
    if (x < xmin) xmin = x;
    if (x > xmax) xmax = x;
    if (y > ymax) {
      ymax = y;
      iMax = i;
    }
    if (y < ymin) {
      ymin = y;
      iMin = i;
    }
  });
  const rangoX = xmax - xmin;
  const rangoY = ymax - ymin;
  // Si x no cambia, se reparte en orden
  const tiempoDe = (i: number) => (rangoX > 1e-12 ? ((validos[i][0] - xmin) / rangoX) * duracion : (i / (validos.length - 1)) * duracion);
  const altura = (y: number) => (rangoY > 1e-12 ? (y - ymin) / rangoY : 0.5);

  // Muchos puntos: muestrea sin perder máximo y mínimo
  const salto = Math.max(1, Math.ceil(validos.length / MAX_NOTAS));
  const notas: Nota[] = [];
  validos.forEach(([, y], i) => {
    if (i % salto !== 0 && i !== iMax && i !== iMin && i !== validos.length - 1) return;
    const t = tiempoDe(i);
    notas.push({ t, frec: frecuenciaPara(altura(y)), pan: panPara(duracion ? t / duracion : 0) });
  });

  notas.sort((a, b) => a.t - b.t);

  const marcas: Marca[] = [];
  if (rangoY > 1e-12) {
    marcas.push({ t: tiempoDe(iMax), tipo: "maximo" });
    marcas.push({ t: tiempoDe(iMin), tipo: "minimo" });
  }
  if (ymin < 0 && ymax > 0) {
    for (let i = 1; i < validos.length; i++) {
      const a = validos[i - 1][1];
      const b = validos[i][1];
      if ((a < 0 && b >= 0) || (a > 0 && b <= 0)) {
        const f = a / (a - b);
        const t = tiempoDe(i - 1) + (tiempoDe(i) - tiempoDe(i - 1)) * f;
        // Cruces muy juntos, se deja uno
        if (!marcas.some((m) => m.tipo === "cero" && Math.abs(m.t - t) < 120)) marcas.push({ t, tipo: "cero" });
      }
    }
  }
  marcas.sort((a, b) => a.t - b.t);
  return { duracion, notas, marcas };
}

// Audio
let ctxCompartido: AudioContext | null = null;

// El AudioContext se crea al primer toque
export function contexto(): AudioContext | null {
  if (typeof window === "undefined") return null;
  if (!ctxCompartido) {
    const Clase = window.AudioContext || (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!Clase) return null;
    ctxCompartido = new Clase();
  }
  if (ctxCompartido.state === "suspended") ctxCompartido.resume().catch(() => {});
  return ctxCompartido;
}

const VOLUMEN = 0.12;

function paneador(ctx: BaseAudioContext): StereoPannerNode | null {
  return typeof ctx.createStereoPanner === "function" ? ctx.createStereoPanner() : null;
}

// Marca de máximo, mínimo o cruce por cero
function marca(ctx: BaseAudioContext, destino: AudioNode, cuando: number, tipo: Marca["tipo"]) {
  const osc = ctx.createOscillator();
  const g = ctx.createGain();
  osc.connect(g);
  g.connect(destino);
  if (tipo === "maximo") {
    // campanita aguda que sube
    osc.type = "sine";
    osc.frequency.setValueAtTime(1320, cuando);
    osc.frequency.exponentialRampToValueAtTime(1760, cuando + 0.08);
  } else if (tipo === "minimo") {
    // golpe grave que baja
    osc.type = "sine";
    osc.frequency.setValueAtTime(165, cuando);
    osc.frequency.exponentialRampToValueAtTime(110, cuando + 0.12);
  } else {
    // clic seco
    osc.type = "square";
    osc.frequency.setValueAtTime(2000, cuando);
  }
  const largo = tipo === "cero" ? 0.03 : 0.16;
  const pico = tipo === "cero" ? 0.05 : 0.09;
  g.gain.setValueAtTime(0, cuando);
  g.gain.linearRampToValueAtTime(pico, cuando + 0.005);
  g.gain.exponentialRampToValueAtTime(0.0001, cuando + largo);
  osc.start(cuando);
  osc.stop(cuando + largo + 0.02);
}

export type Reproduccion = { detener(): void };

// Toca la gráfica completa
export function sonificar(
  puntos: [number, number][],
  op: { duracionMs?: number; alTerminar?: () => void; contexto?: BaseAudioContext } = {},
): Reproduccion {
  const plan = planSonificacion(puntos, op.duracionMs);
  const ctx = op.contexto ?? contexto();
  let terminado = false;
  const avisar = () => {
    if (terminado) return;
    terminado = true;
    op.alTerminar?.();
  };
  if (!ctx || !plan.notas.length) {
    setTimeout(avisar, 0);
    return { detener: avisar };
  }

  const inicio = ctx.currentTime + 0.05;
  const dur = plan.duracion / 1000;
  const salida = ctx.createGain();
  salida.connect(ctx.destination);

  const osc = ctx.createOscillator();
  osc.type = "triangle";
  const g = ctx.createGain();
  const pan = paneador(ctx);
  osc.connect(g);
  if (pan) {
    g.connect(pan);
    pan.connect(salida);
  } else g.connect(salida);

  osc.frequency.setValueAtTime(plan.notas[0].frec, inicio);
  pan?.pan.setValueAtTime(plan.notas[0].pan, inicio);
  for (const n of plan.notas.slice(1)) {
    const cuando = inicio + n.t / 1000;
    osc.frequency.exponentialRampToValueAtTime(n.frec, cuando);
    pan?.pan.linearRampToValueAtTime(n.pan, cuando);
  }
  // Fade de entrada y salida
  g.gain.setValueAtTime(0, inicio);
  g.gain.linearRampToValueAtTime(VOLUMEN, inicio + 0.04);
  g.gain.setValueAtTime(VOLUMEN, inicio + dur);
  g.gain.linearRampToValueAtTime(0, inicio + dur + 0.08);
  osc.start(inicio);
  osc.stop(inicio + dur + 0.1);

  for (const m of plan.marcas) marca(ctx, salida, inicio + m.t / 1000, m.tipo);

  const reloj = setTimeout(() => {
    salida.disconnect();
    avisar();
  }, plan.duracion + 200);

  return {
    detener() {
      if (terminado) return;
      clearTimeout(reloj);
      const ahora = ctx.currentTime;
      salida.gain.cancelScheduledValues(ahora);
      salida.gain.setValueAtTime(salida.gain.value, ahora);
      salida.gain.linearRampToValueAtTime(0, ahora + 0.05);
      setTimeout(() => {
        try {
          osc.stop();
        } catch {}
        salida.disconnect();
      }, 80);
      avisar();
    },
  };
}

export type TonoVivo = { actualizar(n: number | null): void; detener(): void };

// Tono en vivo, null lo calla
export function tonoEnVivo(op: { contexto?: BaseAudioContext } = {}): TonoVivo {
  const ctx = op.contexto ?? contexto();
  if (!ctx) return { actualizar() {}, detener() {} };
  const osc = ctx.createOscillator();
  osc.type = "sine";
  const g = ctx.createGain();
  osc.connect(g);
  g.connect(ctx.destination);
  g.gain.setValueAtTime(0, ctx.currentTime);
  osc.frequency.setValueAtTime(frecuenciaPara(0.5), ctx.currentTime);
  osc.start();
  let vivo = true;
  return {
    actualizar(n) {
      if (!vivo) return;
      const ahora = ctx.currentTime;
      if (n === null || !Number.isFinite(n)) {
        g.gain.setTargetAtTime(0, ahora, 0.05);
        return;
      }
      osc.frequency.setTargetAtTime(frecuenciaPara(n), ahora, 0.05);
      g.gain.setTargetAtTime(VOLUMEN * 0.6, ahora, 0.05);
    },
    detener() {
      if (!vivo) return;
      vivo = false;
      const ahora = ctx.currentTime;
      g.gain.cancelScheduledValues(ahora);
      g.gain.setTargetAtTime(0, ahora, 0.03);
      setTimeout(() => {
        try {
          osc.stop();
        } catch {}
        g.disconnect();
      }, 200);
    },
  };
}
