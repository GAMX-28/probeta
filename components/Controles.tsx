"use client";

import { useState } from "react";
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

const decimales = (p: DefParametro) => (p.paso && p.paso < 1 ? Math.min(3, Math.max(1, -Math.floor(Math.log10(p.paso)))) : 0);
const formato = (p: DefParametro, v: number) => {
  const d = decimales(p);
  return Number.isInteger(v) || d === 0 ? String(Math.round(v * 1000) / 1000) : v.toFixed(d);
};

// El número del control: se puede escribir cualquier valor dentro de su tope
function Campo({ p, valor, alCambiar, etiqueta }: { p: DefParametro; valor: number; alCambiar: (v: number) => void; etiqueta: string }) {
  const [texto, setTexto] = useState<string | null>(null);
  const confirmar = () => {
    if (texto === null) return;
    const n = Number(texto.replace(",", ".").trim());
    setTexto(null);
    if (texto.trim() === "" || !Number.isFinite(n)) return;
    alCambiar(Math.min(p.tope[1], Math.max(p.tope[0], n)));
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
          setTexto(null);
          e.currentTarget.blur();
        }
      }}
    />
  );
}

export default function Controles({ parametros, botones, valores, moviendo, idioma, ideal, alIdeal, alCambiar, alBoton }: Props) {
  const tx = textos(idioma);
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
        const min = Math.min(p.min, n);
        const max = Math.max(p.max, n);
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
              step={p.paso || "any"}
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
