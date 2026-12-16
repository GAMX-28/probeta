"use client";

import { useRef, useState } from "react";
import { textos } from "@/lib/textos";
import type { DefBoton, DefParametro, Idioma, Valor } from "@/lib/tipos";
import Interruptor from "./Interruptor";

type Props = {
  parametros: DefParametro[];
  botones: DefBoton[];
  valores: Record<string, Valor>;
  moviendo: Set<string>; // los que mueve Probeta
  idioma: Idioma;
  ideal: boolean;
  alIdeal: (v: boolean) => void;
  alCambiar: (id: string, v: Valor) => void;
  alBoton: (id: string) => void;
};

// Decimales según el paso del control (0.25 → 2, 0.1 → 1)
const decimales = (p: DefParametro) => {
  if (!p.paso || Number.isInteger(p.paso)) return 0;
  const s = String(p.paso);
  return Math.min(4, s.includes("e-") ? Number(s.split("e-")[1]) : (s.split(".")[1] ?? "").length);
};
const formato = (p: DefParametro, v: number) => {
  const d = decimales(p);
  if (Number.isInteger(v)) return String(v);
  // Sin ceros de sobra y sin perder lo que el alumno escribió
  const fijo = Number(v.toFixed(Math.max(d, 1)));
  return String(Math.abs(fijo - v) < 1e-9 ? fijo : Math.round(v * 1e4) / 1e4);
};

// El número del control: se puede escribir cualquier valor dentro de su tope
function Campo({ p, valor, alCambiar, etiqueta }: { p: DefParametro; valor: number; alCambiar: (v: number) => void; etiqueta: string }) {
  const [texto, setTexto] = useState<string | null>(null);
  const cancelado = useRef(false);
  const confirmar = () => {
    if (texto === null) return;
    if (cancelado.current) {
      cancelado.current = false;
      setTexto(null);
      return;
    }
    // "1,000" es mil; "2,5" es dos y medio
    const limpio = texto.trim();
    const n = Number(/^-?\d{1,3}(,\d{3})+(\.\d+)?$/.test(limpio) ? limpio.replace(/,/g, "") : limpio.replace(",", "."));
    setTexto(null);
    // Solo enfocar y salir no cambia nada
    if (texto.trim() === "" || !Number.isFinite(n) || texto === formato(p, valor)) return;
    const final = Math.min(p.tope[1], Math.max(p.tope[0], n));
    if (Math.abs(final - valor) < 1e-12) return;
    alCambiar(final);
  };
  return (
    <input
      className="control-campo"
      type="text"
      inputMode="decimal"
      aria-label={etiqueta}
      value={texto ?? formato(p, valor)}
      size={Math.max(3, (texto ?? formato(p, valor)).length)}
      onFocus={(e) => {
        setTexto(formato(p, valor));
        e.currentTarget.select();
      }}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={confirmar}
      onKeyDown={(e) => {
        if (e.key === "Enter") e.currentTarget.blur();
        if (e.key === "Escape") {
          cancelado.current = true;
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export default function Controles({ parametros, botones, valores, moviendo, idioma, ideal, alIdeal, alCambiar, alBoton }: Props) {
  const tx = textos(idioma);
  // Si escriben un valor fuera de la barra, la barra crece y se queda así mientras arrastran
  const rangos = useRef<Record<string, [number, number]>>({});
  const deQuien = useRef(parametros);
  if (deQuien.current !== parametros) {
    deQuien.current = parametros;
    rangos.current = {};
  }
  const hayIdeal = parametros.some((p) => p.ideal !== undefined);
  return (
    <div className="controles">
      {hayIdeal && (
        <div className="control control-ideal">
          <span className="control-nombre">
            <span>
              {tx.idealNombre}
              <small>{ideal ? tx.idealSi : tx.idealNo}</small>
            </span>
            <Interruptor encendido={ideal} alCambiar={alIdeal} etiqueta={tx.idealNombre} />
          </span>
        </div>
      )}
      {parametros.map((p) => {
        const v = valores[p.id] ?? p.valor;
        const activo = moviendo.has(p.id);
        const fijo = ideal && p.ideal !== undefined;
        const clase = `control${activo ? " moviendo" : ""}${fijo ? " fijo" : ""}`;
        if (p.opciones) {
          return (
            <div key={p.id} className={clase}>
              <span className="control-nombre">
                <span>{p.nombre}</span>
                {fijo && <small className="control-fijo">{tx.idealFijo}</small>}
              </span>
              <div className="segmentos" role="radiogroup" aria-label={p.nombre}>
                {p.opciones.map((o) => (
                  <button key={o} role="radio" aria-checked={v === o} disabled={fijo} className={v === o ? "elegido" : ""} onClick={() => alCambiar(p.id, o)}>
                    {o}
                  </button>
                ))}
              </div>
            </div>
          );
        }
        if (p.interruptor) {
          return (
            <div key={p.id} className={`${clase} control-si-no`}>
              <span className="control-nombre">
                <span>
                  {p.nombre}
                  {fijo && <small className="control-fijo">{tx.idealFijo}</small>}
                </span>
                <Interruptor encendido={!!v} deshabilitado={fijo} etiqueta={p.nombre} alCambiar={(x) => alCambiar(p.id, x)} />
              </span>
            </div>
          );
        }
        const n = Number(v);
        const previo = rangos.current[p.id] ?? [p.min, p.max];
        const min = Math.min(previo[0], n);
        const max = Math.max(previo[1], n);
        rangos.current[p.id] = [min, max];
        // Fuera del rango normal, la barra no se pega a pasos raros
        const fuera = min !== p.min || max !== p.max;
        const porcentaje = ((n - min) / (max - min || 1)) * 100;
        return (
          <div key={p.id} className={clase}>
            <span className="control-nombre">
              <span>
                {p.nombre}
                {fijo && <small className="control-fijo">{tx.idealFijo}</small>}
              </span>
              <span className="control-valor">
                {fijo ? (
                  <b>{formato(p, n)}</b>
                ) : (
                  <Campo p={p} valor={n} etiqueta={tx.escribirValor(p.nombre)} alCambiar={(x) => alCambiar(p.id, x)} />
                )}
                {p.unidad && <small>{p.unidad}</small>}
              </span>
            </span>
            <input
              type="range"
              aria-label={p.nombre}
              min={min}
              max={max}
              step={fuera ? "any" : p.paso || "any"}
              value={n}
              disabled={fijo}
              style={{ "--lleno": `${porcentaje}%` } as React.CSSProperties}
              onChange={(e) => alCambiar(p.id, Number(e.target.value))}
            />
          </div>
        );
      })}
      {botones.map((b) => (
        <button key={b.id} className="control-boton" onClick={() => alBoton(b.id)}>
          {b.nombre}
        </button>
      ))}
    </div>
  );
}
