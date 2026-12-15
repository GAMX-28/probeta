import { writeFile } from "node:fs/promises";
import path from "node:path";

// Solo en desarrollo: guarda las señas en public/manos/senas.json
export async function POST(req: Request) {
  if (process.env.NODE_ENV !== "development") return Response.json({ error: "Solo en desarrollo" }, { status: 403 });
  const d = await req.json().catch(() => null);
  if (!d || typeof d !== "object" || !("estaticas" in d) || !("dinamicas" in d)) {
    return Response.json({ error: "Formato inválido" }, { status: 400 });
  }
  await writeFile(path.join(process.cwd(), "public", "manos", "senas.json"), JSON.stringify(d));
  return Response.json({ ok: true });
}
