import { actuarCompa, type PeticionCompa } from "@/lib/claude";
import { dentroDelLimite, errorJson, ipDe, limiteJson } from "@/lib/limite";

export const maxDuration = 60;

const corto = (v: unknown, n: number) => (typeof v === "string" ? v.slice(0, n) : "");

export async function POST(req: Request) {
  const c = await req.json().catch(() => ({}));
  if (!dentroDelLimite(ipDe(req), "compa")) return limiteJson(c.idioma === "en" ? "en" : "es");
  const s = c.sim;
  const k = c.clase;
  const p: PeticionCompa = {
    idioma: c.idioma === "en" ? "en" : "es",
    sim: s
      ? {
          titulo: corto(s.titulo, 80),
          tema: corto(s.tema, 200),
          resumen: corto(s.resumen, 400),
          conceptos: Array.isArray(s.conceptos) ? s.conceptos.slice(0, 6).map((x: unknown) => corto(x, 120)) : [],
          experimentos: Array.isArray(s.experimentos)
            ? s.experimentos.slice(0, 4).map((e: Record<string, unknown>) => ({
                titulo: corto(e?.titulo, 100),
                pregunta: corto(e?.pregunta, 300),
                opciones: Array.isArray(e?.opciones) ? e.opciones.slice(0, 4).map((o: unknown) => corto(o, 100)) : [],
                cambios: Array.isArray(e?.cambios)
                  ? e.cambios.slice(0, 6).map((x: { id?: unknown; valor?: unknown }) => ({ id: corto(x?.id, 40), valor: typeof x?.valor === "number" || typeof x?.valor === "boolean" ? x.valor : corto(x?.valor, 60) }))
                  : [],
                observar: corto(e?.observar, 300),
              }))
            : [],
        }
      : null,
    clase: k ? { titulo: corto(k.titulo, 100), materia: corto(k.materia, 60), pasos: corto(k.pasos, 800), paso: corto(k.paso, 2500) } : null,
    controles: corto(c.controles, 1500),
    estado: corto(c.estado, 1500),
    historial: Array.isArray(c.historial)
      ? c.historial.slice(-16).map((h: { de?: string; texto?: unknown }) => ({ de: h.de === "alumno" || h.de === "sistema" ? h.de : "compa", texto: corto(h.texto, 500) }))
      : [],
    evento: corto(c.evento, 500),
  };
  try {
    return Response.json(await actuarCompa(p));
  } catch (e) {
    return errorJson(e, p.idioma);
  }
}
