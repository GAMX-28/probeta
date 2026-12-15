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

export const naturalLista = (id: string) => listas.has(id);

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
        avances.get(id)?.(1);
      },
      () => sesiones.delete(id),
    );
    sesiones.set(id, s);
  }
  return s;
}

// Como hablar(), con la voz natural
export function hablarNatural(texto: string, id: string, alAvanzar?: (letra: number) => void): Habla {
  const frases = frasesDe(texto);
  let cancelado = false;
  let audio: HTMLAudioElement | null = null;
  let terminar: (ok: boolean) => void = () => {};
  const terminado = new Promise<boolean>((r) => (terminar = r));
  const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));

  (async () => {
    const sesion = await prepararNatural(id).catch(() => null);
    const sintetizar = (i: number) => (sesion && i < frases.length ? sesion.predict(frases[i].texto).catch(() => null) : Promise.resolve(null));
    let siguiente = sintetizar(0);
    for (let i = 0; i < frases.length; i++) {
      const sonido = await siguiente;
      if (cancelado) return;
      siguiente = sintetizar(i + 1);
      alAvanzar?.(frases[i].desde);
      if (sonido) {
        const url = URL.createObjectURL(sonido);
        audio = new Audio(url);
        await new Promise<void>((listo) => {
          audio!.onended = () => listo();
          audio!.onerror = () => listo();
          audio!.play().catch(() => listo());
        });
        URL.revokeObjectURL(url);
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
      terminar(false);
    },
  };
}
