import { DIM_POSE } from "./normalizar";

// Señas grabadas (opcional): poses y secuencias

export type Dataset = {
  version: 1;
  estaticas: Record<string, number[][]>; // etiqueta -> poses (63)
  dinamicas: Record<string, number[][][]>; // etiqueta -> muestras -> cuadros (65)
};

export const vacio = (): Dataset => ({ version: 1, estaticas: {}, dinamicas: {} });

export const ALFABETO = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J", "K", "L", "M", "N", "Ñ", "O", "P", "Q", "R", "S", "T", "U", "V", "W", "X", "Y", "Z"];

// En LSM estas letras llevan movimiento.
export const LETRAS_CON_MOVIMIENTO = new Set(["J", "K", "Ñ", "Q", "X", "Z"]);

// Señas con movimiento útiles en el lab
export const SENAS_BASE = ["REPETIR", "NO_ENTIENDO", "EJEMPLO", "PAUSA", "SEGUIR", "PREGUNTA", "ENVIAR", "BORRAR"];

export const esLetra = (e: string) => ALFABETO.includes(e);

export type ComandoLSM = "seguir" | "pausa" | "repetir" | "no_entiendo" | "ejemplo";
export type AccionLSM = ComandoLSM | "preguntar" | "enviar" | "borrar" | "espacio";

// Acción de una seña grabada, o null
export function accionDeSena(e: string): AccionLSM | null {
  switch (e) {
    case "REPITE":
    case "REPETIR":
      return "repetir";
    case "NO_ENTIENDO":
    case "NO_ENTENDER":
      return "no_entiendo";
    case "EJEMPLO":
      return "ejemplo";
    case "PAUSA":
    case "ALTO":
      return "pausa";
    case "SIGUE":
    case "SEGUIR":
    case "CONTINUAR":
    case "LANZAR":
      return "seguir";
    case "PREGUNTA":
    case "PREGUNTAR":
      return "preguntar";
    case "ENVIAR":
    case "LISTO":
      return "enviar";
    case "BORRAR":
      return "borrar";
    case "ESPACIO":
      return "espacio";
    default:
      return null;
  }
}

const CLAVE_LOCAL = "probeta-senas";

function valido(d: unknown): d is Dataset {
  return !!d && typeof d === "object" && "estaticas" in d && "dinamicas" in d;
}

export function juntar(a: Dataset, b: Dataset): Dataset {
  const r = vacio();
  for (const fuente of [a, b]) {
    for (const [k, v] of Object.entries(fuente.estaticas)) r.estaticas[k] = [...(r.estaticas[k] || []), ...v.filter((x) => x.length === DIM_POSE)];
    for (const [k, v] of Object.entries(fuente.dinamicas)) r.dinamicas[k] = [...(r.dinamicas[k] || []), ...v];
  }
  return r;
}

// Señas del repo más las de este navegador
export async function cargarDataset(): Promise<Dataset> {
  let delProyecto = vacio();
  try {
    const r = await fetch("/manos/senas.json", { cache: "no-store" });
    if (r.ok) {
      const d = await r.json();
      if (valido(d)) delProyecto = d;
    }
  } catch {}
  const local = leerLocal();
  if (!local) return delProyecto;
  return { version: 1, estaticas: { ...delProyecto.estaticas, ...local.estaticas }, dinamicas: { ...delProyecto.dinamicas, ...local.dinamicas } };
}

export function leerLocal(): Dataset | null {
  try {
    const d = JSON.parse(localStorage.getItem(CLAVE_LOCAL) || "null");
    return valido(d) ? d : null;
  } catch {
    return null;
  }
}

export function guardarLocal(d: Dataset) {
  try {
    localStorage.setItem(CLAVE_LOCAL, JSON.stringify(d));
    return true;
  } catch {
    return false;
  }
}

export function borrarLocal() {
  try {
    localStorage.removeItem(CLAVE_LOCAL);
  } catch {}
}

export function descargar(d: Dataset) {
  const url = URL.createObjectURL(new Blob([JSON.stringify(d)], { type: "application/json" }));
  const a = document.createElement("a");
  a.href = url;
  a.download = "senas.json";
  a.click();
  URL.revokeObjectURL(url);
}

// Solo en desarrollo: guarda en public/manos/senas.json
export async function guardarEnProyecto(d: Dataset) {
  const r = await fetch("/api/senas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(d) });
  return r.ok;
}

export function cuantas(d: Dataset, etiqueta: string) {
  return (d.estaticas[etiqueta]?.length || 0) + (d.dinamicas[etiqueta]?.length || 0);
}

export const tieneAlgo = (d: Dataset | null) => !!d && (Object.values(d.estaticas).some((v) => v.length) || Object.values(d.dinamicas).some((v) => v.length));
