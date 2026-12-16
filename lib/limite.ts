import "server-only";
import type { Idioma } from "./tipos";

// Límite por IP para la demo pública
const VENTANA_MS = 10 * 60 * 1000;
const MAXIMOS = {
  armar: Number(process.env.LIMITE_ARMAR || 30),
  reparar: Number(process.env.LIMITE_REPARAR || 40),
  compa: Number(process.env.LIMITE_COMPA || 120),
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
    sinLlave: process.env.NODE_ENV === "development" ? "Falta ANTHROPIC_API_KEY en .env.local. Mientras, prueba los laboratorios de ejemplo." : "Este servidor todavía no tiene la IA configurada. Mientras, prueba los laboratorios de ejemplo.",
    fallo: "Algo falló del lado del servidor. Intenta otra vez.",
    limite: "Vas muy rápido. Espera unos minutos y vuelve a intentarlo.",
    sinSaldo: "La demo pública llegó a su límite de uso. Mientras, abre uno de los laboratorios de ejemplo.",
  },
  en: {
    sinLlave: process.env.NODE_ENV === "development" ? "ANTHROPIC_API_KEY is missing in .env.local. Meanwhile, try the ready-made labs." : "This server doesn't have the AI set up yet. Meanwhile, try the ready-made labs.",
    fallo: "Something failed on the server. Try again.",
    limite: "Too many requests in a row. Wait a few minutes and try again.",
    sinSaldo: "The public demo hit its usage limit. Meanwhile, open one of the ready-made labs.",
  },
};

export const limiteJson = (idioma: Idioma) => Response.json({ error: MENSAJES[idioma].limite }, { status: 429 });

// Saldo o límite de gasto de la API agotado
const sinSaldo = (m: string) => /credit balance|usage limit|spend limit|billing/i.test(m);

// El texto de error para el alumno, con el detalle real en desarrollo
export function mensajeFallo(e: unknown, idioma: Idioma, porDefecto: string) {
  const m = e instanceof Error ? e.message : String(e);
  if (sinSaldo(m)) return MENSAJES[idioma].sinSaldo;
  return porDefecto + (process.env.NODE_ENV === "development" ? ` (${m.slice(0, 400)})` : "");
}

export function errorJson(e: unknown, idioma: Idioma = "es") {
  const m = e instanceof Error ? e.message : String(e);
  if (m === "SIN_LLAVE") return Response.json({ error: MENSAJES[idioma].sinLlave }, { status: 503 });
  if (sinSaldo(m)) return Response.json({ error: MENSAJES[idioma].sinSaldo }, { status: 503 });
  console.error(e);
  // En desarrollo muestra el error real
  const detalle = process.env.NODE_ENV === "development" ? ` (${m.slice(0, 400)})` : "";
  return Response.json({ error: MENSAJES[idioma].fallo + detalle }, { status: 500 });
}
