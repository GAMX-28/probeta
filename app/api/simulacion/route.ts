import { generarSimulacion } from "@/lib/claude";
import { dentroDelLimite, errorJson, ipDe, limiteJson } from "@/lib/limite";
import type { Idioma } from "@/lib/tipos";

export const maxDuration = 120;

// Manda el código conforme se escribe y al final la simulación
export async function POST(req: Request) {
  const c = await req.json().catch(() => ({}));
  const idioma: Idioma = c.idioma === "en" ? "en" : "es";
  if (!dentroDelLimite(ipDe(req), "armar")) return limiteJson(idioma);
  const tema = typeof c.tema === "string" ? c.tema.trim().slice(0, 200) : "";
  if (!tema) return Response.json({ error: idioma === "en" ? "Type a topic" : "Escribe un tema" }, { status: 400 });
  if (!process.env.ANTHROPIC_API_KEY) return errorJson(new Error("SIN_LLAVE"), idioma);

  const piezas = generarSimulacion(tema, idioma);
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
          const error = idioma === "en" ? "The simulation couldn't be generated. Try again." : "No se pudo generar la simulación. Intenta otra vez.";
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
