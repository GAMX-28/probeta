import { connection } from "next/server";

// Dice si el servidor tiene la IA configurada, sin revelar nada más
export async function GET() {
  await connection();
  return Response.json({ ia: !!process.env.ANTHROPIC_API_KEY });
}
