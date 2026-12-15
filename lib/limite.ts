import "server-only";
import type { Idioma } from "./tipos";

// Límite por IP para la demo pública
const VENTANA_MS = 10 * 60 * 1000;
const MAXIMOS = {
  armar: Number(process.env.LIMITE_ARMAR || 12),
  compa: Number(process.env.LIMITE_COMPA || 90),
};
const visitas = new Map<string, number[]>();

export function ipDe(req: Request) {
  return req.headers.get("x-forwarded-for")?.split(",")[0].trim() || req.headers.get("x-real-ip") || "local";
}

export function dentroDelLimite(ip: string, cubeta: keyof typeof MAXIMOS) {
  const clave = `${cubeta}:${ip}`;
  const ahora = Date.now();
  const recientes = (visitas.get(clave) || []).filter((t) => ahora - t < VENTANA_MS);
  if (recientes.length >= MAXIMOS[cubeta]) {
    visitas.set(clave, recientes);
    return false;
  }
  recientes.push(ahora);
  visitas.set(clave, recientes);
  return true;
}

const MENSAJES = {
  es: {
    sinLlave: "Falta ANTHROPIC_API_KEY en .env.local. Mientras, prueba los laboratorios de ejemplo.",
    fallo: "Algo falló del lado del servidor. Intenta otra vez.",
    limite: "Vas muy rápido. Espera unos minutos y vuelve a intentarlo.",
  },
  en: {
    sinLlave: "ANTHROPIC_API_KEY is missing in .env.local. Meanwhile, try the ready-made labs.",
    fallo: "Something failed on the server. Try again.",
    limite: "Too many requests in a row. Wait a few minutes and try again.",
  },
};

export const limiteJson = (idioma: Idioma) => Response.json({ error: MENSAJES[idioma].limite }, { status: 429 });

export function errorJson(e: unknown, idioma: Idioma = "es") {
  const m = e instanceof Error ? e.message : String(e);
  if (m === "SIN_LLAVE") return Response.json({ error: MENSAJES[idioma].sinLlave }, { status: 503 });
  console.error(e);
  // En desarrollo muestra el error real
  const detalle = process.env.NODE_ENV === "development" ? ` (${m.slice(0, 400)})` : "";
  return Response.json({ error: MENSAJES[idioma].fallo + detalle }, { status: 500 });
}
