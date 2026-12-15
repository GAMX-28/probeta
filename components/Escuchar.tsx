"use client";

import { useEffect, useRef, useState } from "react";
import { sonificar, tonoEnVivo, type Reproduccion, type TonoVivo } from "@/lib/sonido";
import type { DefGrafica, Idioma } from "@/lib/tipos";
import estilos from "./Escuchar.module.css";

// Oír una gráfica completa o en vivo

const T = {
  es: {
    escuchar: "Escuchar la gráfica",
    detener: "Detener",
    vivo: "Sonido en vivo",
    sinDatos: "Todavía no hay datos en la gráfica.",
    puntos: "puntos",
    de: "de",
    a: "a",
    maximo: "máximo",
    minimo: "mínimo",
    en: "en",
    ultimo: "último valor",
    sube: "va subiendo",
    baja: "va bajando",
    estable: "se mantiene",
    ayuda: "Más agudo es más alto. Suena de izquierda a derecha.",
  },
  en: {
    escuchar: "Listen to the graph",
    detener: "Stop",
    vivo: "Live sound",
    sinDatos: "The graph has no data yet.",
    puntos: "points",
    de: "from",
    a: "to",
    maximo: "maximum",
    minimo: "minimum",
    en: "at",
    ultimo: "last value",
    sube: "going up",
    baja: "going down",
    estable: "holding steady",
    ayuda: "Higher pitch means higher value. It plays from left to right.",
  },
};

const CADA_MS = 4000;

// Separa "y (m)" en nombre y unidad
function partes(etiqueta: string) {
  const m = etiqueta.match(/^(.*?)\s*\(([^)]*)\)\s*$/);
  return m ? { nombre: m[1].trim() || etiqueta, unidad: m[2].trim() } : { nombre: etiqueta.trim(), unidad: "" };
}

function numero(v: number, idioma: Idioma) {
  const a = Math.abs(v);
  const decimales = a >= 100 ? 0 : a >= 10 ? 1 : a >= 1 ? 2 : 3;
  return v.toLocaleString(idioma === "en" ? "en-US" : "es-MX", { maximumFractionDigits: decimales, minimumFractionDigits: 0 });
}

export function resumirGrafica(def: DefGrafica, puntos: [number, number][], idioma: Idioma) {
  const t = T[idioma];
  const validos = puntos.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
  if (validos.length < 2) return `${def.titulo}: ${t.sinDatos}`;
  const ex = partes(def.x);
  const ey = partes(def.y);
  // 30° pegado, 10.2 m con espacio
  const conUnidad = (u: string) => (!u ? "" : u === "°" ? u : ` ${u}`);
  const uy = conUnidad(ey.unidad);
  const ux = conUnidad(ex.unidad);
  const mayuscula = (x: string) => x.charAt(0).toUpperCase() + x.slice(1);
  let iMax = 0;
  let iMin = 0;
  validos.forEach(([, y], i) => {
    if (y > validos[iMax][1]) iMax = i;
    if (y < validos[iMin][1]) iMin = i;
  });
  const [xMax, yMax] = validos[iMax];
  const [xMin, yMin] = validos[iMin];
  const ultimo = validos[validos.length - 1][1];
  // Tendencia
  const atras = validos[Math.max(0, validos.length - 6)][1];
  const rango = yMax - yMin || 1;
  const cambio = (ultimo - atras) / rango;
  const tendencia = cambio > 0.02 ? t.sube : cambio < -0.02 ? t.baja : t.estable;
  return (
    `${def.titulo}: ${validos.length} ${t.puntos}, ${t.de} ${numero(yMin, idioma)} ${t.a} ${numero(yMax, idioma)}${uy}. ` +
    `${mayuscula(t.maximo)} ${numero(yMax, idioma)}${uy} ${t.en} ${ex.nombre} = ${numero(xMax, idioma)}${ux}, ` +
    `${t.minimo} ${numero(yMin, idioma)}${uy} ${t.en} ${ex.nombre} = ${numero(xMin, idioma)}${ux}. ` +
    `${mayuscula(t.ultimo)} ${numero(ultimo, idioma)}${uy}, ${tendencia}.`
  );
}

export default function Escuchar({ def, puntos, version, idioma }: { def: DefGrafica; puntos: [number, number][]; version: number; idioma: Idioma }) {
  const t = T[idioma];
  const [sonando, setSonando] = useState(false);
  const [enVivo, setEnVivo] = useState(false);
  const [resumen, setResumen] = useState("");
  const reproduccion = useRef<Reproduccion | null>(null);
  const vivo = useRef<TonoVivo | null>(null);
  const ultimoResumen = useRef(0);
  const pendiente = useRef<ReturnType<typeof setTimeout> | null>(null);
  const datos = useRef({ def, puntos, idioma });
  datos.current = { def, puntos, idioma };

  // Resumen para lector de pantalla
  useEffect(() => {
    const escribir = () => {
      pendiente.current = null;
      ultimoResumen.current = Date.now();
      const d = datos.current;
      setResumen(resumirGrafica(d.def, d.puntos, d.idioma));
    };
    const falta = CADA_MS - (Date.now() - ultimoResumen.current);
    if (falta <= 0) escribir();
    else if (!pendiente.current) pendiente.current = setTimeout(escribir, falta);
  }, [version, idioma]);

  // Tono en vivo
  useEffect(() => {
    const tono = vivo.current;
    if (!enVivo || !tono) return;
    const validos = puntos.filter(([x, y]) => Number.isFinite(x) && Number.isFinite(y));
    if (!validos.length) return tono.actualizar(null);
    let min = Infinity;
    let max = -Infinity;
    for (const [, y] of validos) {
      if (y < min) min = y;
      if (y > max) max = y;
    }
    const y = validos[validos.length - 1][1];
    tono.actualizar(max - min > 1e-12 ? (y - min) / (max - min) : 0.5);
  }, [version, enVivo, puntos]);

  useEffect(
    () => () => {
      reproduccion.current?.detener();
      vivo.current?.detener();
      if (pendiente.current) clearTimeout(pendiente.current);
    },
    [],
  );

  const alternarEscuchar = () => {
    if (sonando) {
      reproduccion.current?.detener();
      reproduccion.current = null;
      setSonando(false);
      return;
    }
    if (puntos.length < 2) {
      ultimoResumen.current = Date.now();
      setResumen(`${def.titulo}: ${t.sinDatos}`);
      return;
    }
    setSonando(true);
    reproduccion.current = sonificar(puntos.slice(), {
      alTerminar: () => {
        reproduccion.current = null;
        setSonando(false);
      },
    });
  };

  const alternarVivo = () => {
    if (enVivo) {
      vivo.current?.detener();
      vivo.current = null;
      setEnVivo(false);
    } else {
      vivo.current = tonoEnVivo();
      setEnVivo(true);
    }
  };

  return (
    <div className={estilos.escuchar} role="group" aria-label={`${t.escuchar}: ${def.titulo}`}>
      <button type="button" className={estilos.boton} aria-pressed={sonando} onClick={alternarEscuchar} title={t.ayuda}>
        <svg viewBox="0 0 20 20" aria-hidden className={estilos.icono}>
          {sonando ? (
            <rect x="5" y="5" width="10" height="10" rx="1.5" />
          ) : (
            <path d="M3 8h3l4-3.5v11L6 12H3zM13 7.5q2 2.5 0 5M15.5 5.5q4 4.5 0 9" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round" />
          )}
        </svg>
        {sonando ? t.detener : t.escuchar}
      </button>
      <button type="button" role="switch" aria-checked={enVivo} className={estilos.interruptor} onClick={alternarVivo}>
        <span className={estilos.pista} aria-hidden />
        {t.vivo}
      </button>
      <span className={estilos.oculto} aria-live="polite" aria-atomic="true">
        {resumen}
      </span>
    </div>
  );
}
