// Copia MediaPipe a public/ al hacer npm install
import { copyFile, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import path from "node:path";

const raiz = process.cwd();
const destino = path.join(raiz, "public", "mediapipe");
const wasm = path.join(raiz, "node_modules", "@mediapipe", "tasks-vision", "wasm");
const MODELO = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";

await mkdir(path.join(destino, "wasm"), { recursive: true });
try {
  for (const f of await readdir(wasm)) await copyFile(path.join(wasm, f), path.join(destino, "wasm", f));
  console.log("MediaPipe: wasm copiado");
} catch (e) {
  console.warn("MediaPipe: no se copió el wasm:", e.message);
}

const archivoModelo = path.join(destino, "hand_landmarker.task");
const yaEsta = await stat(archivoModelo).then((s) => s.size > 1_000_000).catch(() => false);
if (!yaEsta) {
  try {
    const r = await fetch(MODELO);
    if (!r.ok) throw new Error(`HTTP ${r.status}`);
    await writeFile(archivoModelo, Buffer.from(await r.arrayBuffer()));
    console.log("MediaPipe: modelo de manos descargado");
  } catch (e) {
    console.warn("MediaPipe: no se bajó el modelo (se usará el CDN):", e.message);
  }
}
