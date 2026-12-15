"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CamaraManos } from "@/components/CamaraLSM";
import {
  ALFABETO, LETRAS_CON_MOVIMIENTO, SENAS_BASE, borrarLocal, cargarDataset, cuantas, descargar,
  guardarEnProyecto, guardarLocal, juntar, vacio, type Dataset,
} from "@/lib/manos/dataset";
import { cuadroDe, escalaDe, normalizar, rebasar, redondear, type Punto } from "@/lib/manos/normalizar";
import { Reconocedor, type Lectura } from "@/lib/manos/plantillas";
import s from "./grabador.module.css";

// Grabar señas de LSM: letras y señas con movimiento

const SEG_POSE = 3000; // ráfaga de una pose quieta
const SEG_SENA = 1600; // una seña con movimiento
const CUENTA = 3;

type Grabando = { etiqueta: string; movimiento: boolean; fase: "cuenta" | "grabando"; n: number } | null;

export default function Grabador() {
  const [ds, setDs] = useState<Dataset>(vacio);
  const [cargado, setCargado] = useState(false);
  const [elegida, setElegida] = useState("A");
  const [conMovimiento, setConMovimiento] = useState<Set<string>>(() => new Set([...LETRAS_CON_MOVIMIENTO, ...SENAS_BASE]));
  const [grabando, setGrabando] = useState<Grabando>(null);
  const [probando, setProbando] = useState(false);
  const [lectura, setLectura] = useState<Lectura | null>(null);
  const [aceptadas, setAceptadas] = useState<string[]>([]);
  const [nueva, setNueva] = useState("");
  const [aviso, setAviso] = useState("");

  const buffer = useRef<number[][]>([]);
  const grabandoRef = useRef<Grabando>(null);
  grabandoRef.current = grabando;
  const ultimaLectura = useRef(0);

  useEffect(() => {
    cargarDataset().then((d) => {
      setDs(d);
      setCargado(true);
    });
  }, []);

  useEffect(() => {
    if (cargado && !guardarLocal(ds)) setAviso("El navegador ya no tiene espacio: exporta el archivo.");
  }, [ds, cargado]);

  const reconocedor = useMemo(() => (probando ? new Reconocedor(ds) : null), [probando, ds]);
  const recRef = useRef(reconocedor);
  recRef.current = reconocedor;

  const etiquetas = useMemo(() => {
    const extra = Object.keys({ ...ds.estaticas, ...ds.dinamicas }).filter((e) => !ALFABETO.includes(e) && !SENAS_BASE.includes(e));
    return { letras: ALFABETO, senas: [...SENAS_BASE, ...extra] };
  }, [ds]);

  const alCuadro = useCallback((puntos: Punto[] | null, izquierda: boolean, _aspecto: number, t: number) => {
    const pose = puntos ? normalizar(puntos, izquierda) : null;
    const cuadro = puntos && pose ? cuadroDe(pose, puntos[0], escalaDe(puntos), izquierda) : null;
    const r = recRef.current?.alimentar(cuadro, t);
    if (r?.evento) setAceptadas((a) => [r.evento!.etiqueta, ...a].slice(0, 12));
    if (t - ultimaLectura.current > 120) {
      ultimaLectura.current = t;
      setLectura(r?.lectura ?? null);
    }
    const g = grabandoRef.current;
    if (g?.fase === "grabando" && pose && cuadro) buffer.current.push(g.movimiento ? cuadro : pose);
  }, []);

  const grabar = async (etiqueta: string) => {
    if (grabandoRef.current) return;
    const movimiento = conMovimiento.has(etiqueta);
    for (let n = CUENTA; n > 0; n--) {
      setGrabando({ etiqueta, movimiento, fase: "cuenta", n });
      await new Promise((r) => setTimeout(r, 700));
    }
    buffer.current = [];
    setGrabando({ etiqueta, movimiento, fase: "grabando", n: 0 });
    await new Promise((r) => setTimeout(r, movimiento ? SEG_SENA : SEG_POSE));
    const capturado = buffer.current;
    buffer.current = [];
    setGrabando(null);
    if (capturado.length < (movimiento ? 12 : 10)) {
      setAviso("No vi bien la mano. Ponla dentro del cuadro y con buena luz.");
      return;
    }
    setAviso("");
    setDs((d) => {
      const r: Dataset = { version: 1, estaticas: { ...d.estaticas }, dinamicas: { ...d.dinamicas } };
      if (movimiento) r.dinamicas[etiqueta] = [...(r.dinamicas[etiqueta] || []), rebasar(capturado).map(redondear)];
      else r.estaticas[etiqueta] = [...(r.estaticas[etiqueta] || []), ...espaciar(capturado, 30).map(redondear)];
      return r;
    });
  };

  const borrarEtiqueta = (e: string) => {
    if (!window.confirm(`¿Borrar todas las muestras de "${e}"?`)) return;
    setDs((d) => {
      const r: Dataset = { version: 1, estaticas: { ...d.estaticas }, dinamicas: { ...d.dinamicas } };
      delete r.estaticas[e];
      delete r.dinamicas[e];
      return r;
    });
  };

  const importar = async (archivo: File) => {
    try {
      const d = JSON.parse(await archivo.text());
      setDs((actual) => juntar(actual, d));
      setAviso("Importado.");
    } catch {
      setAviso("Ese archivo no es un senas.json válido.");
    }
  };

  const fila = (e: string) => {
    const n = cuantas(ds, e);
    const meta = conMovimiento.has(e) ? 8 : 3;
    return (
      <button key={e} className={`${s.etiqueta}${elegida === e ? ` ${s.elegida}` : ""}${n >= meta ? ` ${s.lista}` : ""}`} onClick={() => setElegida(e)} aria-pressed={elegida === e}>
        <b>{e.replace(/_/g, " ")}</b>
        <span>{n}</span>
      </button>
    );
  };

  const movimiento = conMovimiento.has(elegida);

  return (
    <main className={s.pagina}>
      <header className={s.cabecera}>
        <Link href="/">Probeta</Link>
        <h1>Grabar señas (LSM)</h1>
      </header>

      <section className={s.cuerpo}>
        <div className={s.columnaCamara}>
          <div className={s.camara}>
            <CamaraManos idioma="es" alCuadro={alCuadro} />
            {grabando && <div className={s.sobre}>{grabando.fase === "cuenta" ? grabando.n : grabando.movimiento ? "Haz la seña" : "Quieto…"}</div>}
          </div>
          <p className={s.ayuda}>
            {probando ? (
              <>
                Veo: <b>{lectura?.etiqueta ?? "nada"}</b>
                {lectura?.etiqueta ? ` (${Math.round(lectura.confianza * 100)}%)` : ""}
                {lectura?.moviendo ? ", moviéndose" : ""}
                <br />
                Aceptadas: {aceptadas.join(" ") || "ninguna"}
              </>
            ) : (
              "Elige una seña y graba. Letras quietas: unas 3 ráfagas. Señas con movimiento: 8 a 10 veces."
            )}
          </p>
        </div>

        <div className={s.panel}>
          <div className={s.acciones}>
            <button className={s.principal} disabled={!!grabando} onClick={() => grabar(elegida)}>
              Grabar {elegida.replace(/_/g, " ")} ({movimiento ? "con movimiento" : "quieta"})
            </button>
            <label className={s.casilla}>
              <input
                type="checkbox"
                checked={movimiento}
                onChange={() =>
                  setConMovimiento((c) => {
                    const r = new Set(c);
                    if (r.has(elegida)) r.delete(elegida);
                    else r.add(elegida);
                    return r;
                  })
                }
              />
              Lleva movimiento
            </label>
            <button onClick={() => borrarEtiqueta(elegida)} disabled={!cuantas(ds, elegida)}>
              Borrar muestras
            </button>
            <button className={probando ? s.principal : ""} onClick={() => setProbando((p) => !p)}>
              {probando ? "Dejar de probar" : "Probar reconocimiento"}
            </button>
          </div>

          <h2>Abecedario</h2>
          <div className={s.etiquetas}>{etiquetas.letras.map(fila)}</div>
          <h2>Señas para el laboratorio</h2>
          <div className={s.etiquetas}>{etiquetas.senas.map(fila)}</div>

          <form
            className={s.nueva}
            onSubmit={(e) => {
              e.preventDefault();
              const n = nueva.trim().toUpperCase().replace(/\s+/g, "_");
              if (!n) return;
              setElegida(n);
              setConMovimiento((c) => new Set(c).add(n));
              setNueva("");
              if (!cuantas(ds, n)) setDs((d) => ({ ...d, dinamicas: { ...d.dinamicas, [n]: [] } }));
            }}
          >
            <input value={nueva} onChange={(e) => setNueva(e.target.value)} placeholder="Otra seña (por ejemplo FUERZA)" aria-label="Agregar seña" />
            <button type="submit">Agregar</button>
          </form>

          <div className={s.archivo}>
            <button onClick={async () => setAviso((await guardarEnProyecto(ds)) ? "Guardado en public/manos/senas.json." : "Eso solo funciona con npm run dev. Usa Exportar.")}>Guardar en el proyecto</button>
            <button onClick={() => descargar(ds)}>Exportar</button>
            <label className={s.botonArchivo}>
              Importar
              <input type="file" accept="application/json" hidden onChange={(e) => e.target.files?.[0] && importar(e.target.files[0])} />
            </label>
            <button
              onClick={() => {
                if (!window.confirm("¿Borrar lo grabado en este navegador?")) return;
                borrarLocal();
                cargarDataset().then(setDs);
              }}
            >
              Limpiar navegador
            </button>
          </div>
          {aviso && <p className={s.aviso}>{aviso}</p>}
        </div>
      </section>
    </main>
  );
}

// n poses repartidas en la ráfaga
function espaciar(v: number[][], n: number) {
  if (v.length <= n) return v;
  return Array.from({ length: n }, (_, i) => v[Math.floor((i * v.length) / n)]);
}
