import type { Idioma } from "./tipos";
import { duracionEstimadaMs, frasesDe, type Habla } from "./voz";

// Voces de Piper en el navegador, se descargan una vez

type Sesion = { predict(texto: string): Promise<Blob> };

export const VOCES_NATURALES: Record<Idioma, { id: string; nombre: string }[]> = {
  es: [
    { id: "es_MX-claude-high", nombre: "México, natural" },
    { id: "es_MX-ald-medium-v2", nombre: "México, natural (nueva)" },
    { id: "es_MX-ald-medium", nombre: "México, natural 2" },
    { id: "es_ES-sharvard-medium", nombre: "España, natural" },
  ],
  en: [
    { id: "en_US-hfc_female-medium", nombre: "US, natural (woman)" },
    { id: "en_US-lessac-high", nombre: "US, natural 2" },
    { id: "en_US-ryan-high", nombre: "US, natural (man)" },
  ],
};

export const vozNaturalPorDefecto = (idioma: Idioma) => VOCES_NATURALES[idioma][0].id;

// Se carga de /public/voz, fuera del bundle
const importar = new Function("u", "return import(u)") as (u: string) => Promise<{ TtsSession: { create(o: unknown): Promise<Sesion> } }>;

const sesiones = new Map<string, Promise<Sesion>>();
const listas = new Set<string>();
const avances = new Map<string, (f: number) => void>();
const fallidas = new Set<string>();

export const naturalLista = (id: string) => listas.has(id);
export const naturalFallo = (id: string) => fallidas.has(id);

// Descarga y prepara la voz (progreso de 0 a 1)
export function prepararNatural(id: string, alProgreso?: (f: number) => void): Promise<Sesion> {
  if (alProgreso) avances.set(id, alProgreso);
  let s = sesiones.get(id);
  if (!s) {
    s = importar("/voz/piper-tts-web.js").then((m) =>
      m.TtsSession.create({
        voiceId: id,
        progress: (p: { url?: string; loaded: number; total: number }) => {
          if (p.total && !String(p.url).startsWith("tts://")) avances.get(id)?.(Math.min(1, p.loaded / p.total));
        },
      }),
    );
    s.then(
      () => {
        listas.add(id);
        fallidas.delete(id);
        avances.get(id)?.(1);
      },
      () => {
        sesiones.delete(id);
        fallidas.add(id);
      },
    );
    sesiones.set(id, s);
  }
  return s;
}

// Audio ya sintetizado por frase, para que Probeta empiece a hablar al instante
const cache = new Map<string, Promise<Blob | null>>();
type Trabajo = { clave: string; sesion: Sesion; frase: string; listo: (b: Blob | null) => void };
const urgentes: Trabajo[] = [];
const despues: Trabajo[] = [];
let trabajando = false;

// Una frase a la vez; lo que se va a decir ya pasa antes que lo que se adelanta
async function trabajar() {
  if (trabajando) return;
  trabajando = true;
  while (urgentes.length || despues.length) {
    const w = (urgentes.shift() ?? despues.shift())!;
    w.listo(await w.sesion.predict(w.frase).catch(() => null));
  }
  trabajando = false;
}

function audioDe(id: string, frase: string, sesion: Sesion | null, urgente: boolean): Promise<Blob | null> {
  const clave = `${id}|${frase}`;
  const hay = cache.get(clave);
  if (hay) {
    // Si estaba en espera para después, se adelanta
    const i = urgente ? despues.findIndex((w) => w.clave === clave) : -1;
    if (i >= 0) urgentes.push(...despues.splice(i, 1));
    return hay;
  }
  if (!sesion) return Promise.resolve(null);
  const p = new Promise<Blob | null>((listo) => (urgente ? urgentes : despues).push({ clave, sesion, frase, listo }));
  cache.set(clave, p);
  if (cache.size > 80) cache.delete(cache.keys().next().value as string);
  trabajar();
  return p;
}

// Sintetiza de antemano lo que va a decir, si la voz ya está lista
export function precalentar(texto: string, id: string) {
  if (!texto || !listas.has(id)) return;
  prepararNatural(id).then(
    (s) => frasesDe(texto).forEach((f) => audioDe(id, f.texto, s, false)),
    () => {},
  );
}

// Como hablar(), con la voz natural
export function hablarNatural(texto: string, id: string, alAvanzar?: (letra: number) => void, respaldo?: () => Habla): Habla {
  const frases = frasesDe(texto);
  let cancelado = false;
  let audio: HTMLAudioElement | null = null;
  let otra: Habla | null = null;
  let terminar: (ok: boolean) => void = () => {};
  const terminado = new Promise<boolean>((r) => (terminar = r));
  const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

  (async () => {
    // Si la voz no carga a tiempo, esta frase sale con la de respaldo
    const sesion = await Promise.race([prepararNatural(id).catch(() => null), esperar(listas.has(id) ? 60000 : 12000).then(() => null)]);
    if (cancelado) return;
    if (!sesion && respaldo) {
      otra = respaldo();
      otra.terminado.then(terminar);
      return;
    }
    const sintetizar = (i: number) => (i < frases.length ? audioDe(id, frases[i].texto, sesion, true) : Promise.resolve(null));
    let siguiente = sintetizar(0);
    for (let i = 0; i < frases.length; i++) {
      const sonido = await siguiente;
      if (cancelado) return;
      siguiente = sintetizar(i + 1);
      alAvanzar?.(frases[i].desde);
      if (sonido) {
        const url = URL.createObjectURL(sonido);
        audio = new Audio(url);
        const sono = await new Promise<boolean>((listo) => {
          audio!.onended = () => listo(true);
          audio!.onerror = () => listo(false);
          audio!.play().catch(() => listo(false));
        });
        URL.revokeObjectURL(url);
        // Si el navegador no dejó sonar, los subtítulos siguen a buen ritmo
        if (!sono && !cancelado) await esperar(duracionEstimadaMs(frases[i].texto));
      } else await esperar(duracionEstimadaMs(frases[i].texto));
      if (cancelado) return;
      alAvanzar?.(frases[i].hasta);
    }
    terminar(true);
  })();

  return {
    terminado,
    cancelar() {
      if (cancelado) return;
      cancelado = true;
      audio?.pause();
      otra?.cancelar();
      terminar(false);
    },
  };
}
