"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";
import type { Definiciones, ErrorSim, EstadoSim, Prueba, ResultadoPrueba, Valor } from "@/lib/tipos";

// La simulación corre en un iframe aislado y solo habla por postMessage

export type PuntosNuevos = Record<string, { limpia: boolean; puntos: [number, number][] }>;

export type ControlSim = {
  fijar(id: string, valor: Valor): void;
  reproducir(): void;
  pausar(): void;
  reiniciar(): void;
  velocidad(v: number): void;
  boton(id: string): void;
  capturar(): Promise<string | null>;
  // Corre las pruebas sin dibujar (null si no contesta)
  probar(pruebas: Prueba[]): Promise<ResultadoPrueba[] | null>;
};

type Props = {
  codigo: string;
  titulo?: string;
  alListo: (d: Definiciones) => void;
  alEstado: (e: EstadoSim, graficas: PuntosNuevos) => void;
  alError: (e: ErrorSim) => void;
};

let motor: Promise<string> | null = null;
const cargarMotor = () => (motor ??= fetch("/lab/motor.js").then((r) => r.text()));

const POLITICA = "default-src 'none'; script-src 'unsafe-inline' 'unsafe-eval'; style-src 'unsafe-inline'; img-src data:";

function documento(codigo: string, js: string) {
  // Escapa "</" para que no cierre el <script>
  const seguro = JSON.stringify(codigo).replace(/<\//g, "<\\/");
  return `<!doctype html><html><head><meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="${POLITICA}"><style>html,body{margin:0;height:100%;overflow:hidden;background:#fff}canvas{display:block}</style></head><body><canvas id="lienzo"></canvas><script>window.__CODIGO__=${seguro};</script><script>${js.replace(/<\//g, "<\\/")}</script></body></html>`;
}

const Sandbox = forwardRef<ControlSim, Props>(function Sandbox({ codigo, titulo, alListo, alEstado, alError }, ref) {
  const marco = useRef<HTMLIFrameElement>(null);
  const avisos = useRef({ alListo, alEstado, alError });
  avisos.current = { alListo, alEstado, alError };
  const capturas = useRef(new Map<number, (img: string | null) => void>());
  const pruebas = useRef(new Map<number, (r: ResultadoPrueba[] | null) => void>());
  const idCaptura = useRef(1);
  const cargas = useRef(0);

  const mandar = (m: Record<string, unknown>) => marco.current?.contentWindow?.postMessage({ ...m, destino: "probeta-sim" }, "*");

  useImperativeHandle(ref, () => ({
    fijar: (id, valor) => mandar({ tipo: "parametro", id, valor }),
    reproducir: () => mandar({ tipo: "reproducir" }),
    pausar: () => mandar({ tipo: "pausar" }),
    reiniciar: () => mandar({ tipo: "reiniciar" }),
    velocidad: (v) => mandar({ tipo: "velocidad", valor: v }),
    boton: (id) => mandar({ tipo: "boton", id }),
    capturar: () =>
      new Promise((resolver) => {
        const id = idCaptura.current++;
        capturas.current.set(id, resolver);
        mandar({ tipo: "captura", id });
        setTimeout(() => {
          if (capturas.current.delete(id)) resolver(null);
        }, 2000);
      }),
    probar: (lista) =>
      new Promise((resolver) => {
        const id = idCaptura.current++;
        pruebas.current.set(id, resolver);
        mandar({ tipo: "pruebas", id, pruebas: lista });
        setTimeout(() => {
          if (pruebas.current.delete(id)) resolver(null);
        }, 3000 + lista.length * 4500);
      }),
  }));

  useEffect(() => {
    let vivo = true;
    cargarMotor().then((js) => {
      if (vivo && marco.current) {
        cargas.current = 0;
        marco.current.srcdoc = documento(codigo, js);
      }
    });
    const alMensaje = (e: MessageEvent) => {
      if (e.source !== marco.current?.contentWindow) return;
      const m = e.data;
      if (!m || m.origen !== "probeta-sim") return;
      const { alListo, alEstado, alError } = avisos.current;
      if (m.tipo === "listo") alListo(m.definiciones);
      else if (m.tipo === "estado")
        alEstado(
          { t: m.t, corriendo: m.corriendo, esperando: !!m.esperando, terminado: !!m.terminado, corrida: m.corrida | 0, parametros: m.parametros, medidas: m.medidas },
          m.graficas || {},
        );
      else if (m.tipo === "error") alError({ donde: m.donde, mensaje: m.mensaje, linea: m.linea, pila: m.pila });
      else if (m.tipo === "pruebas") {
        const r = pruebas.current.get(m.id);
        pruebas.current.delete(m.id);
        r?.(Array.isArray(m.resultados) ? m.resultados : null);
      } else if (m.tipo === "captura") {
        const r = capturas.current.get(m.id);
        capturas.current.delete(m.id);
        r?.(m.imagen);
      }
    };
    window.addEventListener("message", alMensaje);
    return () => {
      vivo = false;
      window.removeEventListener("message", alMensaje);
    };
  }, [codigo]);

  // Si el código intenta llevar el marco a otra página, se vacía
  const alCargar = () => {
    if (!marco.current?.srcdoc) return;
    if (++cargas.current > 1) {
      marco.current.srcdoc = "";
      avisos.current.alError({ donde: "codigo", mensaje: "La simulación intentó cargar otra página dentro del laboratorio.", linea: null, pila: "" });
    }
  };

  return <iframe ref={marco} className="sim-marco" sandbox="allow-scripts" title={titulo || "Lab"} onLoad={alCargar} />;
});

export default Sandbox;

// Sandbox oculto, solo para pruebas
export const SandboxOculto = forwardRef<ControlSim, Omit<Props, "alEstado" | "alError"> & { alError?: Props["alError"] }>(function SandboxOculto(props, ref) {
  return (
    <div className="sim-oculto" aria-hidden>
      <Sandbox ref={ref} codigo={props.codigo} alListo={props.alListo} alEstado={() => {}} alError={props.alError ?? (() => {})} />
    </div>
  );
});

// Revisa si el lienzo quedó en blanco
export async function hayDibujo(dataUrl: string | null): Promise<boolean> {
  if (!dataUrl) return false;
  const img = new Image();
  img.src = dataUrl;
  await img.decode().catch(() => {});
  const c = document.createElement("canvas");
  c.width = 80;
  c.height = 50;
  const ctx = c.getContext("2d");
  if (!ctx) return true;
  ctx.drawImage(img, 0, 0, 80, 50);
  const { data } = ctx.getImageData(0, 0, 80, 50);
  let suma = 0;
  let suma2 = 0;
  const n = data.length / 4;
  for (let i = 0; i < data.length; i += 4) {
    const b = (data[i] + data[i + 1] + data[i + 2]) / 3;
    suma += b;
    suma2 += b * b;
  }
  const media = suma / n;
  return Math.sqrt(suma2 / n - media * media) > 4;
}
