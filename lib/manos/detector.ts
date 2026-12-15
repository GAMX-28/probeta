import { FilesetResolver, HandLandmarker } from "@mediapipe/tasks-vision";

// Detector de manos de MediaPipe (de public/mediapipe o del CDN)

const MODELO_LOCAL = "/mediapipe/hand_landmarker.task";
const MODELO_REMOTO = "https://storage.googleapis.com/mediapipe-models/hand_landmarker/hand_landmarker/float16/1/hand_landmarker.task";
const WASM_LOCAL = "/mediapipe/wasm";
const WASM_REMOTO = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.4.0/wasm";

let detector: Promise<HandLandmarker> | null = null;

async function existe(url: string) {
  try {
    const r = await fetch(url, { method: "HEAD" });
    return r.ok;
  } catch {
    return false;
  }
}

export function obtenerDetector() {
  detector ??= (async () => {
    const wasm = (await existe(`${WASM_LOCAL}/vision_wasm_internal.js`)) ? WASM_LOCAL : WASM_REMOTO;
    const modelo = (await existe(MODELO_LOCAL)) ? MODELO_LOCAL : MODELO_REMOTO;
    const archivos = await FilesetResolver.forVisionTasks(wasm);
    const crear = (delegate: "GPU" | "CPU") =>
      HandLandmarker.createFromOptions(archivos, {
        baseOptions: { modelAssetPath: modelo, delegate },
        runningMode: "VIDEO",
        numHands: 1,
        minHandDetectionConfidence: 0.6,
        minHandPresenceConfidence: 0.6,
        minTrackingConfidence: 0.5,
      });
    try {
      return await crear("GPU");
    } catch {
      return await crear("CPU");
    }
  })();
  detector.catch(() => (detector = null));
  return detector;
}
