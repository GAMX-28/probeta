import { limpiarPruebas, repararSimulacion } from "@/lib/claude";
import { dentroDelLimite, errorJson, ipDe, limiteJson } from "@/lib/limite";
import type { Idioma, Simulacion } from "@/lib/tipos";

export const maxDuration = 300;

export async function POST(req: Request) {
  const c = await req.json().catch(() => ({}));
  const idioma: Idioma = c.idioma === "en" ? "en" : "es";
  if (!dentroDelLimite(ipDe(req), "reparar")) return limiteJson(idioma);
  const sim = c.sim as Simulacion | undefined;
  const problema = typeof c.problema === "string" ? c.problema.slice(0, 3000) : "";
  if (!sim || typeof sim.codigo !== "string" || !problema || sim.codigo.length > 60000)
    return Response.json({ error: idioma === "en" ? "Missing data" : "Faltan datos" }, { status: 400 });
  // Solo lo que hace falta para reparar, con tamaños acotados
  const limpia = { ...sim, tema: String(sim.tema ?? "").slice(0, 400), codigo: sim.codigo, pruebas: limpiarPruebas(sim.pruebas) };
  try {
    return Response.json(await repararSimulacion({ sim: limpia, problema, idioma }));
  } catch (e) {
    return errorJson(e, idioma);
  }
}
