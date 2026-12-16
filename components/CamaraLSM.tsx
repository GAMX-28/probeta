"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { cargarDataset, type ComandoLSM, type Dataset } from "@/lib/manos/dataset";
import { obtenerDetector } from "@/lib/manos/detector";
import { LectorLSM, type EventoLSM, type LecturaLSM, type ModoLSM } from "@/lib/manos/lector";
import { CONEXIONES, type Punto } from "@/lib/manos/normalizar";
import { LETRAS_POR_REGLAS } from "@/lib/manos/reglas";
import { FORMAS, manoDe } from "@/lib/manos/sintetica";
import type { Idioma } from "@/lib/tipos";
import s from "./CamaraLSM.module.css";

export type { ComandoLSM } from "@/lib/manos/dataset";

// Señas con la cámara (LSM): comandos y deletreo, todo local

const T = {
  es: {
    titulo: "Señas (LSM)",
    cargando: "Prendiendo la cámara…",
    sinPermiso: "Da permiso de cámara para usar señas.",
    error: "No se pudo cargar el detector de manos.",
    ponMano: "Pon tu mano frente a la cámara",
    ve: "Veo",
    deletreando: "Tu pregunta",
    ayudaDeletreo: "Pulgar arriba envía, pulgar abajo borra, bajar la mano un momento pone un espacio.",
    enviar: "Enviar",
    borrar: "Borrar",
    cancelar: "Cancelar",
    lista: "Señas que entiendo",
    letras: "Letras del alfabeto manual",
    grabadas: "También uso las señas que grabaste.",
    faltan: "Para el abecedario completo y señas con movimiento, grábalas en /senas.",
    privacidad: "El video no sale de tu computadora.",
    pista: "Índice arriba para deletrear una pregunta.",
    pistaVoz: "Índice arriba y di tu pregunta en voz alta.",
    indiceComo: "Índice arriba",
    enVoz: "En voz alta",
    deletrear: "Deletreando",
    teEscucho: "Te escucho",
    pistaDeletreo: (l: string) => `Por ahora lee ${l}. Las demás, escríbelas en el chat.`,
    verSenas: "Ver señas",
    cerrar: "Cerrar",
    gestos: {
      PULGAR_ARRIBA: "Pulgar arriba",
      PALMA: "Mano abierta",
      V: "Dos dedos (V)",
      PULGAR_ABAJO: "Pulgar abajo",
      Y: "Pulgar y meñique (Y)",
      INDICE: "Índice arriba",
    } as Record<string, string>,
    acciones: {
      seguir: "Seguir o lanzar",
      pausa: "Pausa",
      repetir: "Repetir",
      no_entiendo: "No entiendo",
      ejemplo: "Otro ejemplo",
      preguntar: "Hacer una pregunta",
      enviar: "Enviar",
      borrar: "Borrar letra",
      espacio: "Espacio",
    } as Record<string, string>,
  },
  en: {
    titulo: "Sign language (LSM)",
    cargando: "Turning on the camera…",
    sinPermiso: "Allow camera access to use signs.",
    error: "The hand detector couldn't load.",
    ponMano: "Hold your hand in front of the camera",
    ve: "I see",
    deletreando: "Your question",
    ayudaDeletreo: "Thumb up sends, thumb down deletes, lowering your hand for a moment adds a space.",
    enviar: "Send",
    borrar: "Delete",
    cancelar: "Cancel",
    lista: "Signs I understand",
    letras: "Manual alphabet letters",
    grabadas: "I also use the signs you recorded.",
    faltan: "For the full alphabet and signs with movement, record them at /senas.",
    privacidad: "The video never leaves your computer.",
    pista: "Index up to spell a question.",
    pistaVoz: "Index up, then say your question out loud.",
    indiceComo: "Index up",
    enVoz: "Out loud",
    deletrear: "Spell it",
    teEscucho: "Listening",
    pistaDeletreo: (l: string) => `For now it reads ${l}. Type any other letter in the chat.`,
    verSenas: "Show signs",
    cerrar: "Close",
    gestos: {
      PULGAR_ARRIBA: "Thumb up",
      PALMA: "Open hand",
      V: "Two fingers (V)",
      PULGAR_ABAJO: "Thumb down",
      Y: "Thumb and pinky (Y)",
      INDICE: "Index up",
    } as Record<string, string>,
    acciones: {
      seguir: "Continue or launch",
      pausa: "Pause",
      repetir: "Repeat",
      no_entiendo: "I don't understand",
      ejemplo: "Another example",
      preguntar: "Ask a question",
      enviar: "Send",
      borrar: "Delete letter",
      espacio: "Space",
    } as Record<string, string>,
  },
};

const GESTOS_COMANDO: [string, string][] = [
  ["PULGAR_ARRIBA", "seguir"],
  ["PALMA", "pausa"],
  ["V", "repetir"],
  ["PULGAR_ABAJO", "no_entiendo"],
  ["Y", "ejemplo"],
  ["INDICE", "preguntar"],
];

type Props = {
  idioma: Idioma;
  activa: boolean;
  alComando: (c: ComandoLSM) => void;
  // Si existe, el índice arriba abre el micrófono en vez del deletreo
  alPreguntaVoz?: () => void;
  // Texto deletreado; terminado al enviar o cancelar
  alDeletreo: (texto: string, terminado: boolean) => void;
};

export default function CamaraLSM({ idioma, activa, alComando, alPreguntaVoz, alDeletreo }: Props) {
  const tx = T[idioma];
  const [dataset, setDataset] = useState<Dataset | null>(null);
  const lector = useMemo(() => new LectorLSM(dataset), [dataset]);
  const [modo, setModo] = useState<ModoLSM>("comandos");
  const [texto, setTexto] = useState("");
  const [lectura, setLectura] = useState<LecturaLSM | null>(null);
  const [aviso, setAviso] = useState<{ texto: string; n: number } | null>(null);
  const [verLista, setVerLista] = useState(false);
  const ultimaLectura = useRef(0);

  const avisos = useRef({ alComando, alDeletreo, alPreguntaVoz });
  avisos.current = { alComando, alDeletreo, alPreguntaVoz };
  // Qué hace el índice arriba: preguntar en voz alta o deletrear
  const [indice, setIndice] = useState<"voz" | "deletreo">("voz");
  const indiceRef = useRef(indice);
  indiceRef.current = alPreguntaVoz ? indice : "deletreo";
  useEffect(() => {
    try {
      if (localStorage.getItem("probeta-indice") === "deletreo") setIndice("deletreo");
    } catch {}
  }, []);
  const elegirIndice = (v: "voz" | "deletreo") => {
    setIndice(v);
    try {
      localStorage.setItem("probeta-indice", v);
    } catch {}
  };
  const textoRef = useRef("");
  textoRef.current = texto;

  useEffect(() => {
    cargarDataset().then(setDataset).catch(() => {});
  }, []);

  useEffect(() => {
    lector.cambiarModo(modo);
  }, [lector, modo]);

  const avisar = (t: string) => setAviso((a) => ({ texto: t, n: (a?.n ?? 0) + 1 }));

  const cambiarTexto = (nuevo: string, terminado = false) => {
    setTexto(terminado ? "" : nuevo);
    avisos.current.alDeletreo(nuevo, terminado);
  };

  const terminarDeletreo = (enviar: boolean) => {
    const final = enviar ? textoRef.current.trim() : "";
    cambiarTexto(final, true);
    setModo("comandos");
  };

  const alEvento = useCallback(
    (e: EventoLSM) => {
      if (e.tipo === "letra") {
        avisar(e.letra);
        cambiarTexto(textoRef.current + e.letra);
        return;
      }
      avisar(tx.acciones[e.accion] ?? e.accion);
      switch (e.accion) {
        case "preguntar":
          if (indiceRef.current === "voz" && avisos.current.alPreguntaVoz) {
            avisar(tx.teEscucho);
            avisos.current.alPreguntaVoz();
            break;
          }
          setModo("deletreo");
          cambiarTexto("");
          break;
        case "espacio":
          if (textoRef.current && !textoRef.current.endsWith(" ")) cambiarTexto(textoRef.current + " ");
          break;
        case "borrar":
          cambiarTexto(textoRef.current.slice(0, -1));
          break;
        case "enviar":
          terminarDeletreo(true);
          break;
        default:
          avisos.current.alComando(e.accion);
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [tx],
  );

  const alCuadro = useCallback(
    (puntos: Punto[] | null, izquierda: boolean, aspecto: number, t: number) => {
      const r = lector.alimentar(puntos, izquierda, aspecto, t);
      if (r.evento) alEvento(r.evento);
      if (t - ultimaLectura.current > 90 || r.evento) {
        ultimaLectura.current = t;
        setLectura(r.lectura);
      }
      return r.lectura.progreso;
    },
    [lector, alEvento],
  );

  useEffect(() => {
    if (!aviso) return;
    const id = setTimeout(() => setAviso(null), 1300);
    return () => clearTimeout(id);
  }, [aviso]);

  if (!activa) return null;

  const nombreLectura = (l: LecturaLSM | null) => {
    if (!l?.etiqueta) return null;
    if (modo === "comandos") {
      const accion = GESTOS_COMANDO.find(([g]) => g === l.etiqueta)?.[1];
      return accion ? `${tx.gestos[l.etiqueta] ?? l.etiqueta}: ${tx.acciones[accion].toLowerCase()}` : l.etiqueta;
    }
    if (l.etiqueta === "PULGAR_ARRIBA") return tx.acciones.enviar;
    if (l.etiqueta === "PULGAR_ABAJO") return tx.acciones.borrar;
    return l.etiqueta;
  };
  const leyendo = nombreLectura(lectura);

  return (
    <section className={s.caja} aria-label={tx.titulo}>
      <div className={s.encabezado}>
        <h2>{tx.titulo}</h2>
        <button type="button" className={s.verSenas} aria-expanded={verLista} onClick={() => setVerLista((v) => !v)}>
          {verLista ? tx.cerrar : tx.verSenas}
        </button>
      </div>

      <div className={s.video}>
        <CamaraManos idioma={idioma} alCuadro={alCuadro} />
        {/* Lo que ve y cuánto falta para aceptarlo, encima del video */}
        <div className={s.lectura} aria-hidden>
          {lectura?.mano ? leyendo ? <b>{leyendo}</b> : <span>{tx.ve}…</span> : <span>{tx.ponMano}</span>}
        </div>
        <span className={s.progreso} aria-hidden style={{ width: `${Math.round((lectura?.mano && leyendo ? lectura.progreso : 0) * 100)}%` }} />
        {aviso && (
          <div key={aviso.n} className={s.aviso}>
            {aviso.texto}
          </div>
        )}
        {verLista && (
          <div className={s.lista}>
            {modo === "comandos" ? (
              <ul className={s.gestos}>
                {GESTOS_COMANDO.map(([g, a]) => (
                  <li key={g} title={tx.gestos[g]}>
                    <MiniMano forma={g} />
                    <span>{tx.acciones[a]}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <ul className={s.letras}>
                {LETRAS_POR_REGLAS.map((l) => (
                  <li key={l}>
                    <MiniMano forma={l} />
                    <b>{l}</b>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </div>

      <p className={s.pista}>
        {modo === "comandos" ? (indiceRef.current === "voz" ? tx.pistaVoz : tx.pista) : tx.pistaDeletreo(LETRAS_POR_REGLAS.join(" "))} {tx.privacidad}
      </p>

      {modo === "comandos" && alPreguntaVoz && (
        <div className={s.indice} role="radiogroup" aria-label={tx.indiceComo}>
          <span>{tx.indiceComo}</span>
          <button role="radio" aria-checked={indice === "voz"} onClick={() => elegirIndice("voz")}>
            {tx.enVoz}
          </button>
          <button role="radio" aria-checked={indice === "deletreo"} onClick={() => elegirIndice("deletreo")}>
            {tx.deletrear}
          </button>
        </div>
      )}

      {/* Lector de pantalla */}
      <p className={s.soloLector} aria-live="polite">
        {aviso?.texto}
      </p>

      {modo === "deletreo" && (
        <div className={s.deletreo}>
          <span className={s.etiquetaDeletreo}>{tx.deletreando}</span>
          <div className={s.texto}>
            {texto || " "}
            <i className={s.cursor} />
          </div>
          <p className={s.ayuda}>{tx.ayudaDeletreo}</p>
          <div className={s.botones}>
            <button className={s.principal} onClick={() => terminarDeletreo(true)} disabled={!texto.trim()}>
              {tx.enviar}
            </button>
            <button onClick={() => cambiarTexto(texto.slice(0, -1))} disabled={!texto}>
              {tx.borrar}
            </button>
            <button onClick={() => terminarDeletreo(false)}>{tx.cancelar}</button>
          </div>
        </div>
      )}
    </section>
  );
}

// Cámara con la mano dibujada

type PropsCamara = {
  idioma: Idioma;
  // Cada cuadro; puede regresar el avance (0 a 1)
  alCuadro: (puntos: Punto[] | null, izquierda: boolean, aspecto: number, t: number) => number | void;
};

// Cámara en espejo con la mano encima
export function CamaraManos({ idioma, alCuadro }: PropsCamara) {
  const tx = T[idioma];
  const video = useRef<HTMLVideoElement>(null);
  const lienzo = useRef<HTMLCanvasElement>(null);
  const [estado, setEstado] = useState<"cargando" | "lista" | "sin-permiso" | "error">("cargando");
  const aviso = useRef(alCuadro);
  aviso.current = alCuadro;

  useEffect(() => {
    let vivo = true;
    let cuadro = 0;
    let flujo: MediaStream | null = null;
    let ultimoTiempo = -1;

    (async () => {
      try {
        flujo = await navigator.mediaDevices.getUserMedia({ video: { width: 640, height: 480, facingMode: "user" }, audio: false });
      } catch {
        if (vivo) setEstado("sin-permiso");
        return;
      }
      const v = video.current;
      if (!vivo || !v) return flujo.getTracks().forEach((t) => t.stop());
      v.srcObject = flujo;
      await v.play().catch(() => {});

      let detector: Awaited<ReturnType<typeof obtenerDetector>>;
      try {
        detector = await obtenerDetector();
      } catch {
        if (vivo) setEstado("error");
        return;
      }
      if (!vivo) return;
      setEstado("lista");

      const bucle = () => {
        if (!vivo) return;
        cuadro = requestAnimationFrame(bucle);
        if (v.readyState < 2 || v.currentTime === ultimoTiempo) return;
        ultimoTiempo = v.currentTime;
        const ahora = performance.now();
        let r;
        try {
          r = detector.detectForVideo(v, ahora);
        } catch {
          return;
        }
        const puntos = r.landmarks?.[0] as Punto[] | undefined;
        // MediaPipe supone imagen en espejo
        const izquierda = r.handedness?.[0]?.[0]?.categoryName === "Left";
        const aspecto = v.videoWidth && v.videoHeight ? v.videoWidth / v.videoHeight : 4 / 3;
        const progreso = aviso.current(puntos ?? null, izquierda, aspecto, ahora) ?? 0;
        const c = lienzo.current;
        const ctx = c?.getContext("2d");
        if (c && ctx) {
          if (c.width !== v.videoWidth && v.videoWidth) {
            c.width = v.videoWidth;
            c.height = v.videoHeight;
          }
          dibujarMano(ctx, c.width, c.height, puntos, progreso);
        }
      };
      bucle();
    })();

    return () => {
      vivo = false;
      cancelAnimationFrame(cuadro);
      flujo?.getTracks().forEach((t) => t.stop());
    };
  }, []);

  return (
    <div className={s.camara}>
      <video ref={video} playsInline muted />
      <canvas ref={lienzo} width={640} height={480} />
      {estado !== "lista" && (
        <div className={s.estado}>
          {estado === "cargando" && tx.cargando}
          {estado === "sin-permiso" && tx.sinPermiso}
          {estado === "error" && tx.error}
        </div>
      )}
    </div>
  );
}

function dibujarMano(ctx: CanvasRenderingContext2D, w: number, h: number, puntos: Punto[] | undefined, progreso: number) {
  ctx.clearRect(0, 0, w, h);
  if (!puntos) return;
  ctx.lineCap = "round";
  ctx.lineJoin = "round";
  // Amarillo con contorno, verde al aceptar
  for (const [ancho, color] of [
    [9, "rgba(20, 38, 47, 0.75)"],
    [5, progreso >= 1 ? "#4ade80" : "#fde047"],
  ] as const) {
    ctx.lineWidth = ancho;
    ctx.strokeStyle = color;
    ctx.beginPath();
    for (const [a, b] of CONEXIONES) {
      ctx.moveTo(puntos[a].x * w, puntos[a].y * h);
      ctx.lineTo(puntos[b].x * w, puntos[b].y * h);
    }
    ctx.stroke();
  }
  ctx.fillStyle = "#ffffff";
  ctx.strokeStyle = "#14262f";
  ctx.lineWidth = 2;
  for (const p of puntos) {
    ctx.beginPath();
    ctx.arc(p.x * w, p.y * h, 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
}

// Íconos de cada seña
const cacheIconos = new Map<string, string>();

// Ícono de la forma de la mano
function MiniMano({ forma }: { forma: string }) {
  let d = cacheIconos.get(forma);
  if (d === undefined) {
    const f = FORMAS[forma];
    if (!f) d = "";
    else {
      const p = manoDe(f);
      const xs = p.map((q) => q[0]);
      const ys = p.map((q) => q[1]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const k = 28 / Math.max(x1 - x0, y1 - y0);
      const ox = 17 - ((x0 + x1) / 2) * k;
      const oy = 17 - ((y0 + y1) / 2) * k;
      d = CONEXIONES.map(([a, b]) => `M${(p[a][0] * k + ox).toFixed(1)} ${(p[a][1] * k + oy).toFixed(1)}L${(p[b][0] * k + ox).toFixed(1)} ${(p[b][1] * k + oy).toFixed(1)}`).join("");
    }
    cacheIconos.set(forma, d);
  }
  return (
    <svg className={s.mini} viewBox="0 0 34 34" aria-hidden>
      <path d={d} />
    </svg>
  );
}
