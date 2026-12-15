import { planearClase } from "@/lib/claude";
import { dentroDelLimite, errorJson, ipDe, limiteJson } from "@/lib/limite";
import type { Idioma } from "@/lib/tipos";

export const maxDuration = 120;

const TIPOS = ["image/jpeg", "image/png", "image/webp"] as const;

// Manda el plan conforme se escribe y al final la clase
export async function POST(req: Request) {
  const c = await req.json().catch(() => ({}));
  const idioma: Idioma = c.idioma === "en" ? "en" : "es";
  if (!dentroDelLimite(ipDe(req), "armar")) return limiteJson(idioma);
  const tema = typeof c.tema === "string" ? c.tema.trim().slice(0, 300) : "";
  let imagen: { datos: string; tipo: (typeof TIPOS)[number] } | undefined;
  if (typeof c.imagen === "string") {
    const m = c.imagen.match(/^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=]+)$/);
    if (m && m[2].length < 7_000_000) imagen = { tipo: m[1] as (typeof TIPOS)[number], datos: m[2] };
  }
  if (!tema && !imagen) return Response.json({ error: idioma === "en" ? "Type a topic or add a photo" : "Escribe un tema o manda una foto" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) return errorJson(new Error("SIN_LLAVE"), idioma);

  const piezas = planearClase({ tema, idioma, imagen });
  const cod = new TextEncoder();
  const inicio = Date.now();
  let latido: ReturnType<typeof setInterval> | null = null;
  let ultimo = Date.now();
  const parar = () => {
    if (latido) clearInterval(latido);
    latido = null;
  };
  return new Response(
    new ReadableStream({
      // Latido para que no se corte la conexión
      start(control) {
        control.enqueue(cod.encode(JSON.stringify({ tipo: "inicio" }) + "\n"));
        latido = setInterval(() => {
          if (Date.now() - ultimo < 3000) return;
          try {
            control.enqueue(cod.encode(JSON.stringify({ tipo: "latido", segundos: Math.round((Date.now() - inicio) / 1000) }) + "\n"));
          } catch {
            parar();
          }
        }, 3000);
      },
      async pull(control) {
        try {
          const { value, done } = await piezas.next();
          if (done) {
            parar();
            return control.close();
          }
          ultimo = Date.now();
          control.enqueue(cod.encode(JSON.stringify(value) + "\n"));
        } catch (e) {
          console.error(e);
          const error = idioma === "en" ? "The class couldn't be planned. Try again." : "No se pudo armar la clase. Intenta otra vez.";
          const detalle = process.env.NODE_ENV === "development" ? ` (${String(e instanceof Error ? e.message : e).slice(0, 400)})` : "";
          control.enqueue(cod.encode(JSON.stringify({ tipo: "error", error: error + detalle }) + "\n"));
          parar();
          control.close();
        }
      },
      cancel() {
        parar();
        piezas.return(undefined);
      },
    }),
    { headers: { "content-type": "application/x-ndjson; charset=utf-8", "cache-control": "no-store" } },
  );
}
