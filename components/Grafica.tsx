"use client";

import { useEffect, useRef } from "react";
import type { DefGrafica } from "@/lib/tipos";

// Gráfica en vivo
export default function Grafica({ def, puntos, version, dispersion = false }: { def: DefGrafica; puntos: [number, number][]; version: number; dispersion?: boolean }) {
  const lienzo = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const c = lienzo.current;
    const ctx = c?.getContext("2d");
    if (!c || !ctx) return;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const w = c.clientWidth;
    const h = c.clientHeight;
    if (c.width !== Math.round(w * dpr)) {
      c.width = Math.round(w * dpr);
      c.height = Math.round(h * dpr);
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, w, h);

    const izq = 44;
    const abajo = 24;
    const arriba = 8;
    const der = 10;
    let xmin = Infinity;
    let xmax = -Infinity;
    let ymin = Infinity;
    let ymax = -Infinity;
    for (const [x, y] of puntos) {
      if (x < xmin) xmin = x;
      if (x > xmax) xmax = x;
      if (y < ymin) ymin = y;
      if (y > ymax) ymax = y;
    }
    if (!puntos.length) {
      xmin = 0;
      xmax = 1;
      ymin = 0;
      ymax = 1;
    }
    if (xmax - xmin < 1e-9) xmax = xmin + 1;
    if (ymax - ymin < 1e-9) {
      ymax += 0.5;
      ymin -= 0.5;
    }
    const margen = puntos.length ? (ymax - ymin) * 0.08 : 0;
    ymin -= margen;
    ymax += margen;
    // Marcas redondas: pasos de 1, 2, 2.5 o 5 por potencia de diez
    const paso = pasoRedondo((ymax - ymin) / 5);
    ymin = Math.floor(ymin / paso + 1e-9) * paso;
    ymax = Math.ceil(ymax / paso - 1e-9) * paso;
    const decimales = Math.max(0, -Math.floor(Math.log10(paso) + 1e-9) + (paso / Math.pow(10, Math.floor(Math.log10(paso))) === 2.5 ? 1 : 0));
    if (dispersion) {
      const mx = (xmax - xmin) * 0.06;
      xmin -= mx;
      xmax += mx;
    }
    const X = (x: number) => izq + ((x - xmin) / (xmax - xmin)) * (w - izq - der);
    const Y = (y: number) => h - abajo - ((y - ymin) / (ymax - ymin)) * (h - abajo - arriba);

    ctx.font = "11px var(--ui), system-ui, sans-serif";
    ctx.fillStyle = "#6b7c86";
    ctx.strokeStyle = "rgba(20, 38, 47, 0.08)";
    ctx.lineWidth = 1;
    for (let vy = ymin; vy <= ymax + paso * 1e-6; vy += paso) {
      ctx.beginPath();
      ctx.moveTo(izq, Y(vy));
      ctx.lineTo(w - der, Y(vy));
      ctx.stroke();
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      const texto = Math.abs(vy) < paso * 1e-6 ? "0" : vy.toFixed(decimales);
      ctx.fillText(texto, izq - 6, Y(vy));
    }
    ctx.textAlign = "center";
    ctx.textBaseline = "top";
    ctx.fillText(redondo(xmin), izq, h - abajo + 6);
    ctx.fillText(redondo(xmax), w - der - 8, h - abajo + 6);
    ctx.fillText(def.x, (izq + w) / 2, h - abajo + 6);

    if (dispersion && puntos.length) {
      // Mediciones sueltas, unidas en orden de x
      const orden = [...puntos].sort((a, b) => a[0] - b[0]);
      ctx.strokeStyle = "rgba(36, 99, 235, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.setLineDash([4, 4]);
      ctx.beginPath();
      orden.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#2463eb";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      for (const [x, y] of orden) {
        ctx.beginPath();
        ctx.arc(X(x), Y(y), 5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
    } else if (puntos.length > 1) {
      ctx.strokeStyle = "#2463eb";
      ctx.lineWidth = 2;
      ctx.lineJoin = "round";
      ctx.beginPath();
      puntos.forEach(([x, y], i) => (i ? ctx.lineTo(X(x), Y(y)) : ctx.moveTo(X(x), Y(y))));
      ctx.stroke();
      const [ux, uy] = puntos[puntos.length - 1];
      ctx.fillStyle = "#2463eb";
      ctx.beginPath();
      ctx.arc(X(ux), Y(uy), 3.5, 0, Math.PI * 2);
      ctx.fill();
    }
  }, [def, puntos, version, dispersion]);

  return (
    <figure className="grafica">
      <figcaption>
        {def.titulo} <span>{def.y}</span>
      </figcaption>
      <canvas ref={lienzo} />
    </figure>
  );
}

function pasoRedondo(bruto: number) {
  const p = Math.pow(10, Math.floor(Math.log10(bruto)));
  const f = bruto / p;
  return (f <= 1 ? 1 : f <= 2 ? 2 : f <= 2.5 ? 2.5 : f <= 5 ? 5 : 10) * p;
}

function redondo(v: number) {
  if (Math.abs(v) < 1e-9) return "0";
  const a = Math.abs(v);
  if (a >= 1000) return v.toFixed(0);
  if (a >= 10) return v.toFixed(1);
  if (a >= 1) return v.toFixed(2);
  return v.toFixed(3);
}
