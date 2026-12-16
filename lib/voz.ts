import type { Idioma } from "./tipos";

// Voz del sistema y reconocimiento de voz

// No guardar la lista si llega vacía
function voces(): Promise<SpeechSynthesisVoice[]> {
  if (typeof window === "undefined" || !("speechSynthesis" in window)) return Promise.resolve([]);
  const ya = speechSynthesis.getVoices();
  if (ya.length) return Promise.resolve(ya);
  return new Promise((res) => {
    const t = setTimeout(() => res(speechSynthesis.getVoices()), 2500);
    speechSynthesis.addEventListener(
      "voiceschanged",
      () => {
        clearTimeout(t);
        res(speechSynthesis.getVoices());
      },
      { once: true },
    );
  });
}

// Voces de broma de macOS
const RARAS = /Eddy|Flo|Grandma|Grandpa|Reed|Rocko|Sandy|Shelley|Albert|Bad News|Bahh|Bells|Boing|Bubbles|Cellos|Good News|Jester|Organ|Superstar|Trinoids|Whisper|Wobble|Zarvox|Fred|Junior|Ralph|Kathy/i;

// Voces del idioma, de mejor a peor
export async function vocesPara(idioma: Idioma) {
  return ordenar(await voces(), idioma);
}

function ordenar(todas: SpeechSynthesisVoice[], idioma: Idioma) {
  const vs = todas.filter((v) => v.lang.toLowerCase().startsWith(idioma) && !RARAS.test(v.name));
  const puntos = (v: SpeechSynthesisVoice) => {
    let p = 0;
    if (/premium|mejorada|enhanced|neural|natural/i.test(v.name)) p += 50;
    if (/google/i.test(v.name)) p += 25;
    if (idioma === "es") {
      if (/es-MX/i.test(v.lang)) p += 30;
      else if (/es-US|es-419/i.test(v.lang)) p += 20;
      if (/Paulina|Juan|Mónica|Monica|Jorge|Diego|Marisol|Angélica/i.test(v.name)) p += 15;
    } else {
      if (/en-US/i.test(v.lang)) p += 30;
      if (/Samantha|Ava|Allison|Evan|Zoe|Daniel/i.test(v.name)) p += 15;
    }
    if (v.localService) p += 5;
    return p;
  };
  return vs.sort((a, b) => puntos(b) - puntos(a));
}

export async function vozPara(idioma: Idioma, nombre?: string | null) {
  const vs = await vocesPara(idioma);
  return (nombre && vs.find((v) => v.name === nombre)) || vs[0];
}

// Parte el texto en frases, para los subtítulos
export function frasesDe(texto: string) {
  const r: { texto: string; desde: number; hasta: number }[] = [];
  const re = /[^.!?¡¿]*[.!?]+["”»)]?|[^.!?]+$/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    if (m[0].trim()) r.push({ texto: m[0].trim(), desde: m.index, hasta: m.index + m[0].length });
    if (m.index === re.lastIndex) re.lastIndex++;
  }
  return r;
}

// Duración aproximada al decirlo
export function duracionEstimadaMs(texto: string, velocidad = 1) {
  return Math.max(1500, (texto.length * 62) / velocidad);
}

export type Habla = { terminado: Promise<boolean>; cancelar(): void };

// Dice el texto frase por frase
export function hablar(
  texto: string,
  opciones: { voz?: SpeechSynthesisVoice; idioma: Idioma; velocidad?: number; mudo?: boolean; alAvanzar?: (letra: number) => void },
): Habla {
  const velocidad = opciones.velocidad ?? 1;
  let cancelado = false;
  let terminar: (ok: boolean) => void = () => {};
  const terminado = new Promise<boolean>((r) => (terminar = r));

  // Sin voz, avanza con un reloj
  if (opciones.mudo || typeof window === "undefined" || !("speechSynthesis" in window) || !speechSynthesis.getVoices().length) {
    const total = duracionEstimadaMs(texto, velocidad);
    const inicio = performance.now();
    const reloj = setInterval(() => {
      const p = Math.min(1, (performance.now() - inicio) / total);
      opciones.alAvanzar?.(Math.floor(p * texto.length));
      if (p >= 1) {
        clearInterval(reloj);
        terminar(true);
      }
    }, 100);
    return {
      terminado,
      cancelar() {
        clearInterval(reloj);
        terminar(false);
      },
    };
  }

  // Por frases, Chrome corta los textos largos
  const frases: { texto: string; desde: number }[] = [];
  const re = /[^.!?¡¿]*[.!?]+|[^.!?]+$/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(texto))) {
    if (m[0].trim()) frases.push({ texto: m[0], desde: m.index });
    if (m.index === re.lastIndex) re.lastIndex++;
  }

  speechSynthesis.cancel();
  let i = 0;
  let vigilante: ReturnType<typeof setTimeout> | null = null;
  const siguiente = () => {
    if (vigilante) clearTimeout(vigilante);
    if (cancelado) return;
    if (i >= frases.length) {
      opciones.alAvanzar?.(texto.length);
      return terminar(true);
    }
    const f = frases[i++];
    const u = new SpeechSynthesisUtterance(f.texto);
    u.lang = opciones.idioma === "es" ? "es-MX" : "en-US";
    // Sin voz elegida, la mejor del idioma, la misma que se elegiría después
    const voz = opciones.voz ?? ordenar(speechSynthesis.getVoices(), opciones.idioma)[0];
    if (voz) u.voice = voz;
    u.rate = velocidad;
    let listo = false;
    const avanzar = () => {
      if (listo) return;
      listo = true;
      opciones.alAvanzar?.(f.desde + f.texto.length);
      siguiente();
    };
    u.onboundary = (e) => opciones.alAvanzar?.(f.desde + e.charIndex);
    u.onend = avanzar;
    u.onerror = (e) => {
      if (e.error === "interrupted" || e.error === "canceled") return;
      // Si falla, espera lo que tardaría
      if (vigilante) clearTimeout(vigilante);
      vigilante = setTimeout(avanzar, duracionEstimadaMs(f.texto, velocidad));
    };
    // Por si el navegador se traba
    vigilante = setTimeout(() => {
      speechSynthesis.cancel();
      avanzar();
    }, duracionEstimadaMs(f.texto, velocidad) * 1.8 + 2500);
    speechSynthesis.speak(u);
  };
  siguiente();

  return {
    terminado,
    cancelar() {
      if (cancelado) return;
      cancelado = true;
      if (vigilante) clearTimeout(vigilante);
      speechSynthesis.cancel();
      terminar(false);
    },
  };
}

// Reconocimiento de voz

type Reconocimiento = {
  lang: string;
  continuous: boolean;
  interimResults: boolean;
  onresult: ((e: { resultIndex: number; results: ArrayLike<ArrayLike<{ transcript: string }> & { isFinal: boolean }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  start(): void;
  stop(): void;
  abort(): void;
};

function claseReconocimiento(): (new () => Reconocimiento) | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as Record<string, unknown>;
  return (w.SpeechRecognition || w.webkitSpeechRecognition || null) as (new () => Reconocimiento) | null;
}

export const puedeEscuchar = () => !!claseReconocimiento();

export type Oido = { detener(): Promise<string>; cancelar(): void };

// Escucha hasta que se detiene, o sola hasta que el alumno se calla (alCallar)
export function escuchar(idioma: Idioma, alOir: (parcial: string) => void, alCallar?: (error?: string) => void): Oido | null {
  const R = claseReconocimiento();
  if (!R) return null;
  const rec = new R();
  rec.lang = idioma === "es" ? "es-MX" : "en-US";
  rec.continuous = true;
  rec.interimResults = true;
  let finales = "";
  let ultimo = "";
  let alTerminar: ((t: string) => void) | null = null;
  let detenido = false;
  let acabo = false;
  const inicio = Date.now();
  let ultimaVoz = 0;
  // Silencio: 1.6 s después de hablar, o 9 s sin decir nada
  const reloj = setInterval(() => {
    if (detenido || !alCallar) return;
    const ahora = Date.now();
    if ((ultimaVoz && ahora - ultimaVoz > 1600) || (!ultimaVoz && ahora - inicio > 9000)) {
      clearInterval(reloj);
      alCallar();
    }
  }, 200);
  rec.onresult = (e) => {
    let parcial = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const r = e.results[i];
      if (r.isFinal) finales += r[0].transcript + " ";
      else parcial += r[0].transcript;
    }
    ultimo = (finales + parcial).trim();
    if (ultimo) ultimaVoz = Date.now();
    alOir(ultimo);
  };
  // Permiso o micrófono: avisa; red: avisa distinto; silencio: solo termina
  rec.onerror = (e) => {
    if (detenido || e.error === "aborted") return;
    clearInterval(reloj);
    if (e.error === "no-speech") alCallar?.();
    else alCallar?.(e.error === "network" ? "red" : e.error === "not-allowed" || e.error === "service-not-allowed" || e.error === "audio-capture" ? "permiso" : "otro");
  };
  rec.onend = () => {
    acabo = true;
    clearInterval(reloj);
    if (alTerminar) alTerminar(ultimo || finales.trim());
    // El navegador cortó solo: se toma como que ya terminó
    else if (!detenido) alCallar?.();
  };
  rec.start();
  return {
    detener() {
      detenido = true;
      clearInterval(reloj);
      if (acabo) return Promise.resolve(ultimo || finales.trim());
      return new Promise((r) => {
        alTerminar = r;
        try {
          rec.stop();
        } catch {
          r(ultimo);
        }
        setTimeout(() => r(ultimo), 1500);
      });
    },
    cancelar() {
      detenido = true;
      clearInterval(reloj);
      alTerminar = null;
      try {
        rec.abort();
      } catch {}
    },
  };
}
