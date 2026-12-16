"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Controles from "./Controles";
import Interruptor from "./Interruptor";
import Grafica from "./Grafica";
import { IconoEnviar, IconoMicrofono, IconoPausa, IconoRepetir, IconoSeguir } from "./Iconos";
import CamaraLSM, { type ComandoLSM } from "./CamaraLSM";
import Escuchar from "./Escuchar";
import Mascota, { type AnimoMascota } from "./Mascota";
import Sandbox, { hayDibujo, SandboxOculto, type ControlSim, type PuntosNuevos } from "./Sandbox";
import Tabla, { tablaEnTexto } from "./Tabla";
import { textos } from "@/lib/textos";
import { Hoja, Ordenar, Pregunta } from "./Paso";
import { evaluar, type Clase, type PasoClase, type Comprobacion, type Definiciones, type DefParametro, type ErrorSim, type EstadoSim, type Experimento, type Idioma, type Medicion, type Simulacion, type Valor } from "@/lib/tipos";
import { escuchar, frasesDe, hablar, puedeEscuchar, vocesPara, vozPara, type Habla, type Oido } from "@/lib/voz";
import { elegirOpcion } from "@/lib/respuesta";
import { hablarNatural, naturalFallo, naturalLista, precalentar, prepararNatural, VOCES_NATURALES, vozNaturalPorDefecto } from "@/lib/vozNatural";

type Fase = "inicio" | "planeando" | "armando" | "lab" | "clase";
type PasoArmado = "escribir" | "probar" | "comprobar" | "corregir" | "listo";
type Renglon = { paso: PasoArmado; estado: "activo" | "hecho" | "fallo"; otraVez?: boolean };
type Mensaje = { de: "alumno" | "compa" | "sistema"; texto: string };
type Accion =
  | { tipo: "parametro"; id: string; valor: Valor }
  | { tipo: "reproducir" | "pausar" | "reiniciar" }
  | { tipo: "prediccion"; pregunta: string; opciones: string[] }
  | { tipo: "observar"; ms: number }
  | { tipo: "armar"; tema: string };
type Demo = { id: string; titulo: string; resumen: string };

const esperar = (ms: number) => new Promise((r) => setTimeout(r, ms));
const INTENTOS = 2;

function formatoValor(p: DefParametro | undefined, v: Valor | undefined) {
  if (v === undefined) return "?";
  if (typeof v === "boolean") return v ? "sí" : "no";
  if (typeof v === "number") return `${Math.round(v * 1000) / 1000}${p?.unidad ? " " + p.unidad : ""}`;
  return String(v);
}

// Achica la foto a 1600 px en JPEG
async function achicarFoto(f: File): Promise<string> {
  const url = URL.createObjectURL(f);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = rej;
      i.src = url;
    });
    const k = Math.min(1, 1600 / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * k);
    c.height = Math.round(img.height * k);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const numero = (v: number) => {
  const a = Math.abs(v);
  return a !== 0 && (a < 0.001 || a >= 1e6) ? v.toExponential(3) : String(Number(v.toPrecision(5)));
};

// Los errores del motor vienen en español; en inglés se traducen para mostrarlos
const ERRORES_EN: [RegExp, string][] = [
  [/^No existe el parámetro "(.*)"$/, 'There is no control "$1"'],
  [/^No existe el control "(.*)"$/, 'There is no control "$1"'],
  [/^No existe el medidor "(.*)"$/, 'There is no meter "$1"'],
  [/^El control "(.*)" no tiene la opción "(.*)" \(tiene: (.*)\)$/, 'Control "$1" has no option "$2" (it has: $3)'],
  [/^No hay simulación que probar$/, "There is no simulation to test"],
  [/^Error en paso: /, "Error while stepping: "],
  [/^La prueba tardó demasiado: en 4 s de reloj solo simuló (.*) de (.*) s$/, "The test took too long: in 4 s it only simulated $1 of $2 s"],
  [/^El medidor "(.*)" no marcó nada$/, 'Meter "$1" never showed a value'],
];
const errorDelMotor = (m: string, idioma: Idioma) => (idioma === "en" ? ERRORES_EN.reduce((s, [r, x]) => s.replace(r, x), m) : m);

// Pruebas de ciencia con su resultado
function ListaPruebas({ lista, idioma }: { lista: Comprobacion[]; idioma: Idioma }) {
  const tx = textos(idioma);
  return (
    <ul className="pruebas">
      {lista.map((c, i) => (
        <li key={i} className={c.ok ? "ok" : "mal"}>
          <b>{c.prueba.descripcion}</b>
          <span className="pruebas-numeros">
            {c.resultado.error
              ? errorDelMotor(c.resultado.error, idioma)
              : `${tx.obtuvo} ${c.resultado.obtenido === null ? "–" : numero(c.resultado.obtenido)}, ${tx.esperaba} ${numero(c.prueba.esperado)} ± ${numero(c.prueba.margen)}`}
          </span>
          {c.prueba.calculo && <span className="pruebas-calculo">{c.prueba.calculo}</span>}
        </li>
      ))}
    </ul>
  );
}

// Medidores en filas parejas: 4 van en 2 y 2, nunca 3 y 1
const columnasDe = (n: number) => (n <= 3 ? n : n === 4 ? 2 : 3);

// La voz guardada solo vale si es del idioma actual
function vozValida(idioma: Idioma, v: string | undefined, sistema: SpeechSynthesisVoice[]) {
  if (!v) return null;
  if (v.startsWith("natural:")) return VOCES_NATURALES[idioma].some((x) => `natural:${x.id}` === v) ? v : null;
  return sistema.some((x) => x.name === v) ? v : null;
}

export default function Laboratorio() {
  const [idioma, setIdioma] = useState<Idioma>("en");
  const tx = textos(idioma);
  const [fase, setFase] = useState<Fase>("inicio");
  const [tema, setTema] = useState("");
  const [demos, setDemos] = useState<Record<Idioma, Demo[]>>({ es: [], en: [] });
  const [error, setError] = useState("");

  // Armado
  const [bitacora, setBitacora] = useState<Renglon[]>([]);
  const paso = bitacora.at(-1)?.paso ?? "escribir";
  const [codigoVivo, setCodigoVivo] = useState("");
  const [segundosEspera, setSegundosEspera] = useState(0); // segundos pensando
  const [detalle, setDetalle] = useState("");
  const [falloFinal, setFalloFinal] = useState(false);
  const [lineaMala, setLineaMala] = useState<number | null>(null);
  const [lineasNuevas, setLineasNuevas] = useState<Set<number>>(() => new Set());

  // Laboratorio
  const [sim, setSim] = useState<Simulacion | null>(null);
  const [intento, setIntento] = useState(0);
  const [defs, setDefs] = useState<Definiciones | null>(null);
  const [valores, setValores] = useState<Record<string, Valor>>({});
  const [medidas, setMedidas] = useState<Record<string, number | null>>({});
  const [corriendo, setCorriendo] = useState(true);
  const [velocidad, setVelocidad] = useState(1);
  const [versionGraficas, setVersionGraficas] = useState(0);
  const [moviendo, setMoviendo] = useState<Set<string>>(() => new Set());
  const [esperandoLanzar, setEsperandoLanzar] = useState(false);
  const [terminada, setTerminada] = useState(false);
  const [filas, setFilas] = useState<Medicion[]>([]);
  const [comprobacion, setComprobacion] = useState<Comprobacion[] | null>(null);
  const [simPrueba, setSimPrueba] = useState<Simulacion | null>(null);
  const [simPendiente, setSimPendiente] = useState<Simulacion | null>(null);
  // Clase completa
  const [clase, setClase] = useState<Clase | null>(null);
  const [pasoClase, setPasoClase] = useState(0);
  const [avanceHoja, setAvanceHoja] = useState(0);
  const [planVivo, setPlanVivo] = useState<Clase | null>(null);
  const [foto, setFoto] = useState<string | null>(null);
  const [vistos, setVistos] = useState<Set<number>>(() => new Set()); // pasos ya visitados
  const vistosRef = useRef(vistos);
  vistosRef.current = vistos;
  const [planCompleto, setPlanCompleto] = useState(true); // falso mientras siguen llegando pasos
  const claseRef = useRef<Clase | null>(null);
  claseRef.current = clase;
  const pasoRef = useRef(0);
  pasoRef.current = pasoClase;
  type Adelanto = { codigo: string; sim: Simulacion | null; error: string | null; segundos: number; alCodigo: ((c: string) => void) | null; alLatido: ((s: number) => void) | null; promesa: Promise<Simulacion> };
  const adelantos = useRef(new Map<string, Adelanto>()); // labs que se escriben por adelantado
  const [senas, setSenas] = useState(false);
  // Voz
  const [mudo, setMudo] = useState(false);
  // Voz elegida por idioma: "natural:<id>" o el nombre de una voz del sistema
  const [vocesElegidas, setVocesElegidas] = useState<Partial<Record<Idioma, string>>>({});
  const [listaVoces, setListaVoces] = useState<SpeechSynthesisVoice[]>([]);
  const [progresoNatural, setProgresoNatural] = useState<number | null>(null); // descarga de la voz natural
  const nombreVoz = vozValida(idioma, vocesElegidas[idioma], listaVoces);
  const eleccionVoz = nombreVoz ?? `natural:${vozNaturalPorDefecto(idioma)}`;
  const naturalId = eleccionVoz.startsWith("natural:") ? eleccionVoz.slice(8) : null;
  const naturalRef = useRef<string | null>(null);
  naturalRef.current = naturalId;
  const mudoRef = useRef(false);
  mudoRef.current = mudo;
  const [subtitulo, setSubtitulo] = useState("");
  const [descripcion, setDescripcion] = useState("");
  const [describiendo, setDescribiendo] = useState(false);
  const [verCodigo, setVerCodigo] = useState(false);

  // Compañero
  const [mensajes, setMensajes] = useState<Mensaje[]>([]);
  const [prediccion, setPrediccion] = useState<{ pregunta: string; opciones: string[] } | null>(null);
  const prediccionRef = useRef(prediccion);
  prediccionRef.current = prediccion;
  // Manos libres: escucha las respuestas y avanza sola, para un salón con proyector
  const [manosLibres, setManosLibres] = useState(false);
  const manosLibresRef = useRef(false);
  manosLibresRef.current = manosLibres;
  // Lo que está narrando, para retomarlo después de una pregunta
  const narracion = useRef<{ paso: number; texto: string; letra: number; terminada: boolean; porPregunta: boolean; alAvanzar?: (f: number) => void } | null>(null);
  const programado = useRef<ReturnType<typeof setTimeout> | null>(null);
  const destinoVoz = useRef<((dicho: string) => void) | null>(null);
  const resueltos = useRef(new Set<number>()); // preguntas de la clase ya contestadas bien
  const intentosVoz = useRef(0);
  const [respuestaVoz, setRespuestaVoz] = useState<{ i: number; n: number } | null>(null);
  const alTerminarCompa = useRef<(retomar: typeof narracion.current, automatico: boolean, fallo?: boolean) => void>(() => {});
  const alOir = useRef<(dicho: string) => void>(() => {});
  const silencioVoz = useRef<(() => void) | null>(null); // qué hacer si abrió el micrófono y nadie habló
  const observacionPendiente = useRef(0); // ms de una corrida que Probeta iba a explicar
  const enCurso = useRef<string | null>(null); // lo que Probeta está haciendo ahorita
  const reanudar = useRef<string | null>(null); // un experimento que cortó una pregunta
  const respuestasClase = useRef(new Map<number, number>()); // opción elegida en cada pregunta de la clase
  const [experimentoActivo, setExperimentoActivo] = useState<string | null>(null);
  const refCompa = useRef<HTMLElement>(null);
  const refInstrumento = useRef<HTMLDivElement>(null);
  const [animo, setAnimo] = useState<AnimoMascota>("quieta");
  const [escrito, setEscrito] = useState("");
  const [parcial, setParcial] = useState("");

  const control = useRef<ControlSim>(null);
  const graficas = useRef(new Map<string, [number, number][]>());
  const estado = useRef<EstadoSim | null>(null);
  const defsRef = useRef<Definiciones | null>(null);
  const simRef = useRef<Simulacion | null>(null);
  const idiomaRef = useRef<Idioma>("en");
  const errores = useRef<ErrorSim[]>([]);
  const alListoPrueba = useRef<(() => void) | null>(null);
  const historial = useRef<Mensaje[]>([]);
  const turnoCompa = useRef(0);
  const cadena = useRef(0);
  const voz = useRef<SpeechSynthesisVoice | undefined>(undefined);
  const habla = useRef<Habla | null>(null);
  const oido = useRef<Oido | null>(null);
  const valoresRef = useRef<Record<string, Valor>>({});
  valoresRef.current = valores;
  const [modoIdeal, setModoIdeal] = useState(true);
  const modoIdealRef = useRef(true);
  modoIdealRef.current = modoIdeal;
  const ajustesReales = useRef<Record<string, Valor>>({}); // lo que el alumno tenía antes de volver a ideal
  const moviendoRef = useRef(moviendo);
  moviendoRef.current = moviendo;
  const faseRef = useRef<Fase>("inicio");
  faseRef.current = fase;
  const filasRef = useRef<Medicion[]>([]);
  filasRef.current = filas;
  const ultimaCorrida = useRef(-1);
  const controlOculto = useRef<ControlSim>(null);
  const tocados = useRef(new Set<string>()); // los controles que el alumno ya movió
  const armarExtra = useRef<(tema: string) => void>(() => {});

  useEffect(() => {
    try {
      const g = JSON.parse(localStorage.getItem("probeta-voz") || "{}");
      if (typeof g.mudo === "boolean") setMudo(g.mudo);
      const voces: Partial<Record<Idioma, string>> = {};
      for (const i of ["es", "en"] as const) if (typeof g.voces?.[i] === "string") voces[i] = g.voces[i];
      // Formato viejo: una sola voz para los dos idiomas
      if (typeof g.nombre === "string" && g.nombre.startsWith("natural:")) {
        const i = g.nombre.startsWith("natural:es") ? "es" : g.nombre.startsWith("natural:en") ? "en" : null;
        if (i && !voces[i]) voces[i] = g.nombre;
      }
      setVocesElegidas(voces);
    } catch {}
  }, []);

  useEffect(() => {
    try {
      localStorage.setItem("probeta-voz", JSON.stringify({ mudo, voces: vocesElegidas }));
    } catch {}
  }, [mudo, vocesElegidas]);

  useEffect(() => {
    try {
      setManosLibres(localStorage.getItem("probeta-manos-libres") === "1");
    } catch {}
  }, []);

  // Voces del idioma
  useEffect(() => {
    let vivo = true;
    vocesPara(idioma).then((vs) => {
      if (!vivo) return;
      setListaVoces(vs);
      voz.current = (nombreVoz && vs.find((v) => v.name === nombreVoz)) || vs[0];
    });
    return () => {
      vivo = false;
    };
  }, [idioma, nombreVoz]);

  // Descarga la voz natural al elegirla
  useEffect(() => {
    if (!naturalId || mudo) return;
    if (naturalLista(naturalId)) {
      setProgresoNatural(1);
      return;
    }
    setProgresoNatural(0);
    const t = setTimeout(() => {
      prepararNatural(naturalId, (f) => {
        if (naturalRef.current === naturalId) setProgresoNatural(f);
      }).catch(() => {
        if (naturalRef.current === naturalId) setProgresoNatural(null);
      });
    }, 500);
    return () => clearTimeout(t);
  }, [naturalId, mudo]);

  useEffect(() => {
    fetch("/demos/indice.json")
      .then((r) => r.json())
      .then(setDemos)
      .catch(() => {});
    try {
      const guardado = localStorage.getItem("probeta-idioma");
      if (guardado === "es" || guardado === "en") setIdioma(guardado);
    } catch {}
  }, []);

  // Mensajes del sandbox
  const alListo = useCallback((d: Definiciones) => {
    defsRef.current = d;
    setDefs(d);
    const v: Record<string, Valor> = {};
    for (const p of d.parametros) v[p.id] = p.valor;
    setValores(v);
    const ideales = d.parametros.filter((p) => p.ideal !== undefined);
    setModoIdeal(ideales.length > 0 && ideales.every((p) => p.valor === p.ideal));
    ajustesReales.current = {};
    graficas.current = new Map(d.graficas.map((g) => [g.id, []]));
    alListoPrueba.current?.();
  }, []);

  const anotarFila = useCallback((e: EstadoSim) => {
    setFilas((fs) => [...fs, { n: (fs.at(-1)?.n ?? 0) + 1, valores: { ...e.parametros }, medidas: { ...e.medidas } }]);
  }, []);

  const alEstado = useCallback((e: EstadoSim, nuevos: PuntosNuevos) => {
    const antes = estado.current;
    estado.current = e;
    setMedidas(e.medidas);
    setCorriendo(e.corriendo);
    setEsperandoLanzar(e.esperando);
    setTerminada(e.terminado);
    // Si se arrastró en el lienzo, mueve el deslizador
    const cambiados = Object.entries(e.parametros).filter(([id, v]) => valoresRef.current[id] !== v && !moviendoRef.current.has(id));
    if (cambiados.length) {
      setValores((vs) => ({ ...vs, ...Object.fromEntries(cambiados) }));
      if (e.parametros && antes) for (const [id] of cambiados) if (antes.parametros[id] !== e.parametros[id]) tocados.current.add(id);
    }
    // Anota cada corrida en la tabla
    if (faseRef.current === "lab" && e.terminado && (!antes || !antes.terminado || antes.corrida !== e.corrida) && ultimaCorrida.current !== e.corrida) {
      ultimaCorrida.current = e.corrida;
      anotarFila(e);
    }
    let cambio = false;
    for (const [id, g] of Object.entries(nuevos)) {
      const arr = graficas.current.get(id) ?? [];
      if (g.limpia) arr.length = 0;
      if (g.puntos.length) arr.push(...g.puntos);
      if (arr.length > 3000) arr.splice(0, arr.length - 3000);
      graficas.current.set(id, arr);
      if (g.limpia || g.puntos.length) cambio = true;
    }
    if (cambio) setVersionGraficas((v) => v + 1);
  }, []);

  const alError = useCallback((e: ErrorSim) => {
    errores.current.push(e);
  }, []);

  // Probar una simulación

  // Monta la simulación y regresa qué falló, o null
  const probar = useCallback(async (s: Simulacion, n: number): Promise<{ problema: string; resumen: string; linea: number | null } | null> => {
    const t = textos(idiomaRef.current).prueba;
    errores.current = [];
    defsRef.current = null;
    const arranco = new Promise<boolean>((r) => {
      alListoPrueba.current = () => r(true);
      setTimeout(() => r(false), 6000);
    });
    simRef.current = s;
    setSim(s);
    setIntento(n);
    const ok = await arranco;
    alListoPrueba.current = null;
    if (!ok) return { problema: "La simulación no arrancó: el motor nunca terminó de cargar el código (¿error de sintaxis o un bucle infinito al inicio?).", resumen: t.noArranco, linea: null };
    // Si tiene botón de lanzar, lo aprieta
    if ((defsRef.current as Definiciones | null)?.inicio.esperar) {
      await esperar(400);
      control.current?.reproducir();
    }
    await esperar(2200);
    const problemas: string[] = [];
    const resumenes: string[] = [];
    const lineas = s.codigo.split("\n");
    const vistos = new Set<string>();
    for (const e of errores.current) {
      const clave = `${e.donde}:${e.mensaje}`;
      if (vistos.has(clave)) continue;
      vistos.add(clave);
      const linea = e.linea && lineas[e.linea - 1] ? `\n  línea ${e.linea}: ${lineas[e.linea - 1].trim()}` : "";
      problemas.push(`Error en ${e.donde}: ${e.mensaje}${linea}`);
      resumenes.push(`${t.error} ${e.donde}(): ${e.mensaje}`);
    }
    const d = defsRef.current as Definiciones | null;
    if (d && d.parametros.length === 0) {
      problemas.push("No hay ningún control: falta lab.parametro(...).");
      resumenes.push(t.sinControles);
    }
    // Los experimentos solo mueven controles que existen, con valores válidos
    if (d && d.parametros.length) {
      const valido = (c: { id: string; valor: Valor }) => {
        const q = d.parametros.find((x) => x.id === c.id);
        if (!q) return false;
        if (q.opciones) return q.opciones.includes(String(c.valor));
        if (q.interruptor) return typeof c.valor === "boolean" || c.valor === "true" || c.valor === "false";
        return typeof c.valor === "number" && c.valor >= q.tope[0] && c.valor <= q.tope[1];
      };
      s.experimentos = s.experimentos.map((e) => ({ ...e, cambios: e.cambios.filter(valido) })).filter((e) => e.cambios.length);
    }
    const imagen = await control.current?.capturar();
    if (!(await hayDibujo(imagen ?? null))) {
      problemas.push("El lienzo se ve en blanco: dibujar() no está pintando nada visible (revisa d.mundo y las coordenadas).");
      resumenes.push(t.enBlanco);
    }
    const conLinea = errores.current.find((e) => e.linea && lineas[e.linea - 1]);
    return problemas.length ? { problema: problemas.join("\n"), resumen: resumenes[0], linea: conLinea?.linea ?? null } : null;
  }, []);

  // Corre las pruebas de ciencia
  const comprobar = async (s: Simulacion, ctl: ControlSim | null): Promise<Comprobacion[]> => {
    if (!ctl || !s.pruebas?.length) return [];
    const r = await ctl.probar(s.pruebas);
    return s.pruebas.map((p, i) =>
      evaluar(p, r?.[i] ?? { obtenido: null, error: textos(idiomaRef.current).sandboxLento, termino: false, segundos: 0 }),
    );
  };

  // Compañero

  const controlesTexto = () =>
    (defsRef.current?.parametros ?? [])
      .map((p) => `${p.id} (${p.nombre}): ${p.opciones ? `opciones ${p.opciones.join(" / ")}` : p.interruptor ? "interruptor true/false" : `de ${p.min} a ${p.max} ${p.unidad}`}${p.ideal !== undefined ? `, ideal ${p.ideal}` : ""}`)
      .join("; ");

  const estadoTexto = () => {
    const d = defsRef.current;
    const e = estado.current;
    if (!d || !e) return "sin datos todavía";
    const ctrl = d.parametros.map((p) => `${p.nombre} = ${formatoValor(p, e.parametros[p.id])}`).join(", ");
    const med = d.medidores.map((m) => `${m.nombre} = ${e.medidas[m.id] == null ? "sin dato" : `${Number(e.medidas[m.id]).toFixed(m.decimales)} ${m.unidad}`}`).join(", ");
    const gr = d.graficas
      .map((g) => {
        const pts = graficas.current.get(g.id) ?? [];
        if (!pts.length) return `${g.titulo}: vacía`;
        const ys = pts.map((p) => p[1]);
        const ult = pts[pts.length - 1];
        return `${g.titulo}: ${pts.length} puntos, ${g.y} entre ${Math.min(...ys).toFixed(2)} y ${Math.max(...ys).toFixed(2)}, último (${ult[0].toFixed(2)}, ${ult[1].toFixed(2)})`;
      })
      .join("; ");
    const situacion = e.esperando ? "esperando a que se lance" : e.terminado ? "la corrida terminó" : e.corriendo ? "corriendo" : "en pausa";
    const sinTocar = d.parametros.filter((p) => !tocados.current.has(p.id)).map((p) => p.nombre);
    return `Controles que el alumno todavía no ha movido: ${sinTocar.join(", ") || "ninguno"}. t = ${e.t.toFixed(1)} s (${situacion}). Controles: ${ctrl}. Medidas: ${med}. Gráficas: ${gr || "ninguna"}. Tabla de mediciones del alumno: ${tablaEnTexto(d, filasRef.current)}.`;
  };

  const claseContexto = () => {
    const k = claseRef.current;
    if (!k) return null;
    const p = k.pasos[pasoRef.current];
    const detalle =
      !p
        ? ""
        : p.tipo === "explicar"
          ? `Explicación "${p.titulo}": ${p.dice} En la hoja: ${p.piezas.map((x) => ("texto" in x && x.texto) || ("latex" in x && x.latex) || ("items" in x && x.items.join("; ")) || ("eventos" in x && x.eventos.map((e) => `${e.fecha} ${e.texto}`).join("; ")) || "").join(" | ")}`
          : p.tipo === "laboratorio"
            ? `Laboratorio "${p.titulo}": ${p.tema}. Objetivo: ${p.objetivo}`
            : p.tipo === "pregunta"
              ? `Pregunta "${p.pregunta}". Opciones: ${p.opciones.map((o) => `${o.texto}${o.correcta ? " (correcta)" : ""}`).join("; ")}`
              : `Ordenar: ${p.instruccion}. Orden correcto: ${p.elementos.join(" → ")}`;
    return {
      titulo: k.titulo,
      materia: k.materia,
      pasos: k.pasos.map((x, i) => `${i + 1}. ${x.titulo} (${x.tipo})`).join(" "),
      paso: `${pasoRef.current + 1} de ${k.pasos.length}. ${detalle}`,
    };
  };

  const fraseActual = useRef("");
  const decirEnVoz = (texto: string, alAvanzar?: (f: number) => void) => {
    habla.current?.cancelar();
    const frases = frasesDe(texto);
    const poner = (t: string) => {
      if (fraseActual.current === t) return;
      fraseActual.current = t;
      setSubtitulo(t);
    };
    poner(frases[0]?.texto ?? texto);
    const avanzar = (letra: number) => {
      const f = frases.find((x) => letra < x.hasta) ?? frases.at(-1);
      if (f) poner(f.texto);
      alAvanzar?.(letra / Math.max(1, texto.length));
    };
    const natural = naturalRef.current;
    const delSistema = () => hablar(texto, { voz: voz.current, idioma: idiomaRef.current, mudo: mudoRef.current, alAvanzar: avanzar });
    // Con voz natural elegida se espera a que cargue, para no cambiar de voz a media clase
    const h = !mudoRef.current && natural && !naturalFallo(natural) ? hablarNatural(texto, natural, avanzar, delSistema) : delSistema();
    h.terminado.then((acabo) => {
      if (acabo && frases.some((f) => f.texto === fraseActual.current)) poner("");
    });
    habla.current = h;
    return h;
  };

  const agregar = (m: Mensaje) => {
    historial.current.push(m);
    if (m.de !== "sistema") setMensajes((ms) => [...ms, m]);
  };

  const fijar = useCallback((id: string, valor: Valor) => {
    setValores((v) => ({ ...v, [id]: valor }));
    control.current?.fijar(id, valor);
    // Un valor que no es ideal apaga las condiciones ideales
    const p = defsRef.current?.parametros.find((x) => x.id === id);
    if (p && p.ideal !== undefined && valor !== p.ideal && modoIdealRef.current) setModoIdeal(false);
  }, []);

  const fijarAlumno = (id: string, valor: Valor) => {
    tocados.current.add(id);
    fijar(id, valor);
  };

  const cambiarIdeal = (v: boolean) => {
    const d = defsRef.current;
    if (!d) return;
    modoIdealRef.current = v;
    setModoIdeal(v);
    for (const p of d.parametros) {
      if (p.ideal === undefined) continue;
      const actual = valoresRef.current[p.id];
      if (v) {
        if (actual !== p.ideal) {
          ajustesReales.current[p.id] = actual;
          fijarAlumno(p.id, p.ideal);
        }
      } else {
        const destino = ajustesReales.current[p.id] ?? p.real;
        if (destino !== undefined && destino !== actual) fijarAlumno(p.id, destino);
      }
    }
  };

  // Mueve un control poco a poco
  const animarControl = async (id: string, destino: Valor) => {
    const p = defsRef.current?.parametros.find((x) => x.id === id);
    if (!p) return;
    setMoviendo((s) => new Set(s).add(id));
    const inicial = valoresRef.current[id];
    if (typeof destino === "number" && typeof inicial === "number" && !p.opciones && !p.interruptor) {
      const [bajo, alto] = p.tope ?? [p.min, p.max];
      const fin = Math.max(bajo, Math.min(alto, destino));
      const t0 = performance.now();
      for (;;) {
        const f = Math.min(1, (performance.now() - t0) / 750);
        const e = f < 0.5 ? 2 * f * f : 1 - Math.pow(-2 * f + 2, 2) / 2;
        setValores((v) => ({ ...v, [id]: inicial + (fin - inicial) * e }));
        if (f >= 1) break;
        await esperar(16);
      }
      fijar(id, fin);
    } else {
      await esperar(250);
      fijar(id, p.interruptor ? destino === true || destino === "true" : destino);
    }
    await esperar(300);
    setMoviendo((s) => {
      const r = new Set(s);
      r.delete(id);
      return r;
    });
  };

  const ejecutar = async (acciones: Accion[], mio: number) => {
    let observarMs = 0;
    for (const a of acciones) {
      if (mio !== turnoCompa.current) return { observarMs: 0 };
      if (a.tipo === "parametro") await animarControl(a.id, a.valor);
      else if (a.tipo === "reproducir") control.current?.reproducir();
      else if (a.tipo === "pausar") control.current?.pausar();
      else if (a.tipo === "reiniciar") control.current?.reiniciar();
      else if (a.tipo === "prediccion") {
        setPrediccion({ pregunta: a.pregunta, opciones: a.opciones });
        return { observarMs: 0 };
      } else if (a.tipo === "observar") observarMs = a.ms;
      else if (a.tipo === "armar") {
        armarExtra.current(a.tema);
        return { observarMs: 0 };
      }
      await esperar(200);
    }
    return { observarMs };
  };

  const compa = useCallback(async (evento: string, automatico = false) => {
    const s = faseRef.current === "lab" ? simRef.current : null;
    if (!s && !claseRef.current) return;
    // Si interrumpe una explicación, se guarda dónde iba para seguir después
    const n = narracion.current;
    const retomar = !automatico && faseRef.current === "clase" && n && !n.terminada && n.paso === pasoRef.current && n.letra < n.texto.length - 2 ? { ...n } : null;
    if (n && !n.terminada) n.porPregunta = true;
    if (programado.current) clearTimeout(programado.current);
    // Una pregunta a media corrida: el experimento se retoma después de contestar
    if (!automatico && enCurso.current && /predijo|controles ya están|Ya pasaron/.test(enCurso.current)) reanudar.current = observacionPendiente.current ? null : enCurso.current;
    enCurso.current = evento;
    const mio = ++turnoCompa.current;
    habla.current?.cancelar();
    if (automatico) {
      if (++cadena.current > 3) return;
    } else cadena.current = 0;
    setAnimo("pensando");
    try {
      const r = await fetch("/api/compa", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          idioma: idiomaRef.current,
          sim: s ? { titulo: s.titulo, tema: s.tema, resumen: s.resumen, conceptos: s.conceptos, experimentos: s.experimentos } : null,
          clase: claseContexto(),
          controles: s ? controlesTexto() : "",
          estado: s ? estadoTexto() : "",
          historial: historial.current.slice(-16),
          evento,
        }),
      });
      const d = await r.json();
      if (!r.ok) throw new Error(d.error || "Error");
      if (mio !== turnoCompa.current) return;
      setError("");
      if (d.dice) agregar({ de: "compa", texto: d.dice });
      setAnimo("hablando");
      const dicho = decirEnVoz(d.dice || "");
      const [{ observarMs }] = await Promise.all([ejecutar(d.acciones as Accion[], mio), dicho.terminado]);
      if (mio !== turnoCompa.current) return;
      setAnimo("quieta");
      if (observarMs) {
        // Si el alumno pregunta mientras corre, la explicación del resultado queda pendiente
        observacionPendiente.current = observarMs;
        await esperar(observarMs);
        if (mio !== turnoCompa.current) return;
        observacionPendiente.current = 0;
        compa(`Ya pasaron ${(observarMs / 1000).toFixed(1)} s. Mira los resultados y explícaselos al alumno, comparando con lo que predijo si predijo algo.`, true);
        return;
      }
      if (enCurso.current === evento) enCurso.current = null;
      alTerminarCompa.current(retomar, automatico);
    } catch (e) {
      if (mio !== turnoCompa.current) return;
      setAnimo("quieta");
      setError(e instanceof Error ? e.message : String(e));
      if (enCurso.current === evento) enCurso.current = null;
      // Aunque falle la respuesta, la clase sigue donde iba
      alTerminarCompa.current(retomar, automatico, true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Describe el lienzo en palabras
  const describir = async () => {
    const s = simRef.current;
    if (!s) return;
    setDescribiendo(true);
    try {
      const imagen = await control.current?.capturar();
      const r = await fetch("/api/describir", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ idioma: idiomaRef.current, titulo: s.titulo, estado: estadoTexto(), imagen }),
      });
      const d = await r.json();
      // Si ya cambió de laboratorio, la descripción ya no aplica
      if (simRef.current !== s) return;
      if (!r.ok) throw new Error(d.error || "Error");
      setDescripcion(d.texto);
      decirEnVoz(d.texto);
    } catch (e) {
      if (simRef.current === s) setDescripcion(e instanceof Error ? e.message : String(e));
    } finally {
      setDescribiendo(false);
    }
  };

  const decirAlCompa = (t: string) => {
    const limpio = t.trim();
    if (!limpio) return;
    agregar({ de: "alumno", texto: limpio });
    compa(`El alumno dice: "${limpio}"`);
  };

  const predecir = (opcion: string) => {
    const p = prediccionRef.current;
    setPrediccion(null);
    agregar({ de: "alumno", texto: `${tx.tuPrediccion}: ${opcion}` });
    compa(`El alumno predijo: "${opcion}"${p ? ` (pregunta: ${p.pregunta})` : ""}. Ahora arma y corre el experimento para comprobarlo y usa observar.`);
  };

  // Arma el experimento a la vista y pide la predicción
  const hacerExperimento = async (e: Experimento) => {
    const mio = ++turnoCompa.current;
    habla.current?.cancelar();
    setPrediccion(null);
    setExperimentoActivo(e.titulo);
    agregar({ de: "alumno", texto: `${tx.experimento}: ${e.titulo}` });
    historial.current.push({ de: "sistema", texto: `Experimento elegido: ${e.titulo}. Ya se pusieron los controles: ${e.cambios.map((c) => `${c.id}=${c.valor}`).join(", ")}. Observar: ${e.observar}` });
    // Que se vea el laboratorio mientras se mueven los controles
    refInstrumento.current?.scrollIntoView({ behavior: "smooth", block: "center" });
    control.current?.reiniciar();
    for (const c of e.cambios) {
      if (mio !== turnoCompa.current) break;
      await animarControl(c.id, c.valor);
    }
    setExperimentoActivo(null);
    if (mio !== turnoCompa.current) return;
    if (e.opciones.length >= 2) {
      setPrediccion({ pregunta: e.pregunta, opciones: e.opciones });
      // En pantallas angostas el chat queda abajo: se baja hasta la pregunta
      if (window.innerWidth <= 1100) setTimeout(() => document.querySelector(".prediccion")?.scrollIntoView({ behavior: "smooth", block: "center" }), 150);
      decirEnVoz(e.pregunta).terminado.then((acabo) => {
        if (acabo && manosLibresRef.current && prediccionRef.current) escucharPara(predecirConVoz);
      });
    } else {
      compa(`El alumno eligió el experimento "${e.titulo}" y los controles ya están puestos. Córrelo (reproducir) y usa observar.`);
    }
  };

  // Armar un laboratorio
  const empezarLab = (s: Simulacion, comprobada: Comprobacion[] | null = null) => {
    setFilas([]);
    tocados.current = new Set();
    ultimaCorrida.current = -1;
    setComprobacion(comprobada);
    // Los demos se comprueban en un sandbox aparte
    setSimPrueba(comprobada === null && s.pruebas?.length ? s : null);
    setSimPendiente(null);
    setPrediccion(null);
    setDescripcion("");
    simRef.current = s;
    setSim(s);
    setFase("lab");
    faseRef.current = "lab";
    const p = claseRef.current?.pasos[pasoRef.current];
    if (!claseRef.current) {
      historial.current = [];
      setMensajes([]);
    }
    // Espera a que arranque el sandbox
    setTimeout(
      () =>
        compa(
          p?.tipo === "laboratorio"
            ? `El alumno llegó al laboratorio de este paso de la clase. Lo que hay que descubrir: ${p.objetivo}. ${p.dice ? `Ibas a decir: "${p.dice}". ` : ""}Preséntalo en una o dos frases y pídele la primera predicción (acción prediccion).`
            : "El alumno acaba de abrir el laboratorio. Salúdalo en una frase, dile qué está viendo y propón el primer experimento pidiéndole que prediga (acción prediccion).",
        ),
      900,
    );
  };

  // Bitácora del armado
  const anotar = (cierre: "hecho" | "fallo", siguiente?: Renglon) =>
    setBitacora((b) => {
      const r = b.map((x, i) => (i === b.length - 1 ? { ...x, estado: cierre } : x));
      return siguiente ? [...r, siguiente] : r;
    });

  // Cada armado tiene su número; si el alumno se va, el armado viejo se detiene
  const armadoId = useRef(0);
  // Peticiones en curso, se cancelan al volver al inicio
  const abortos = useRef(new Set<AbortController>());
  const conAborto = () => {
    const c = new AbortController();
    abortos.current.add(c);
    return c.signal;
  };
  const sesionClase = useRef(0);
  const prepararArmado = () => {
    armadoId.current++;
    setSegundosEspera(0);
    setError("");
    setFalloFinal(false);
    setCodigoVivo("");
    setDetalle("");
    setLineaMala(null);
    setLineasNuevas(new Set());
    setComprobacion(null);
    setSimPendiente(null);
    setBitacora([{ paso: "escribir", estado: "activo" }]);
    setFase("armando");
    faseRef.current = "armando";
    return armadoId.current;
  };

  // Escribe la simulación
  const generar = async (tema: string, idioma: Idioma, alCodigo: (c: string) => void, alLatido?: (s: number) => void): Promise<Simulacion> => {
    const r = await fetch("/api/simulacion", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tema, idioma }), signal: conAborto() });
    if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Error");
    const lector = r.body!.getReader();
    const deco = new TextDecoder();
    let resto = "";
    let s: Simulacion | null = null;
    for (;;) {
      const { value, done } = await lector.read();
      if (done) break;
      resto += deco.decode(value, { stream: true });
      const lineas = resto.split("\n");
      resto = lineas.pop() ?? "";
      for (const l of lineas) {
        if (!l.trim()) continue;
        const pieza = JSON.parse(l);
        if (pieza.tipo === "codigo") alCodigo(pieza.codigo);
        else if (pieza.tipo === "latido") alLatido?.(pieza.segundos);
        else if (pieza.tipo === "simulacion") s = pieza.sim;
        else if (pieza.tipo === "error") throw new Error(pieza.error);
      }
    }
    if (!s) throw new Error(textos(idiomaRef.current).simVacia);
    return s;
  };

  // Prueba, comprueba y corrige; luego abre el lab
  const verificar = async (s: Simulacion, id: number) => {
    const idioma = idiomaRef.current;
    const sigue = () => id === armadoId.current;
    let actual: Simulacion = s;
    setCodigoVivo(actual.codigo);
    setComprobacion(null);
    anotar("hecho", { paso: "probar", estado: "activo" });
    for (let n = 0; n <= INTENTOS; n++) {
      let prueba = await probar(actual, n);
      if (!sigue()) return;
      let comprobada: Comprobacion[] = [];
      if (!prueba && actual.pruebas?.length) {
        // Ya corre, faltan las pruebas de ciencia
        anotar("hecho", { paso: "comprobar", estado: "activo" });
        setComprobacion(null);
        comprobada = await comprobar(actual, control.current);
        if (!sigue()) return;
        setComprobacion(comprobada);
        const malas = comprobada.filter((c) => !c.ok);
        if (malas.length) {
          const tp = textos(idiomaRef.current).prueba;
          prueba = {
            problema: malas
              .map(
                (c) =>
                  `La prueba "${c.prueba.descripcion}" falló: con ${c.prueba.cambios.map((x) => `${x.id}=${x.valor}`).join(", ") || "los valores iniciales"}, corriendo ${c.prueba.segundos} s, el medidor "${c.prueba.medidor}" (${c.prueba.modo}) ` +
                  (c.resultado.error ? `dio error: ${c.resultado.error}` : `marcó ${c.resultado.obtenido} y se esperaba ${c.prueba.esperado} ± ${c.prueba.margen} (${c.prueba.calculo})`) +
                  (c.resultado.termino ? `; la corrida terminó sola a los ${c.resultado.segundos.toFixed(2)} s` : ""),
              )
              .join("\n"),
            resumen: tp.cienciaMal(malas.length, comprobada.length),
            linea: malas.find((c) => c.resultado.linea)?.resultado.linea ?? null,
          };
        }
      }
      if (!prueba) {
        // Un momento para ver las pruebas en verde antes de abrir
        anotar("hecho", { paso: "listo", estado: "hecho" });
        await esperar(comprobada.length ? 1900 : 1100);
        if (!sigue()) return;
        empezarLab(actual, comprobada);
        return;
      }
      if (n === INTENTOS) {
        anotar("fallo");
        // Si solo fallan pruebas, se abre con aviso
        if (comprobada.length) setSimPendiente({ ...actual });
        setFalloFinal(true);
        return;
      }
      anotar("fallo", { paso: "corregir", estado: "activo" });
      setDetalle(prueba.resumen);
      setLineasNuevas(new Set());
      setLineaMala(prueba.linea);
      try {
        const r = await fetch("/api/reparar", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ sim: actual, problema: prueba.problema, idioma }), signal: conAborto() });
        const d = await r.json();
        if (!sigue()) return;
        if (!r.ok || !d.codigo) throw new Error(d.error || "Error");
        // Marca las líneas corregidas
        const viejas = new Set(actual.codigo.split("\n").map((l) => l.trim()));
        const nuevas = new Set<number>();
        d.codigo.split("\n").forEach((l: string, i: number) => {
          if (l.trim() && !viejas.has(l.trim())) nuevas.add(i + 1);
        });
        actual = { ...actual, codigo: d.codigo, pruebas: d.pruebas ?? actual.pruebas };
        setLineaMala(null);
        setLineasNuevas(nuevas);
        setCodigoVivo(d.codigo);
        if (d.diagnostico) setDetalle(d.diagnostico);
        anotar("hecho", { paso: "probar", estado: "activo", otraVez: true });
      } catch (e) {
        if (!sigue()) return;
        anotar("fallo");
        setError(e instanceof Error ? e.message : String(e));
        setFalloFinal(true);
        return;
      }
    }
  };


  const temaArmado = useRef("");
  const armar = async (temaPedido: string) => {
    const t = temaPedido.trim();
    if (!t) return;
    temaArmado.current = t;
    setClase(null);
    claseRef.current = null;
    const id = prepararArmado();
    idiomaRef.current = idioma;
    // La voz se busca mientras arranca, sin hacer esperar la pantalla
    vozPara(idioma, nombreVoz).then((v) => (voz.current = v));
    let s: Simulacion;
    try {
      s = await generar(t, idioma, (c) => id === armadoId.current && setCodigoVivo(c), (seg) => id === armadoId.current && setSegundosEspera(seg));
    } catch (e) {
      if (id !== armadoId.current) return;
      setError(e instanceof Error ? e.message : String(e));
      setFase("inicio");
      faseRef.current = "inicio";
      return;
    }
    if (id !== armadoId.current) return;
    await verificar(s, id);
  };

  // Reintenta lo mismo: el paso de la clase o el último tema
  const otraVez = () => {
    const k = claseRef.current;
    const p = k?.pasos[pasoRef.current];
    if (k && p?.tipo === "laboratorio") {
      adelantos.current.delete(temaLab(p));
      irAPaso(pasoRef.current);
    } else armar(temaArmado.current || tema);
  };

  // Clase

  // Escribe un lab de la clase en segundo plano
  const adelantar = (tema: string) => {
    const ya = adelantos.current.get(tema);
    if (ya) return ya;
    const a: Adelanto = { codigo: "", sim: null, error: null, segundos: 0, alCodigo: null, alLatido: null, promesa: Promise.resolve(null as unknown as Simulacion) };
    a.promesa = generar(
      tema,
      idiomaRef.current,
      (c) => {
        a.codigo = c;
        a.alCodigo?.(c);
      },
      (seg) => {
        a.segundos = seg;
        a.alLatido?.(seg);
      },
    ).then(
      (sim) => {
        a.sim = sim;
        return sim;
      },
      (e) => {
        a.error = e instanceof Error ? e.message : String(e);
        throw e;
      },
    );
    a.promesa.catch(() => {});
    adelantos.current.set(tema, a);
    return a;
  };

  const temaLab = (p: Extract<PasoClase, { tipo: "laboratorio" }>) =>
    `${p.tema}${p.objetivo ? (idiomaRef.current === "en" ? `. What the student should discover: ${p.objetivo}` : `. Lo que el alumno debe descubrir: ${p.objetivo}`) : ""}`;

  const decirPaso = (texto: string, alAvanzar?: (f: number) => void, globo = true, despues?: () => void) => {
    cerrarMicrofono();
    turnoCompa.current++;
    habla.current?.cancelar();
    cancelarProgramado();
    if (!texto) return despues?.();
    // Al regresar a un paso ya visto, lo dice otra vez sin repetir el globo
    if (globo) agregar({ de: "compa", texto });
    setAnimo("hablando");
    const n = { paso: pasoRef.current, texto, letra: 0, terminada: false, porPregunta: false, alAvanzar };
    narracion.current = n;
    decirEnVoz(texto, (f) => {
      n.letra = Math.round(f * texto.length);
      alAvanzar?.(f);
    }).terminado.then((acabo) => {
      n.terminada = acabo;
      if (acabo || (narracion.current === n && !n.porPregunta)) setAnimo("quieta");
      // Cortada por algo que no es una pregunta: el subtítulo no se queda pegado
      if (!acabo && !n.porPregunta && narracion.current === n) {
        fraseActual.current = "";
        setSubtitulo("");
      }
      // Si lo cortó una pregunta, la hoja se queda donde iba hasta retomar
      if (acabo || !n.porPregunta) alAvanzar?.(1);
      if (acabo) despues?.();
    });
  };

  // Manos libres

  const cancelarProgramado = () => {
    if (programado.current) clearTimeout(programado.current);
    programado.current = null;
  };
  const programar = (f: () => void, ms: number) => {
    cancelarProgramado();
    programado.current = setTimeout(() => {
      programado.current = null;
      f();
    }, ms);
  };

  // Cierra el micrófono sin mandar nada: Probeta nunca escucha mientras habla
  const cerrarMicrofono = () => {
    if (!oido.current) return;
    oido.current.cancelar();
    oido.current = null;
    destinoVoz.current = null;
    silencioVoz.current = null;
    setParcial("");
  };

  // Abre el micrófono y manda lo que oiga a "destino" (por defecto, es una pregunta)
  const escucharPara = (destino: ((dicho: string) => void) | null, alSilencio?: () => void) => {
    destinoVoz.current = destino;
    silencioVoz.current = alSilencio ?? null;
    empezarAEscuchar();
  };

  // Qué sigue cuando termina de hablar en un paso de la clase
  const siguienteSolo = (i: number) => {
    if (!manosLibresRef.current || faseRef.current !== "clase" || pasoRef.current !== i) return;
    const k = claseRef.current;
    const p = k?.pasos[i];
    if (!k || !p) return;
    if (p.tipo === "pregunta" && !resueltos.current.has(i)) {
      escucharPara((d) => responderConVoz(p, i, d));
      return;
    }
    if ((p.tipo === "explicar" || p.tipo === "pregunta") && i + 1 < k.pasos.length) {
      programar(() => {
        if (pasoRef.current === i && faseRef.current === "clase" && manosLibresRef.current) irAPaso(i + 1);
      }, 1600);
      return;
    }
    // Ordenar necesita manos: escucha "siguiente" o una duda
    if (p.tipo === "ordenar") escucharPara(null);
  };

  // Retoma la explicación desde la frase donde la cortaron
  const retomarPaso = (r: NonNullable<typeof narracion.current>) => continuarNarracion(r, true);
  const continuarNarracion = (corte: NonNullable<typeof narracion.current>, conAviso: boolean) => {
    // Desde el inicio de la frase donde se quedó, nunca a media palabra
    const frase = frasesDe(corte.texto).find((f) => corte.letra < f.hasta);
    const r = { ...corte, letra: frase ? frase.desde : corte.letra };
    const resto = r.texto.slice(r.letra).trim();
    if (!resto) {
      r.alAvanzar?.(1);
      return siguienteSolo(r.paso);
    }
    const pre = !conAviso ? "" : idiomaRef.current === "en" ? "Back to where we were. " : "Sigamos donde íbamos. ";
    const total = r.texto.length;
    const largo = pre.length + resto.length;
    const avance = r.alAvanzar;
    decirPaso(pre + resto, avance ? (f) => avance(Math.min(1, (r.letra + Math.max(0, f * largo - pre.length)) / total)) : undefined, false, () => siguienteSolo(r.paso));
  };

  // Palabras para avanzar sin tocar nada
  const esSiguiente = (d: string) => /^\s*(siguiente|sigue|sigamos|continua|continúa|continuar|adelante|next|continue|go on|keep going)\b/i.test(d);

  // Respuesta dicha en voz alta a una pregunta de la clase
  const responderConVoz = (p: Extract<PasoClase, { tipo: "pregunta" }>, i: number, dicho: string) => {
    if (pasoRef.current !== i) return;
    if (esSiguiente(dicho)) return irAPaso(i + 1);
    const idx = elegirOpcion(dicho, p.opciones.map((o) => o.texto), idiomaRef.current);
    if (idx !== null) {
      intentosVoz.current = 0;
      setRespuestaVoz({ i: idx, n: Date.now() });
      return;
    }
    // Si suena a pregunta, la contesta Probeta; si no, pide la opción otra vez
    if (/\b(por que|porque|por qué|que es|qué es|como|cómo|why|what|how)\b/i.test(dicho) || dicho.trim().split(/\s+/).length > 7) return decirAlCompa(dicho);
    agregar({ de: "alumno", texto: dicho });
    // Después de tres intentos, deja de escuchar y dice cómo seguir
    if (++intentosVoz.current > 2) return decirPaso(textos(idiomaRef.current).tocaOpcion);
    decirPaso(textos(idiomaRef.current).cualOpcion, undefined, true, () => escucharPara((d) => responderConVoz(p, i, d)));
  };

  // Predicción dicha en voz alta en el laboratorio
  const predecirConVoz = (dicho: string) => {
    const p = prediccionRef.current;
    if (!p) return decirAlCompa(dicho);
    const idx = elegirOpcion(dicho, p.opciones, idiomaRef.current);
    if (idx === null) return decirAlCompa(dicho);
    predecir(p.opciones[idx]);
  };

  // Lo que dice el alumno sin que se le haya preguntado nada: "siguiente" avanza, lo demás es una pregunta
  alOir.current = (d: string) => {
    const k = claseRef.current;
    if (esSiguiente(d) && k && (faseRef.current === "clase" || faseRef.current === "lab")) {
      agregar({ de: "alumno", texto: d });
      if (pasoRef.current + 1 < k.pasos.length) irAPaso(pasoRef.current + 1);
      else decirPaso(textos(idiomaRef.current).finClase);
      return;
    }
    decirAlCompa(d);
  };

  alTerminarCompa.current = (retomar, automatico, fallo = false) => {
    if (retomar && pasoRef.current === retomar.paso && faseRef.current === "clase") return retomarPaso(retomar);
    if (fallo) {
      if (manosLibresRef.current && faseRef.current === "clase") siguienteSolo(pasoRef.current);
      return;
    }
    // Contestó una pregunta hecha mientras corría el experimento: ahora explica el resultado
    if (!automatico && observacionPendiente.current && faseRef.current === "lab") {
      const ms = observacionPendiente.current;
      observacionPendiente.current = 0;
      compa(`Ya pasaron ${(ms / 1000).toFixed(1)} s. Mira los resultados y explícaselos al alumno, comparando con lo que predijo si predijo algo.`, true);
      return;
    }
    if (!automatico && reanudar.current && faseRef.current === "lab") {
      const e = reanudar.current;
      reanudar.current = null;
      compa(e, true);
      return;
    }
    if (!manosLibresRef.current) return;
    if (faseRef.current === "clase") return siguienteSolo(pasoRef.current);
    if (faseRef.current !== "lab") return;
    if (prediccionRef.current) return escucharPara(predecirConVoz);
    // Ya explicó el resultado en un laboratorio de la clase: escucha "siguiente" o una duda, y si nadie habla, sigue
    const k = claseRef.current;
    const i = pasoRef.current;
    if (automatico && k && i + 1 < k.pasos.length) {
      escucharPara(null, () => {
        if (manosLibresRef.current && pasoRef.current === i && faseRef.current === "lab") irAPaso(i + 1);
      });
    }
  };

  const irAPaso = async (i: number) => {
    const k = claseRef.current;
    if (!k || i < 0 || i >= k.pasos.length) return;
    const p = k.pasos[i];
    const yaVisto = vistosRef.current.has(i);
    cerrarMicrofono();
    setRespuestaVoz(null);
    pasoRef.current = i;
    armadoId.current++;
    setPasoClase(i);
    setVistos((v) => new Set(v).add(i));
    setPrediccion(null);
    setDescripcion("");
    // El siguiente paso se va sintetizando mientras se dice este
    const despues = k.pasos[i + 1];
    const adelantarVoz = () => despues && !mudoRef.current && naturalRef.current && precalentar(despues.dice, naturalRef.current);
    if (p.tipo !== "laboratorio") {
      setFase("clase");
      faseRef.current = "clase";
      setAvanceHoja(0);
      intentosVoz.current = 0;
      decirPaso(p.dice, p.tipo === "explicar" ? setAvanceHoja : undefined, !yaVisto, () => siguienteSolo(i));
      adelantarVoz();
      return;
    }
    adelantarVoz();
    // Si ya estaba escrito, solo se prueba
    turnoCompa.current++;
    habla.current?.cancelar();
    const id = prepararArmado();
    // Lo que ya va escrito se ve, y lo nuevo llega en vivo
    const seguir = (a: Adelanto) => {
      setCodigoVivo(a.codigo);
      a.alCodigo = (c) => {
        if (id === armadoId.current) setCodigoVivo(c);
      };
      setSegundosEspera(a.segundos);
      a.alLatido = (seg) => {
        if (id === armadoId.current) setSegundosEspera(seg);
      };
      return a;
    };
    const a = seguir(adelantar(temaLab(p)));
    let s: Simulacion;
    try {
      s = await a.promesa;
    } catch {
      if (id !== armadoId.current) return;
      // Si falló, otra vez a la vista
      adelantos.current.delete(temaLab(p));
      try {
        s = await seguir(adelantar(temaLab(p))).promesa;
      } catch (e) {
        if (id !== armadoId.current) return;
        setError(e instanceof Error ? e.message : String(e));
        setFalloFinal(true);
        return;
      }
    }
    if (pasoRef.current !== i || id !== armadoId.current) return;
    await verificar(s, id);
  };

  const empezarClase = async (temaPedido: string) => {
    const t = temaPedido.trim();
    if (!t && !foto) return;
    const sesion = ++sesionClase.current;
    setError("");
    idiomaRef.current = idioma;
    // La voz se busca mientras arranca, sin hacer esperar la pantalla
    vozPara(idioma, nombreVoz).then((v) => (voz.current = v));
    adelantos.current = new Map();
    resueltos.current = new Set();
    respuestasClase.current = new Map();
    setPlanVivo(null);
    setSegundosEspera(0);
    setClase(null);
    claseRef.current = null;
    setVistos(new Set());
    historial.current = [];
    setMensajes([]);
    setFase("planeando");
    faseRef.current = "planeando";
    let k: Clase | null = null;
    let empezo = false;
    setPlanCompleto(false);
    // Arranca con el primer paso completo
    const recibir = (plan: Clase, final: boolean) => {
      if (sesion !== sesionClase.current) return;
      const completos = final ? plan.pasos : plan.pasos.slice(0, Math.max(0, plan.pasos.length - 1));
      if (!completos.length) return;
      const actual = claseRef.current;
      const extras = actual ? actual.pasos.length - (actual.pasos.filter((x) => x.titulo !== textos(idiomaRef.current).labExtra).length) : 0;
      if (actual && extras > 0) {
        // Con labs extra, solo agrega los pasos nuevos
        const titulos = new Set(actual.pasos.map((x) => x.titulo));
        const nuevos = completos.filter((x) => !titulos.has(x.titulo));
        if (!nuevos.length) return;
        const otra = { ...actual, pasos: [...actual.pasos, ...nuevos] };
        setClase(otra);
        claseRef.current = otra;
      } else {
        const otra = { ...plan, pasos: completos };
        setClase(otra);
        claseRef.current = otra;
      }
      for (const p of completos) if (p.tipo === "laboratorio") adelantar(temaLab(p));
      // Lo que dirá en los primeros pasos se sintetiza mientras se arma la clase
      if (!mudoRef.current && naturalRef.current) for (const p of completos.slice(0, 2)) precalentar(p.dice, naturalRef.current);
      if (!empezo) {
        empezo = true;
        irAPaso(0);
      }
    };
    try {
      const r = await fetch("/api/clase", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ tema: t, idioma, imagen: foto }), signal: conAborto() });
      if (!r.ok) throw new Error((await r.json().catch(() => ({}))).error || "Error");
      const lector = r.body!.getReader();
      const deco = new TextDecoder();
      let resto = "";
      for (;;) {
        const { value, done } = await lector.read();
        if (done) break;
        resto += deco.decode(value, { stream: true });
        const lineas = resto.split("\n");
        resto = lineas.pop() ?? "";
        for (const l of lineas) {
          if (!l.trim()) continue;
          const pieza = JSON.parse(l);
          if (pieza.tipo === "avance") {
            setPlanVivo(pieza.clase);
            recibir(pieza.clase, false);
          } else if (pieza.tipo === "latido") setSegundosEspera(pieza.segundos);
          else if (pieza.tipo === "clase") k = pieza.clase;
          else if (pieza.tipo === "error") throw new Error(pieza.error);
        }
      }
      if (!k) throw new Error(textos(idiomaRef.current).claseVacia);
    } catch (e) {
      if (sesion !== sesionClase.current) return;
      setPlanCompleto(true);
      if (empezo) {
        // Ya empezó: se queda con los pasos que llegaron
        setError(e instanceof Error ? e.message : String(e));
        return;
      }
      setError(e instanceof Error ? e.message : String(e));
      setFase("inicio");
      return;
    }
    if (sesion !== sesionClase.current) return;
    setPlanVivo(k);
    recibir(k, true);
    setPlanCompleto(true);
  };

  // Lab extra para una duda o un error
  armarExtra.current = (temaExtra: string) => {
    const k = claseRef.current;
    if (!k) {
      armar(temaExtra);
      return;
    }
    const nuevo: PasoClase = { tipo: "laboratorio", titulo: textos(idiomaRef.current).labExtra, dice: "", tema: temaExtra, objetivo: "" };
    const pasos = [...k.pasos];
    pasos.splice(pasoRef.current + 1, 0, nuevo);
    const otra = { ...k, pasos };
    setClase(otra);
    claseRef.current = otra;
    setVistos((v) => new Set([...v].map((x) => (x > pasoRef.current ? x + 1 : x))));
    // Las respuestas de los pasos que se recorren conservan su lugar
    const correr = (x: number) => (x > pasoRef.current ? x + 1 : x);
    resueltos.current = new Set([...resueltos.current].map(correr));
    respuestasClase.current = new Map([...respuestasClase.current].map(([x, r]) => [correr(x), r]));
    irAPaso(pasoRef.current + 1);
  };

  const responderPregunta = (p: Extract<PasoClase, { tipo: "pregunta" }>, o: { texto: string; correcta: boolean; explicacion: string }) => {
    agregar({ de: "alumno", texto: o.texto });
    const i = pasoRef.current;
    respuestasClase.current.set(i, p.opciones.indexOf(o as (typeof p.opciones)[number]));
    if (o.correcta) resueltos.current.add(i);
    decirPaso(o.explicacion, undefined, true, () => {
      if (!manosLibresRef.current) return;
      if (o.correcta) siguienteSolo(i);
      else if (++intentosVoz.current <= 2) escucharPara((d) => responderConVoz(p, i, d));
    });
    historial.current.push({ de: "sistema", texto: o.correcta ? "El alumno contestó bien." : `El alumno escogió una opción equivocada: "${o.texto}". Idea equivocada probable: ${o.explicacion}` });
  };

  const alComandoSena = (c: ComandoLSM) => {
    if (c === "seguir") {
      if (faseRef.current === "lab") control.current?.reproducir();
      else if (faseRef.current === "clase") irAPaso(pasoRef.current + 1);
    } else if (c === "pausa") {
      habla.current?.cancelar();
      control.current?.pausar();
    } else if (c === "repetir") {
      // Lo vuelve a decir sin repetir el globo
      const ultimo = [...historial.current].reverse().find((m) => m.de === "compa");
      if (ultimo) {
        turnoCompa.current++;
        setAnimo("hablando");
        decirEnVoz(ultimo.texto).terminado.then(() => setAnimo("quieta"));
      }
    } else if (c === "no_entiendo") decirAlCompa(textos(idiomaRef.current).noEntendi);
    else if (c === "ejemplo") decirAlCompa(textos(idiomaRef.current).otroEjemplo);
  };

  const abrirDemo = async (id: string) => {
    cerrarMicrofono();
    setClase(null);
    claseRef.current = null;
    setError("");
    idiomaRef.current = idioma;
    // La voz se busca mientras arranca, sin hacer esperar la pantalla
    vozPara(idioma, nombreVoz).then((v) => (voz.current = v));
    const s = (await fetch(`/demos/${id}.${idioma}.json`).then((r) => r.json())) as Simulacion;
    simRef.current = s;
    setSim(s);
    setIntento((n) => n + 1);
    setCodigoVivo(s.codigo);
    empezarLab(s);
  };

  const volver = () => {
    cerrarMicrofono();
    setAnimo("quieta");
    armadoId.current++;
    sesionClase.current++;
    for (const c of abortos.current) c.abort();
    abortos.current.clear();
    setClase(null);
    claseRef.current = null;
    setPlanVivo(null);
    turnoCompa.current++;
    habla.current?.cancelar();
    oido.current?.cancelar();
    oido.current = null;
    setFase("inicio");
    simRef.current = null;
    setSim(null);
    setDefs(null);
    setPrediccion(null);
    setDescripcion("");
    setAnimo("quieta");
  };

  // Voz del alumno
  const terminarRef = useRef<() => void>(() => {});
  const empezarAEscuchar = useCallback(() => {
    if (oido.current) return;
    if (!puedeEscuchar()) return setError(textos(idiomaRef.current).sinVoz);
    // Una pregunta del alumno pausa lo que iba a pasar solo y marca dónde se quedó la explicación
    if (!destinoVoz.current) {
      const n = narracion.current;
      if (n && !n.terminada) n.porPregunta = true;
    }
    if (programado.current) clearTimeout(programado.current);
    turnoCompa.current++;
    habla.current?.cancelar();
    speechSynthesis?.cancel();
    setError("");
    setSubtitulo("");
    fraseActual.current = "";
    setAnimo("escuchando");
    oido.current = escuchar(idiomaRef.current, setParcial, (fallo) => {
      const tx2 = textos(idiomaRef.current);
      if (fallo) setError(fallo === "permiso" ? tx2.sinMicro : fallo === "red" ? tx2.sinRedVoz : tx2.vozFallo);
      terminarRef.current();
    });
  }, []);

  const terminarDeEscuchar = useCallback(async () => {
    const o = oido.current;
    if (!o) return;
    oido.current = null;
    const dicho = await o.detener();
    setParcial("");
    setAnimo("quieta");
    const destino = destinoVoz.current;
    const silencio = silencioVoz.current;
    destinoVoz.current = null;
    silencioVoz.current = null;
    if (dicho.trim().length > 1) (destino ?? alOir.current)(dicho);
    else silencio?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  terminarRef.current = terminarDeEscuchar;
  // Un toque prende el micrófono; se apaga solo al terminar de hablar o con otro toque
  const alternarEscucha = () => (oido.current ? terminarDeEscuchar() : empezarAEscuchar());

  useEffect(() => {
    if (fase !== "lab" && fase !== "clase") return;
    const escribiendo = (e: KeyboardEvent) => (e.target as HTMLElement)?.closest?.("input, textarea, button");
    const abajo = (e: KeyboardEvent) => {
      if (e.code === "Space" && !escribiendo(e)) {
        e.preventDefault();
        if (!e.repeat) empezarAEscuchar();
      }
    };
    const arriba = (e: KeyboardEvent) => {
      if (e.code === "Space" && !escribiendo(e)) terminarDeEscuchar();
    };
    window.addEventListener("keydown", abajo);
    window.addEventListener("keyup", arriba);
    return () => {
      window.removeEventListener("keydown", abajo);
      window.removeEventListener("keyup", arriba);
    };
  }, [fase, empezarAEscuchar, terminarDeEscuchar]);

  useEffect(() => () => habla.current?.cancelar(), []);

  // El lector de pantalla usa el idioma de la interfaz
  useEffect(() => {
    document.documentElement.lang = idioma;
  }, [idioma]);

  // La conversación siempre muestra lo último
  const cajaConversacion = useRef<HTMLOListElement>(null);
  useEffect(() => {
    const c = cajaConversacion.current;
    if (c) c.scrollTo({ top: c.scrollHeight, behavior: "smooth" });
  }, [mensajes, prediccion]);

  const lineasCodigo = useMemo(() => codigoVivo.split("\n"), [codigoVivo]);
  const cajaCodigo = useRef<HTMLPreElement>(null);
  useEffect(() => {
    const caja = cajaCodigo.current;
    if (fase !== "armando" || !caja) return;
    const marcada = caja.querySelector<HTMLElement>(".mala, .nueva");
    if (marcada) caja.scrollTo({ top: marcada.offsetTop - caja.clientHeight / 3, behavior: "smooth" });
    else if (paso === "escribir") caja.scrollTop = caja.scrollHeight;
  }, [codigoVivo, fase, lineaMala, lineasNuevas, paso]);

  // Pantallas
  const panelCompa = (
    <aside className="compa" aria-label={tx.compa} ref={refCompa}>
      <div className="compa-cabeza">
        <Mascota animo={animo} tamano={64} />
        <div>
          <h2>{tx.compaNombre}</h2>
          <p className="compa-rol">{tx.compaRol}</p>
          <p className="compa-estado" aria-live="polite">
            {animo === "pensando" ? tx.pensando : animo === "escuchando" ? tx.escuchando : ""}
          </p>
        </div>
        <button className={`compa-senas${senas ? " activo" : ""}`} aria-pressed={senas} onClick={() => setSenas((x) => !x)}>
          {tx.senas}
        </button>
      </div>
      <div className="compa-voz">
        <div className="compa-voz-mudo">
          <Interruptor
            encendido={!mudo}
            etiqueta={tx.conVoz}
            alCambiar={(v) => {
              setMudo(!v);
              mudoRef.current = !v;
              // Lo que iba diciendo sigue con subtítulos, desde la frase donde iba
              const n = narracion.current;
              const seguir = n && !n.terminada && faseRef.current === "clase" && n.paso === pasoRef.current ? { ...n } : null;
              if (seguir) n!.porPregunta = true;
              speechSynthesis?.cancel();
              habla.current?.cancelar();
              if (seguir) setTimeout(() => continuarNarracion(seguir, false), 50);
            }}
          />
          <span>{mudo ? tx.soloLeer : tx.conVoz}</span>
        </div>
        {!mudo && (
          <select
            aria-label={tx.elegirVoz}
            value={eleccionVoz}
            onChange={(e) => {
              const v = e.target.value;
              setVocesElegidas((g) => ({ ...g, [idioma]: v }));
              speechSynthesis.cancel();
              habla.current?.cancelar();
              if (v.startsWith("natural:")) {
                const id = v.slice(8);
                if (naturalLista(id)) habla.current = hablarNatural(tx.pruebaVoz, id);
              } else {
                const sistema = listaVoces.find((x) => x.name === v);
                if (sistema) {
                  voz.current = sistema;
                  const u = new SpeechSynthesisUtterance(tx.pruebaVoz);
                  u.voice = sistema;
                  u.lang = sistema.lang;
                  speechSynthesis.speak(u);
                }
              }
            }}
          >
            <optgroup label={tx.vocesNaturales}>
              {VOCES_NATURALES[idioma].map((v) => (
                <option key={v.id} value={`natural:${v.id}`}>
                  {v.nombre}
                  {naturalId === v.id && progresoNatural !== null && progresoNatural < 1 ? ` (${tx.bajando} ${Math.round(progresoNatural * 100)}%)` : ""}
                </option>
              ))}
            </optgroup>
            {listaVoces.length > 0 && (
              <optgroup label={tx.vocesSistema}>
                {listaVoces.map((v) => (
                  <option key={v.name} value={v.name}>
                    {v.name.replace(/\s*\(.*\)\s*$/, "")} ({v.lang})
                  </option>
                ))}
              </optgroup>
            )}
          </select>
        )}
      </div>
      {/* Grande y abajo, para que se vea en el proyector mientras escucha */}
      {animo === "escuchando" && (
        <div className="escucha-flotante" aria-hidden>
          <i />
          <b>{tx.teEscucho}</b>
          <span>{parcial ? (parcial.length > 70 ? "…" + parcial.slice(-70) : parcial) : "…"}</span>
        </div>
      )}
      <div className="compa-voz compa-manos" title={tx.manosLibresDetalle}>
        <div className="compa-voz-mudo">
          <Interruptor
            encendido={manosLibres}
            etiqueta={tx.manosLibres}
            alCambiar={(v) => {
              setManosLibres(v);
              manosLibresRef.current = v;
              try {
                localStorage.setItem("probeta-manos-libres", v ? "1" : "0");
              } catch {}
              if (!v) return cancelarProgramado();
              // Si ya terminó de hablar, arranca desde aquí
              const n = narracion.current;
              if (faseRef.current === "clase" && (!n || n.terminada)) siguienteSolo(pasoRef.current);
              else if (faseRef.current === "lab" && prediccionRef.current && !oido.current) escucharPara(predecirConVoz);
            }}
          />
          <span>{tx.manosLibres}</span>
        </div>
        <small>{tx.manosLibresAyuda}</small>
      </div>
      {senas && (
        <div className="compa-camara">
          <CamaraLSM
            idioma={idiomaRef.current}
            activa={senas}
            alComando={alComandoSena}
            alPreguntaVoz={puedeEscuchar() ? () => escucharPara(null) : undefined}
            alDeletreo={(texto, terminado) => {
              setEscrito(texto);
              if (terminado) {
                setEscrito("");
                if (texto) decirAlCompa(texto);
              }
            }}
          />
        </div>
      )}
      <ol className="conversacion" aria-live="polite" ref={cajaConversacion}>
        {mensajes.map((m, i) => (
          <li key={i} className={`globo de-${m.de}`}>
            {m.texto}
          </li>
        ))}
        {prediccion && (
          <li className="prediccion">
            <p>{prediccion.pregunta}</p>
            <div className="prediccion-opciones">
              {prediccion.opciones.map((o) => (
                <button key={o} onClick={() => predecir(o)}>
                  {o}
                </button>
              ))}
            </div>
          </li>
        )}
      </ol>
      {error && <p className="error">{error}</p>}
      <form
        className="compa-entrada"
        onSubmit={(e) => {
          e.preventDefault();
          const t = escrito;
          setEscrito("");
          decirAlCompa(t);
        }}
      >
        <button
          type="button"
          className={`redondo microfono${animo === "escuchando" ? " activo" : ""}`}
          onClick={alternarEscucha}
          aria-pressed={animo === "escuchando"}
          aria-label={animo === "escuchando" ? tx.dejarDeEscuchar : tx.hablar}
          title={animo === "escuchando" ? tx.dejarDeEscuchar : tx.hablar}
        >
          <IconoMicrofono />
        </button>
        <input
          value={animo === "escuchando" ? parcial : escrito}
          readOnly={animo === "escuchando"}
          className={animo === "escuchando" ? "oyendo" : ""}
          onChange={(e) => setEscrito(e.target.value)}
          placeholder={animo === "escuchando" ? tx.escuchandoTe : tx.escribe}
          aria-label={tx.escribe}
        />
        <button type="submit" className="redondo" disabled={!escrito.trim()} aria-label={tx.enviar}>
          <IconoEnviar />
        </button>
      </form>
    </aside>
  );

  // Barra de la clase
  const barraClase = clase && (
    <nav className="barra-clase" aria-label={clase.titulo}>
      <div className="barra-clase-titulo">
        <b>{clase.titulo}</b>
        <span>{planCompleto ? tx.pasoDe(pasoClase + 1, clase.pasos.length) : tx.masPasos}</span>
      </div>
      <ol className="barra-clase-pasos">
        {clase.pasos.map((p, i) => (
          <li key={i} className={i === pasoClase ? "actual" : vistos.has(i) ? "visto" : ""}>
            <button onClick={() => irAPaso(i)} disabled={!vistos.has(i) && i !== pasoClase + 1} aria-current={i === pasoClase ? "step" : undefined} title={p.titulo}>
              <span className={`barra-tipo tipo-${p.tipo}`}>{tx.tipos[p.tipo]}</span>
              <span className="barra-nombre">{p.titulo}</span>
            </button>
          </li>
        ))}
      </ol>
      <div className="barra-clase-mover">
        <button className="control-boton" onClick={() => irAPaso(pasoClase - 1)} disabled={pasoClase === 0}>
          {tx.anterior}
        </button>
        {pasoClase < clase.pasos.length - 1 || !planCompleto ? (
          <button className="principal" onClick={() => irAPaso(pasoClase + 1)} disabled={pasoClase >= clase.pasos.length - 1}>
            {tx.siguiente}
          </button>
        ) : (
          <button className="principal" onClick={volver}>
            {tx.terminar}
          </button>
        )}
      </div>
    </nav>
  );

  const cabecera = (
    <header className="cabecera">
      <button className="marca" onClick={volver} aria-label="Probeta">
        <Mascota animo="quieta" tamano={22} />
        Probeta
      </button>
      {clase ? <h1 className="cabecera-titulo">{clase.titulo}</h1> : fase === "lab" && sim && <h1 className="cabecera-titulo">{sim.titulo}</h1>}
      {fase === "inicio" && (
        <div className="idiomas" role="group" aria-label={idioma === "en" ? "Language" : "Idioma"}>
          {(["es", "en"] as Idioma[]).map((i) => (
            <button key={i} className={i === idioma ? "elegido" : ""} aria-pressed={i === idioma} onClick={() => {
                setIdioma(i);
                try {
                  localStorage.setItem("probeta-idioma", i);
                } catch {}
              }}>
              {i === "es" ? "Español" : "English"}
            </button>
          ))}
        </div>
      )}
    </header>
  );

  if (fase === "inicio") {
    return (
      <main className="pagina inicio">
        {cabecera}
        <section className="portada">
          <div className="portada-texto">
            <h1>{tx.lema}</h1>
            <form
              className="portada-tema"
              onSubmit={(e) => {
                e.preventDefault();
                empezarClase(tema);
              }}
            >
              <label htmlFor="tema">{tx.pregunta}</label>
              <input id="tema" className="portada-campo" value={tema} onChange={(e) => setTema(e.target.value)} placeholder={tx.ejemploTema} autoComplete="off" autoFocus />
              <div className="portada-botones">
                <button className="principal" type="submit" disabled={!tema.trim() && !foto}>
                  {tx.empezarClase}
                </button>
                <button type="button" className="control-boton" disabled={!tema.trim()} onClick={() => armar(tema)}>
                  {tx.soloLab}
                </button>
                <label className="control-boton portada-foto">
                  {tx.foto}
                  <input
                    type="file"
                    accept="image/*"
                    capture="environment"
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.target.value = "";
                      if (!f) return;
                      // Un archivo que no es imagen o viene dañado avisa en vez de no hacer nada
                      try {
                        setError("");
                        setFoto(await achicarFoto(f));
                      } catch {
                        setError(tx.fotoMala);
                      }
                    }}
                  />
                </label>
              </div>
              {foto && (
                <div className="portada-vista">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img src={foto} alt="" />
                  <p>{tx.fotoLista}</p>
                  <button type="button" className="texto-boton" onClick={() => setFoto(null)}>
                    {tx.quitarFoto}
                  </button>
                </div>
              )}
            </form>
            {error && <p className="error">{error}</p>}
            <p className="portada-explica">{tx.explicacion}</p>
            <Link href="/aprender" className="texto-boton portada-lsm">
              {tx.aprenderLSM}
            </Link>
          </div>
          <div className="portada-demos">
            <h2>{tx.oAbre}</h2>
            <ol>
              {demos[idioma].map((d) => (
                <li key={d.id}>
                  <button onClick={() => abrirDemo(d.id)}>
                    <b>{d.titulo}</b>
                    <span>{d.resumen}</span>
                  </button>
                </li>
              ))}
            </ol>
          </div>
        </section>
      </main>
    );
  }

  if (fase === "planeando") {
    const pasos = (planVivo?.pasos ?? []).filter((p) => p.titulo);
    return (
      <main className="pagina planeando">
        {cabecera}
        <section className="plan">
          <Mascota animo="preparando" tamano={84} nivel={Math.min(1, 0.15 + pasos.length / 7)} />
          <h1>{planVivo?.titulo || tx.preparando}</h1>
          {planVivo?.resumen ? <p className="plan-resumen">{planVivo.resumen}</p> : segundosEspera > 0 && <p className="plan-resumen">{tx.pensandoSeg(segundosEspera)}</p>}
          <ol className="plan-pasos">
            {pasos.map((p, i) => (
              <li key={i}>
                <span className={`barra-tipo tipo-${p.tipo}`}>{tx.tipos[p.tipo]}</span>
                <b>{p.titulo}</b>
              </li>
            ))}
          </ol>
        </section>
      </main>
    );
  }

  if (fase === "clase" && clase) {
    const p = clase.pasos[pasoClase];
    return (
      <main className="pagina clase">
        {cabecera}
        {barraClase}
        <section className="mesa">
          <div className="mesa-hoja">
            {subtitulo && (
              <p className="subtitulo" aria-hidden>
                <b>{tx.compaNombre}:</b> {subtitulo}
              </p>
            )}
            {p?.tipo === "explicar" && <Hoja key={pasoClase} paso={p} avance={avanceHoja} />}
            {p?.tipo === "pregunta" && (
              <Pregunta
                key={pasoClase}
                paso={p}
                idioma={idiomaRef.current}
                alResponder={(o) => responderPregunta(p, o)}
                porVoz={respuestaVoz}
                inicial={respuestasClase.current.get(pasoClase) ?? null}
                alLaboratorio={(o) =>
                  armarExtra.current(
                    idiomaRef.current === "en"
                      ? `An experiment that shows why this idea is wrong: "${o.texto}" (question: ${p.pregunta}). ${o.explicacion}`
                      : `Un experimento que muestre por qué esta idea está equivocada: "${o.texto}" (pregunta: ${p.pregunta}). ${o.explicacion}`,
                  )
                }
              />
            )}
            {p?.tipo === "ordenar" && (
              <Ordenar
                key={pasoClase}
                paso={p}
                idioma={idiomaRef.current}
                alRevisar={(fuera, orden) => {
                  agregar({ de: "alumno", texto: orden.join(" → ") });
                  compa(fuera ? `El alumno ordenó así: ${orden.join(" → ")}. Hay ${fuera} fuera de lugar. Dale una pista sobre el primero que está mal, sin dar todo el orden.` : `El alumno ordenó todo bien: ${orden.join(" → ")}. Felicítalo en una frase y dile por qué ese orden importa.`);
                }}
              />
            )}
          </div>
          {panelCompa}
        </section>
      </main>
    );
  }

  if (fase === "armando") {
    return (
      <main className="pagina armando">
        {cabecera}
        {barraClase}
        <section className="armado">
          <div className="armado-estado">
            <Mascota animo={falloFinal ? "quieta" : paso === "corregir" ? "corrigiendo" : paso === "listo" ? "feliz" : "pensando"} tamano={70} />
            <ol className="armado-pasos" aria-live="polite">
              {bitacora.map((r, i) => (
                <li key={i} className={r.estado}>
                  {r.otraVez ? tx.pasos.probarOtraVez : tx.pasos[r.paso]}
                  {r.paso === "escribir" && (codigoVivo || segundosEspera > 0) && (
                    <span className="armado-cuenta">
                      {" "}
                      ({codigoVivo ? `${lineasCodigo.length} ${lineasCodigo.length === 1 ? tx.linea : tx.lineas}` : tx.pensandoSeg(segundosEspera)})
                    </span>
                  )}
                  {r.paso === "comprobar" && i === bitacora.findLastIndex((x) => x.paso === "comprobar") && comprobacion && (
                    <ListaPruebas lista={comprobacion} idioma={idioma} />
                  )}
                  {/* Qué falló y qué se corrigió, junto al paso de corregir */}
                  {r.paso === "corregir" && i === bitacora.findLastIndex((x) => x.paso === "corregir") && detalle && <p className="armado-detalle">{detalle}</p>}
                </li>
              ))}
            </ol>
            {error && <p className="error">{error}</p>}
            {falloFinal && (
              <div className="armado-fallo">
                {!error && <p>{tx.falloFinal}</p>}
                {simPendiente && (
                  <button className="principal" onClick={() => empezarLab(simPendiente, comprobacion)}>
                    {tx.abrirIgual}
                  </button>
                )}
                <button className={simPendiente ? "" : "principal"} onClick={otraVez}>
                  {tx.otraVez}
                </button>
                <button onClick={volver}>{tx.nuevo}</button>
              </div>
            )}
          </div>
          <div className="armado-trabajo">
            <pre className={`codigo${paso === "escribir" && codigoVivo ? " escribiendo" : ""}`} ref={cajaCodigo} aria-label={tx.codigoEtiqueta}>
              {codigoVivo ? (
                lineasCodigo.map((l, i) => (
                  <span key={i} className={`codigo-linea${lineaMala === i + 1 ? " mala" : lineasNuevas.has(i + 1) ? " nueva" : ""}`}>
                    <i>{i + 1}</i>
                    <span className="codigo-texto" style={{ "--s": l.length - l.trimStart().length } as React.CSSProperties}>
                      {l}
                    </span>
                  </span>
                ))
              ) : (
                <span className="codigo-linea codigo-espera">
                  <i>1</i>
                  <span className="codigo-texto">
                    {tx.codigoEspera}
                    {segundosEspera > 0 && ` (${segundosEspera} s)`}
                  </span>
                </span>
              )}
            </pre>
            {!(sim && paso !== "escribir") && (
              <div className="armado-vista vacia" aria-hidden>
                <Mascota animo="pensando" tamano={48} />
                <p>{tx.aquiAparece}</p>
              </div>
            )}
            {sim && paso !== "escribir" && (
              <div className="armado-vista">
                <Sandbox key={intento} ref={control} codigo={sim.codigo} titulo={sim.titulo} alListo={alListo} alEstado={alEstado} alError={alError} />
              </div>
            )}
          </div>
        </section>
      </main>
    );
  }

  // Laboratorio
  return (
    <main className="pagina lab">
      {cabecera}
      {barraClase}
      <section className="mesa">
        <div className="mesa-principal">
          {simPrueba && (
            <SandboxOculto
              key={`prueba-${intento}`}
              ref={controlOculto}
              codigo={simPrueba.codigo}
              alListo={async () => {
                const c = await comprobar(simPrueba, controlOculto.current);
                setComprobacion(c);
                setSimPrueba(null);
              }}
            />
          )}
          <div className="instrumento" ref={refInstrumento}>
            {subtitulo && (
              <p className="subtitulo" aria-hidden>
                <b>{tx.compaNombre}:</b> {subtitulo}
              </p>
            )}
            {sim && <Sandbox key={`lab-${intento}`} ref={control} codigo={sim.codigo} titulo={sim.titulo} alListo={alListo} alEstado={alEstado} alError={alError} />}
          </div>
          <div className="tablero">
            <div className="reproduccion">
              {defs?.inicio.esperar && (esperandoLanzar || terminada) ? (
                <button className="principal lanzar" onClick={() => control.current?.reproducir()}>
                  {defs.inicio.texto || tx.lanzar}
                </button>
              ) : corriendo ? (
                <button className="redondo" onClick={() => control.current?.pausar()} aria-label={tx.pausar} title={tx.pausar}>
                  <IconoPausa />
                </button>
              ) : (
                <button className="redondo" onClick={() => control.current?.reproducir()} aria-label={tx.reproducir} title={tx.reproducir}>
                  <IconoSeguir />
                </button>
              )}
              <button className="redondo" onClick={() => control.current?.reiniciar()} aria-label={tx.reiniciar} title={tx.reiniciar}>
                <IconoRepetir />
              </button>
              <label className="velocidad">
                {tx.velocidad}
                <select
                  value={velocidad}
                  onChange={(e) => {
                    const v = Number(e.target.value);
                    setVelocidad(v);
                    control.current?.velocidad(v);
                  }}
                >
                  {[0.25, 0.5, 1, 2, 4].map((v) => (
                    <option key={v} value={v}>
                      {v}×
                    </option>
                  ))}
                </select>
              </label>
            </div>
            {defs && (
              <Controles
                parametros={defs.parametros}
                botones={defs.botones}
                valores={valores}
                moviendo={moviendo}
                idioma={idioma}
                ideal={modoIdeal}
                alIdeal={cambiarIdeal}
                alCambiar={fijarAlumno}
                alBoton={(id) => control.current?.boton(id)}
              />
            )}
          </div>
          {defs && (
            <div className="lecturas">
              <div className="medidores" style={{ "--columnas": columnasDe(defs.medidores.length) } as React.CSSProperties}>
                {defs.medidores.map((m) => (
                  <div key={m.id} className="medidor">
                    <span>{m.nombre}</span>
                    <b>
                      {medidas[m.id] == null ? "—" : Number(medidas[m.id]).toFixed(m.decimales)}
                      <small> {m.unidad}</small>
                    </b>
                  </div>
                ))}
              </div>
              <div className="graficas">
                {defs.graficas.map((g) => (
                  <div key={`${intento}-${g.id}`} className="grafica-con-sonido">
                    <Grafica def={g} puntos={graficas.current.get(g.id) ?? []} version={versionGraficas} />
                    <Escuchar def={g} puntos={graficas.current.get(g.id) ?? []} version={versionGraficas} idioma={idiomaRef.current} />
                  </div>
                ))}
              </div>
              <div className="describir">
                <button className="control-boton" onClick={describir} disabled={describiendo}>
                  {describiendo ? tx.describiendo : tx.describir}
                </button>
                <p aria-live="assertive" className="describir-texto">
                  {descripcion}
                </p>
              </div>
            </div>
          )}
          {defs && (
            <Tabla
              defs={defs}
              filas={filas}
              idioma={idiomaRef.current}
              alAnotar={() => estado.current && anotarFila(estado.current)}
              hayDatos={!esperandoLanzar && Object.values(medidas).some((v) => v != null)}
              alBorrar={(n) => setFilas((fs) => fs.filter((f) => f.n !== n))}
              alLimpiar={() => setFilas([])}
            />
          )}
          {sim && (
            <div className="cuaderno">
              {sim.experimentos.length > 0 && (
                <section>
                  <h2>{tx.experimentos}</h2>
                  <ol className="experimentos">
                    {sim.experimentos.map((e, i) => (
                      <li key={i}>
                        <div>
                          <b>{e.titulo}</b>
                          <span>{e.pregunta}</span>
                        </div>
                        <button onClick={() => hacerExperimento(e)} disabled={experimentoActivo !== null} aria-busy={experimentoActivo === e.titulo}>
                          {experimentoActivo === e.titulo ? tx.armandoExperimento : tx.hacer}
                        </button>
                      </li>
                    ))}
                  </ol>
                </section>
              )}
              <section className="comprobado">
                <h2>{tx.comprobado}</h2>
                {comprobacion?.some((c) => !c.ok) && <p className="aviso">{tx.avisoCiencia}</p>}
                {comprobacion ? (
                  comprobacion.length ? <ListaPruebas lista={comprobacion} idioma={idiomaRef.current} /> : <p>{tx.sinPruebas}</p>
                ) : (
                  <p>{tx.comprobando}</p>
                )}
              </section>
              <section>
                <h2>{tx.conceptos}</h2>
                <ul className="conceptos">
                  {sim.conceptos.map((c, i) => (
                    <li key={i}>{c}</li>
                  ))}
                </ul>
                <button className="texto-boton" onClick={() => setVerCodigo((v) => !v)}>
                  {verCodigo ? tx.ocultarCodigo : tx.codigo}
                </button>
              </section>
              {verCodigo && (
                <pre className="codigo codigo-completo">
                  {sim.codigo.split("\n").map((l, i) => (
                    <span key={i} className="codigo-linea">
                      <i>{i + 1}</i>
                      <span className="codigo-texto" style={{ "--s": l.length - l.trimStart().length } as React.CSSProperties}>
                        {l}
                      </span>
                    </span>
                  ))}
                </pre>
              )}
            </div>
          )}
        </div>

        {panelCompa}
      </section>
    </main>
  );
}
