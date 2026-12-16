"use client";

import katex from "katex";
import { memo, useEffect, useMemo, useRef, useState } from "react";
import { limpiarSvg } from "@/lib/svgSeguro";
import type { Idioma, OpcionPregunta, PasoClase, Pieza } from "@/lib/tipos";

const T = {
  es: {
    otraVez: "Intentar otra vez",
    verlo: "Verlo en un laboratorio",
    revisar: "Revisar el orden",
    subir: "Subir",
    bajar: "Bajar",
    correcto: "¡Eso es!",
    casi: "No exactamente",
    ordenBien: "¡Todo en su lugar!",
    ordenMal: (n: number) => (n === 1 ? "Hay uno fuera de lugar." : `Hay ${n} fuera de lugar.`),
    ordenVisto: (n: number) => (n === 1 ? "Este es el orden correcto. Tenías uno fuera de lugar." : `Este es el orden correcto. Tenías ${n} fuera de lugar.`),
    verOrden: "Ver el orden correcto",
    arrastra: "Arrastra o usa las flechas para ordenarlos.",
  },
  en: {
    otraVez: "Try again",
    verlo: "See it in a lab",
    revisar: "Check the order",
    subir: "Move up",
    bajar: "Move down",
    correcto: "That's it!",
    casi: "Not quite",
    ordenBien: "Everything in place!",
    ordenMal: (n: number) => (n === 1 ? "One is out of place." : `${n} are out of place.`),
    ordenVisto: (n: number) => (n === 1 ? "This is the right order. You had one out of place." : `This is the right order. You had ${n} out of place.`),
    verOrden: "Show the right order",
    arrastra: "Drag them or use the arrows to put them in order.",
  },
};

// Hoja de la explicación

const PiezaHoja = memo(function PiezaHoja({ p, durMs }: { p: Pieza; durMs: number }) {
  const formula = useMemo(() => (p.tipo === "formula" ? katex.renderToString(p.latex, { throwOnError: false, displayMode: true, output: "htmlAndMathml" }) : ""), [p]);
  const svg = useMemo(() => (p.tipo === "diagrama" ? limpiarSvg(p.svg, durMs, 0) : ""), [p, durMs]);
  switch (p.tipo) {
    case "idea":
      return (
        <p className="hoja-idea">
          <span>{p.texto}</span>
        </p>
      );
    case "formula":
      return (
        <figure className="hoja-formula">
          <div dangerouslySetInnerHTML={{ __html: formula }} />
          {p.texto && <figcaption>{p.texto}</figcaption>}
        </figure>
      );
    case "lista":
      return (
        <ul className="hoja-lista">
          {p.items.map((x, i) => (
            <li key={i} style={{ animationDelay: `${i * 220}ms` }}>
              {x}
            </li>
          ))}
        </ul>
      );
    case "cita":
      return (
        <blockquote className="hoja-cita">
          <p>{p.texto}</p>
          {p.autor && <cite>{p.autor}</cite>}
        </blockquote>
      );
    case "linea_tiempo":
      return (
        <ol className="hoja-tiempo">
          {p.eventos.map((e, i) => (
            <li key={i} style={{ animationDelay: `${i * 260}ms` }}>
              <b>{e.fecha}</b>
              <span>{e.texto}</span>
            </li>
          ))}
        </ol>
      );
    case "diagrama":
      return (
        <figure className="hoja-diagrama">
          <svg viewBox="0 0 400 240" role="img" aria-label={p.texto || ""} dangerouslySetInnerHTML={{ __html: svg }} />
          {p.texto && <figcaption>{p.texto}</figcaption>}
        </figure>
      );
  }
});

// Las piezas aparecen según avanza la voz (0 a 1)
export function Hoja({ paso, avance }: { paso: Extract<PasoClase, { tipo: "explicar" }>; avance: number }) {
  const n = paso.piezas.length;
  const visibles = n ? Math.min(n, 1 + Math.floor(avance * n * 1.05)) : 0;
  return (
    <article className="hoja">
      <h2>{paso.titulo}</h2>
      {paso.piezas.slice(0, visibles).map((p, i) => (
        <div key={i} className="hoja-pieza">
          <PiezaHoja p={p} durMs={2600} />
        </div>
      ))}
    </article>
  );
}

// Pregunta

export function Pregunta({
  paso,
  idioma,
  alResponder,
  alLaboratorio,
  porVoz,
  inicial = null,
}: {
  paso: Extract<PasoClase, { tipo: "pregunta" }>;
  idioma: Idioma;
  alResponder: (o: OpcionPregunta) => void;
  alLaboratorio?: (o: OpcionPregunta) => void;
  porVoz?: { i: number; n: number } | null; // opción que el alumno dijo en voz alta
  inicial?: number | null; // lo que ya había contestado, al regresar al paso
}) {
  const tx = T[idioma];
  const [elegida, setElegida] = useState<number | null>(inicial);
  const responder = useRef(alResponder);
  responder.current = alResponder;
  // Elegir por voz es como tocar la opción
  useEffect(() => {
    if (!porVoz || porVoz.i < 0 || porVoz.i >= paso.opciones.length) return;
    setElegida(porVoz.i);
    responder.current(paso.opciones[porVoz.i]);
  }, [porVoz, paso]);
  const o = elegida === null ? null : paso.opciones[elegida];
  return (
    <article className="hoja pregunta">
      <h2>{paso.titulo}</h2>
      <p className="pregunta-texto">{paso.pregunta}</p>
      <div className="pregunta-opciones" role="radiogroup" aria-label={paso.pregunta}>
        {paso.opciones.map((x, i) => (
          <button
            key={i}
            role="radio"
            aria-checked={elegida === i}
            disabled={o?.correcta}
            className={elegida === i ? (x.correcta ? "bien" : "mal") : ""}
            onClick={() => {
              setElegida(i);
              alResponder(x);
            }}
          >
            {x.texto}
          </button>
        ))}
      </div>
      {o && (
        <div className={`pregunta-respuesta ${o.correcta ? "bien" : "mal"}`} aria-live="polite">
          <b>{o.correcta ? tx.correcto : tx.casi}</b>
          <p>{o.explicacion}</p>
          {!o.correcta && (
            <div className="pregunta-acciones">
              <button className="control-boton" onClick={() => setElegida(null)}>
                {tx.otraVez}
              </button>
              {alLaboratorio && (
                <button className="control-boton" onClick={() => alLaboratorio(o)}>
                  {tx.verlo}
                </button>
              )}
            </div>
          )}
        </div>
      )}
    </article>
  );
}

// Ordenar

function revolver<T>(a: T[]) {
  const r = a.map((x, i) => ({ x, i }));
  // Revuelto pero nunca igual al orden correcto
  for (let k = 0; k < 20; k++) {
    for (let i = r.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [r[i], r[j]] = [r[j], r[i]];
    }
    if (r.some((e, i) => e.i !== i)) break;
  }
  return r;
}

export function Ordenar({
  paso,
  idioma,
  alRevisar,
}: {
  paso: Extract<PasoClase, { tipo: "ordenar" }>;
  idioma: Idioma;
  alRevisar: (fuera: number, orden: string[]) => void;
}) {
  const tx = T[idioma];
  const [lista, setLista] = useState(() => revolver(paso.elementos));
  const [revisado, setRevisado] = useState(false);
  const [arrastrado, setArrastrado] = useState<number | null>(null);
  // Cuántos tenía fuera de lugar cuando pidió ver el orden correcto
  const [revelado, setRevelado] = useState<number | null>(null);

  const mover = (de: number, a: number) => {
    if (a < 0 || a >= lista.length || de === a || revelado !== null) return;
    setRevisado(false);
    setLista((l) => {
      const r = [...l];
      const [e] = r.splice(de, 1);
      r.splice(a, 0, e);
      return r;
    });
  };
  const fuera = lista.filter((e, i) => e.i !== i).length;

  return (
    <article className="hoja ordenar">
      <h2>{paso.titulo}</h2>
      <p className="pregunta-texto">{paso.instruccion}</p>
      <p className="ordenar-ayuda">{tx.arrastra}</p>
      <ol className="ordenar-lista">
        {lista.map((e, i) => (
          <li
            key={e.i}
            draggable={revelado === null}
            onDragStart={() => setArrastrado(i)}
            onDragOver={(ev) => ev.preventDefault()}
            onDrop={() => {
              if (arrastrado !== null) mover(arrastrado, i);
              setArrastrado(null);
            }}
            className={revisado ? (e.i === i ? "bien" : "mal") : arrastrado === i ? "arrastrando" : ""}
          >
            <span className="ordenar-num">{i + 1}</span>
            <span className="ordenar-texto">{e.x}</span>
            <span className="ordenar-flechas">
              <button onClick={() => mover(i, i - 1)} disabled={i === 0} aria-label={`${tx.subir}: ${e.x}`}>
                ↑
              </button>
              <button onClick={() => mover(i, i + 1)} disabled={i === lista.length - 1} aria-label={`${tx.bajar}: ${e.x}`}>
                ↓
              </button>
            </span>
          </li>
        ))}
      </ol>
      <div className="pregunta-acciones">
        <button
          className="principal"
          disabled={revelado !== null}
          onClick={() => {
            setRevisado(true);
            alRevisar(fuera, lista.map((e) => e.x));
          }}
        >
          {tx.revisar}
        </button>
        {revisado && fuera > 0 && revelado === null && (
          <button
            className="control-boton"
            onClick={() => {
              setRevelado(fuera);
              setLista(paso.elementos.map((x, i) => ({ x, i })));
            }}
          >
            {tx.verOrden}
          </button>
        )}
      </div>
      {revisado && (
        <p className={`pregunta-respuesta ${fuera || revelado ? "mal" : "bien"}`} aria-live="polite">
          <b>{revelado !== null ? tx.ordenVisto(revelado) : fuera ? tx.ordenMal(fuera) : tx.ordenBien}</b>
        </p>
      )}
    </article>
  );
}
