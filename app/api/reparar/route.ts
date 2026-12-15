import { repararSimulacion } from "@/lib/claude";
import { dentroDelLimite, errorJson, ipDe, limiteJson } from "@/lib/limite";
import type { Idioma, Simulacion } from "@/lib/tipos";

export const maxDuration = 120;

export async function POST(req: Request) {
  const c = await req.json().catch(() => ({}));
  const idioma: Idioma = c.idioma === "en" ? "en" : "es";
  if (!dentroDelLimite(ipDe(req), "armar")) return limiteJson(idioma);
  const sim = c.sim as Simulacion | undefined;
  const problema = typeof c.problema === "string" ? c.problema.slice(0, 3000) : "";
  if (!sim || typeof sim.codigo !== "string" || !problema) return Response.json({ error: "Faltan datos" }, { status: 400 });
  try {
    return Response.json(await repararSimulacion({ sim: { ...sim, codigo: sim.codigo.slice(0, 40000) }, problema, idioma }));
  } catch (e) {
    return errorJson(e, idioma);
  }
}
