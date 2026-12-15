import { describirLaboratorio } from "@/lib/describir";
import { dentroDelLimite, errorJson, ipDe, limiteJson } from "@/lib/limite";
import type { Idioma } from "@/lib/tipos";

export const maxDuration = 30;

export async function POST(req: Request) {
  const c = await req.json().catch(() => ({}));
  const idioma: Idioma = c.idioma === "en" ? "en" : "es";
  if (!dentroDelLimite(ipDe(req), "compa")) return limiteJson(idioma);
  const titulo = typeof c.titulo === "string" ? c.titulo : "";
  const estado = typeof c.estado === "string" ? c.estado : "";
  if (!titulo && !estado) return Response.json({ error: idioma === "en" ? "Missing data" : "Faltan datos" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) return errorJson(new Error("SIN_LLAVE"), idioma);
  try {
    const texto = await describirLaboratorio({ idioma, titulo, estado, imagen: typeof c.imagen === "string" ? c.imagen : undefined });
    return Response.json({ texto });
  } catch (e) {
    return errorJson(e, idioma);
  }
}
