"use client";

import { useMemo, useState } from "react";
import Grafica from "./Grafica";
import type { Definiciones, Idioma, Medicion, Valor } from "@/lib/tipos";

const T = {
  es: {
    titulo: "Tabla de mediciones",
    anotar: "Anotar medición",
    vacia: "Cada vez que lances se anota aquí sola. También puedes anotar a mano lo que marcan los medidores.",
    vaciaContinua: "Mueve los controles y anota lo que marcan los medidores para comparar.",
    iguales: "Iguales en todas",
    borrar: "Borrar",
    borrarTodo: "Borrar la tabla",
    graficar: "Graficar",
    contra: "contra",
    si: "sí",
    no: "no",
  },
  en: {
    titulo: "Measurements",
    anotar: "Record measurement",
    vacia: "Every launch is recorded here automatically. You can also record what the meters show by hand.",
    vaciaContinua: "Move the controls and record what the meters show to compare.",
    iguales: "Same in all",
    borrar: "Delete",
    borrarTodo: "Clear table",
    graficar: "Plot",
    contra: "vs",
    si: "yes",
    no: "no",
  },
};

type Columna = { id: string; nombre: string; unidad: string; tipo: "parametro" | "medidor"; decimales: number };

export function textoValor(v: Valor | null | undefined, decimales = 2, idioma: Idioma = "es") {
  if (v === null || v === undefined) return "–";
  if (typeof v === "boolean") return v ? T[idioma].si : T[idioma].no;
  if (typeof v === "number") return Number.isInteger(v) && decimales <= 2 ? String(v) : v.toFixed(decimales);
  return v;
}

// La tabla en texto, para Probeta
export function tablaEnTexto(defs: Definiciones, filas: Medicion[]) {
  if (!filas.length) return "vacía";
  return filas
    .slice(-12)
    .map((f) => {
      const c = defs.parametros.map((p) => `${p.nombre}=${textoValor(f.valores[p.id], 2)}${p.unidad ? " " + p.unidad : ""}`).join(", ");
      const m = defs.medidores.map((d) => `${d.nombre}=${textoValor(f.medidas[d.id], d.decimales)}${d.unidad ? " " + d.unidad : ""}`).join(", ");
      return `#${f.n}: ${c} → ${m}`;
    })
    .join("; ");
}

export default function Tabla({
  defs,
  filas,
  idioma,
  alAnotar,
  alBorrar,
  alLimpiar,
  hayDatos = true,
}: {
  defs: Definiciones;
  filas: Medicion[];
  idioma: Idioma;
  alAnotar: () => void;
  alBorrar: (n: number) => void;
  alLimpiar: () => void;
  hayDatos?: boolean;
}) {
  const tx = T[idioma];

  // Los controles que no cambiaron van aparte
  const { variables, fijos } = useMemo(() => {
    const variables: Columna[] = [];
    const fijos: string[] = [];
    for (const p of defs.parametros) {
      const distintos = new Set(filas.map((f) => String(f.valores[p.id])));
      const col: Columna = { id: p.id, nombre: p.nombre, unidad: p.unidad, tipo: "parametro", decimales: p.paso && p.paso < 1 ? 2 : 0 };
      if (filas.length > 1 && distintos.size <= 1) fijos.push(`${p.nombre} = ${textoValor(filas[0].valores[p.id], col.decimales, idioma)}${p.unidad ? " " + p.unidad : ""}`);
      else variables.push(col);
    }
    return { variables, fijos };
  }, [defs, filas, idioma]);

  const medidores: Columna[] = defs.medidores.map((m) => ({ id: m.id, nombre: m.nombre, unidad: m.unidad, tipo: "medidor", decimales: m.decimales }));
  const numericas = [...variables.filter((c) => filas.some((f) => typeof f.valores[c.id] === "number")), ...medidores];

  const [ejeX, setEjeX] = useState<string>("");
  const [ejeY, setEjeY] = useState<string>("");
  const x = numericas.find((c) => c.id === ejeX) ?? numericas.find((c) => c.tipo === "parametro") ?? numericas[0];
  const y = numericas.find((c) => c.id === ejeY) ?? medidores.find((c) => c.id !== x?.id) ?? numericas[1];

  const valorDe = (f: Medicion, c: Columna) => (c.tipo === "parametro" ? f.valores[c.id] : f.medidas[c.id]);
  const puntos: [number, number][] =
    x && y
      ? filas
          .map((f) => [valorDe(f, x), valorDe(f, y)] as const)
          .filter(([a, b]) => typeof a === "number" && typeof b === "number")
          .map(([a, b]) => [a as number, b as number])
      : [];

  const etiqueta = (c: Columna) => `${c.nombre}${c.unidad ? ` (${c.unidad})` : ""}`;

  return (
    <section className="tabla" aria-label={tx.titulo}>
      <div className="tabla-cabeza">
        <h2>{tx.titulo}</h2>
        <button className="control-boton" onClick={alAnotar} disabled={!hayDatos}>
          {tx.anotar}
        </button>
        {filas.length > 0 && (
          <button className="texto-boton" onClick={alLimpiar}>
            {tx.borrarTodo}
          </button>
        )}
      </div>
      {filas.length === 0 ? (
        <p className="tabla-vacia">{defs.inicio.esperar ? tx.vacia : tx.vaciaContinua}</p>
      ) : (
        <div className="tabla-cuerpo">
          <div className="tabla-scroll">
            <table>
              <thead>
                <tr>
                  <th scope="col">#</th>
                  {variables.map((c) => (
                    <th key={c.id} scope="col">
                      {etiqueta(c)}
                    </th>
                  ))}
                  {medidores.map((c) => (
                    <th key={c.id} scope="col" className="tabla-medida">
                      {etiqueta(c)}
                    </th>
                  ))}
                  <th aria-label={tx.borrar} />
                </tr>
              </thead>
              <tbody>
                {filas.map((f) => (
                  <tr key={f.n}>
                    <th scope="row">{f.n}</th>
                    {variables.map((c) => (
                      <td key={c.id}>{textoValor(f.valores[c.id], c.decimales, idioma)}</td>
                    ))}
                    {medidores.map((c) => (
                      <td key={c.id} className="tabla-medida">
                        {textoValor(f.medidas[c.id], c.decimales, idioma)}
                      </td>
                    ))}
                    <td>
                      <button className="tabla-quitar" onClick={() => alBorrar(f.n)} aria-label={`${tx.borrar} ${f.n}`} title={tx.borrar}>
                        ×
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {fijos.length > 0 && (
              <p className="tabla-fijos">
                {tx.iguales}: {fijos.join(", ")}
              </p>
            )}
          </div>
          {puntos.length >= 2 && x && y && (
            <div className="tabla-grafica">
              <div className="tabla-ejes">
                <span>{tx.graficar}</span>
                <select value={y.id} onChange={(e) => setEjeY(e.target.value)} aria-label="Y">
                  {numericas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
                <span>{tx.contra}</span>
                <select value={x.id} onChange={(e) => setEjeX(e.target.value)} aria-label="X">
                  {numericas.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.nombre}
                    </option>
                  ))}
                </select>
              </div>
              <Grafica def={{ id: "tabla", titulo: "", x: etiqueta(x), y: etiqueta(y) }} puntos={puntos} version={filas.length} dispersion />
            </div>
          )}
        </div>
      )}
    </section>
  );
}
