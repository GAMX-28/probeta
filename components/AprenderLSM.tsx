"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { CamaraManos } from "./CamaraLSM";
import Mascota, { type AnimoMascota } from "./Mascota";
import { GESTOS, LECCIONES, PALABRAS, REFERENCIA, SENAS, TEXTOS, claveDe, objetivosDe, type Leccion, type TipoLeccion } from "@/lib/manos/lecciones";
import { CONEXIONES, type Punto } from "@/lib/manos/normalizar";
import { mejorDe, puntajesGestos, puntajesLetras, rasgosDe, type Puntajes } from "@/lib/manos/reglas";
import { FORMAS, manoDe } from "@/lib/manos/sintetica";
import type { Idioma } from "@/lib/tipos";
import s from "./AprenderLSM.module.css";

// Aprender LSM: tarjetas con la mano de ejemplo y la cámara revisando

const SUAVIZADO = 0.45; // peso del cuadro nuevo
const MINIMA = 0.5; // para empezar a contar
const SOSTENIDA = 0.4; // ya contando, aguanta un poco menos
const MARGEN = 0.08;
const MARGEN_SOSTENIDO = 0.03;
const SOSTENER_MS = 600;
const GRACIA_MS = 200;
const PAUSA_EXITO_MS = 1200;
const GUARDADO = "probeta-lsm";

type Lectura = { mano: boolean; vista: string | null; confVista: number; cercania: number; progreso: number };
const SIN_LECTURA: Lectura = { mano: false, vista: null, confVista: 0, cercania: 0, progreso: 0 };

type Estado = "practicando" | "exito" | "fin";

function leerIdioma(): Idioma {
  try {
    return localStorage.getItem("probeta-idioma") === "es" ? "es" : "en";
  } catch {
    return "en";
  }
}

function leerLogradas(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(GUARDADO) || "{}");
    return new Set(Array.isArray(v.logradas) ? v.logradas : []);
  } catch {
    return new Set();
  }
}

// Nombre corto de lo que ve la cámara
const nombreDe = (etiqueta: string, tipo: TipoLeccion, idioma: Idioma) => (tipo === "gestos" ? (GESTOS[etiqueta]?.nombre[idioma] ?? etiqueta) : etiqueta);

export default function AprenderLSM() {
  const [idioma, setIdioma] = useState<Idioma>(leerIdioma);
  const tx = TEXTOS[idioma];
  const [leccionId, setLeccionId] = useState(LECCIONES[0].id);
  const leccion = LECCIONES.find((l) => l.id === leccionId) ?? LECCIONES[0];
  const objetivos = useMemo(() => objetivosDe(leccion, idioma), [leccion, idioma]);
  // Empieza en la primera seña que falte
  const [indice, setIndice] = useState(() => {
    const hechas = leerLogradas();
    const i = objetivosDe(LECCIONES[0], "en").findIndex((o) => !hechas.has(claveDe(LECCIONES[0].tipo, o, "en")));
    return Math.max(0, i);
  });
  const [letra, setLetra] = useState(0); // en palabras
  const [estado, setEstado] = useState<Estado>("practicando");
  const [camara, setCamara] = useState(false);
  const [lista, setLista] = useState(false); // ya llegan cuadros del detector
  const [logradas, setLogradas] = useState<Set<string>>(leerLogradas);
  const [lectura, setLectura] = useState<Lectura>(SIN_LECTURA);
  const [anuncio, setAnuncio] = useState("");

  const objetivo = objetivos[Math.min(indice, objetivos.length - 1)] ?? "";
  const meta = leccion.tipo === "palabras" ? (objetivo[letra] ?? "") : objetivo;
  const tipoTabla: TipoLeccion = leccion.tipo === "gestos" ? "gestos" : "letras";

  useEffect(() => {
    document.documentElement.lang = idioma;
    document.title = `${tx.titulo}, Probeta`;
  }, [idioma, tx.titulo]);

  const cambiarIdioma = (i: Idioma) => {
    setIdioma(i);
    try {
      localStorage.setItem("probeta-idioma", i);
    } catch {}
    if (leccion.tipo === "palabras") irA(0);
  };

  const guardar = (nuevas: Set<string>) => {
    setLogradas(nuevas);
    try {
      localStorage.setItem(GUARDADO, JSON.stringify({ logradas: [...nuevas] }));
    } catch {}
  };

  // Lo que la cámara busca ahorita, en refs para el bucle de cuadros
  const busca = useRef({ tipo: tipoTabla, meta, activo: false, soltar: "" });
  const conteo = useRef({ suave: {} as Puntajes, desde: -1, perdido: -1, ultimaLectura: 0, bloqueo: 0 });
  const espera = useRef<ReturnType<typeof setTimeout> | null>(null);
  const practica = useRef<HTMLElement>(null);
  const acomodar = useRef(false);

  // Ya con la cámara lista, deja la tarjeta y la cámara a la vista
  useEffect(() => {
    if (!lista || !acomodar.current) return;
    acomodar.current = false;
    const quieto = matchMedia("(prefers-reduced-motion: reduce)").matches;
    requestAnimationFrame(() => practica.current?.scrollIntoView({ block: "start", behavior: quieto ? "auto" : "smooth" }));
  }, [lista]);

  useEffect(() => {
    busca.current = { ...busca.current, tipo: tipoTabla, meta, activo: estado === "practicando" };
    conteo.current.desde = -1;
    conteo.current.perdido = -1;
  }, [tipoTabla, meta, estado]);

  useEffect(() => () => {
    if (espera.current) clearTimeout(espera.current);
  }, []);

  const irA = useCallback(
    (i: number) => {
      if (espera.current) clearTimeout(espera.current);
      setLetra(0);
      setLectura((l) => ({ ...l, progreso: 0 }));
      if (i >= objetivos.length) {
        setEstado("fin");
        setIndice(objetivos.length - 1);
        return;
      }
      setIndice(Math.max(0, i));
      setEstado("practicando");
    },
    [objetivos.length],
  );

  const elegirLeccion = (l: Leccion) => {
    if (espera.current) clearTimeout(espera.current);
    setLeccionId(l.id);
    // Empieza en la primera que falte
    const lista = objetivosDe(l, idioma);
    const primera = lista.findIndex((o) => !logradas.has(claveDe(l.tipo, o, idioma)));
    setIndice(primera < 0 ? 0 : primera);
    setLetra(0);
    setEstado("practicando");
    setLectura(SIN_LECTURA);
  };

  // Cuando la cámara ve la seña sostenida
  const lograr = () => {
    const b = busca.current;
    b.activo = false;
    b.soltar = b.meta;
    if (leccion.tipo === "palabras" && letra < objetivo.length - 1) {
      // Siguiente letra de la palabra
      conteo.current.bloqueo = performance.now() + 250;
      setLetra(letra + 1);
      setAnuncio(`${b.meta}`);
      return;
    }
    const nuevas = new Set(logradas);
    nuevas.add(claveDe(leccion.tipo, objetivo, idioma));
    guardar(nuevas);
    setEstado("exito");
    setAnuncio(tx.logrado);
    espera.current = setTimeout(() => irA(indice + 1), PAUSA_EXITO_MS);
  };
  const lograrRef = useRef(lograr);
  lograrRef.current = lograr;

  // Un cuadro de la cámara: puntaje de la seña buscada, suavizado entre cuadros
  const alCuadro = useCallback((puntos: Punto[] | null, _izquierda: boolean, aspecto: number, t: number) => {
    const b = busca.current;
    const c = conteo.current;
    if (!c.ultimaLectura) setLista(true);
    let nueva: Lectura;
    let progreso = 0;
    if (!puntos) {
      c.suave = {};
      c.desde = -1;
      b.soltar = "";
      nueva = SIN_LECTURA;
    } else {
      const r = rasgosDe(puntos, aspecto);
      const crudos = b.tipo === "gestos" ? puntajesGestos(r) : puntajesLetras(r);
      for (const [k, v] of Object.entries(crudos)) c.suave[k] = (c.suave[k] ?? v) * (1 - SUAVIZADO) + v * SUAVIZADO;
      const p = mejorDe(c.suave);
      const cercania = c.suave[b.meta] ?? 0;
      // Misma seña dos veces seguidas: primero hay que soltarla
      if (b.soltar && p.etiqueta !== b.soltar) b.soltar = "";
      const libre = b.activo && t >= c.bloqueo && !(b.soltar && b.soltar === b.meta);
      const contando = c.desde >= 0;
      let coincide =
        libre && p.etiqueta === b.meta && cercania >= (contando ? SOSTENIDA : MINIMA) && cercania - p.segunda >= (contando ? MARGEN_SOSTENIDO : MARGEN);
      if (!coincide && contando && libre) {
        if (c.perdido < 0) c.perdido = t;
        coincide = t - c.perdido < GRACIA_MS;
      } else c.perdido = -1;
      if (coincide) {
        if (c.desde < 0) c.desde = t;
        progreso = Math.min(1, (t - c.desde) / SOSTENER_MS);
      } else c.desde = -1;
      nueva = { mano: true, vista: p.confianza >= 0.45 ? p.etiqueta : null, confVista: p.confianza, cercania, progreso };
      if (progreso >= 1) {
        c.desde = -1;
        lograrRef.current();
      }
    }
    if (t - c.ultimaLectura > 80 || progreso >= 1) {
      c.ultimaLectura = t;
      setLectura(nueva);
    }
    return progreso;
  }, []);

  // Flechas para cambiar de tarjeta
  useEffect(() => {
    const tecla = (e: KeyboardEvent) => {
      if (e.altKey || e.ctrlKey || e.metaKey || leccion.tipo === "referencia") return;
      if (e.key === "ArrowRight" && indice < objetivos.length - 1) irA(indice + 1);
      if (e.key === "ArrowLeft" && indice > 0) irA(indice - 1);
    };
    window.addEventListener("keydown", tecla);
    return () => window.removeEventListener("keydown", tecla);
  }, [indice, objetivos.length, irA, leccion.tipo]);

  const hechasDe = (l: Leccion) => objetivosDe(l, idioma).filter((o) => logradas.has(claveDe(l.tipo, o, idioma))).length;

  // Texto de ayuda según lo que ve
  const metaNombre = nombreDe(meta, tipoTabla, idioma);
  let ayuda = "";
  if (estado === "exito") ayuda = tx.logrado;
  else if (camara && lista) {
    if (!lectura.mano) ayuda = tx.ponMano;
    else if (lectura.progreso > 0) ayuda = tx.sostener;
    else if (lectura.vista && lectura.vista !== meta && lectura.confVista >= 0.5)
      ayuda =
        tipoTabla === "gestos"
          ? tx.pareceGesto(GESTOS[lectura.vista]?.conArticulo[idioma] ?? lectura.vista, GESTOS[meta]?.conArticulo[idioma] ?? meta)
          : tx.pareceOtra(lectura.vista, meta);
    else if (lectura.cercania >= 0.35) ayuda = tx.cerca;
    else ayuda = tx.ajusta;
  }
  const animo: AnimoMascota = estado === "exito" ? "feliz" : lectura.mano && camara ? "escuchando" : "quieta";

  const siguienteLeccion = LECCIONES[LECCIONES.findIndex((l) => l.id === leccion.id) + 1];
  const hechas = hechasDe(leccion);
  const palabra = leccion.tipo === "palabras" ? PALABRAS[idioma][indice] : null;
  const yaRevisada = logradas.has(claveDe(leccion.tipo, objetivo, idioma));

  return (
    <main className="pagina">
      <header className="cabecera">
        <Link href="/" className={`marca ${s.marca}`} aria-label={tx.volver}>
          <Mascota animo="quieta" tamano={22} />
          Probeta
        </Link>
        <span className="cabecera-titulo">{tx.titulo}</span>
        <div className="idiomas" role="group" aria-label={idioma === "es" ? "Idioma" : "Language"}>
          {(["es", "en"] as Idioma[]).map((i) => (
            <button key={i} className={i === idioma ? "elegido" : ""} aria-pressed={i === idioma} onClick={() => cambiarIdioma(i)}>
              {i === "es" ? "Español" : "English"}
            </button>
          ))}
        </div>
      </header>

      <div className={s.contenido}>
        <section className={s.intro}>
          <h1>{tx.encabezado}</h1>
          <p>{tx.intro}</p>
        </section>

        {/* Lecciones, todas del mismo tamaño */}
        <nav aria-label={tx.lecciones}>
          <ol className={s.lecciones}>
            {LECCIONES.map((l) => {
              const total = objetivosDe(l, idioma).length;
              const n = hechasDe(l);
              return (
                <li key={l.id}>
                  <button type="button" className={s.leccion} aria-pressed={l.id === leccion.id} onClick={() => elegirLeccion(l)}>
                    <b>{l.titulo[idioma]}</b>
                    <span>{l.resumen[idioma]}</span>
                    {l.tipo === "referencia" ? (
                      <small>{tx.soloConsulta(REFERENCIA.length)}</small>
                    ) : (
                      <small className={s.avance}>
                        <i aria-hidden>
                          <i style={{ width: `${(n / total) * 100}%` }} className={n === total ? s.completa : undefined} />
                        </i>
                        {tx.deTotal(n, total)}
                      </small>
                    )}
                  </button>
                </li>
              );
            })}
          </ol>
        </nav>

        {leccion.tipo === "referencia" ? (
          <section className={s.referencia} aria-labelledby="titulo-referencia">
            <h2 id="titulo-referencia">{leccion.titulo[idioma]}</h2>
            <p className={s.nota}>{tx.referenciaNota}</p>
            <ul>
              {REFERENCIA.map((r) => (
                <li key={r.letra}>
                  <div className={s.refCabeza}>
                    <b>{r.letra}</b>
                    <span className={r.movimiento ? s.mueve : s.quieta}>{r.movimiento ? tx.conMovimiento : tx.quieta}</span>
                  </div>
                  <p>{r.forma[idioma]}</p>
                </li>
              ))}
            </ul>
            <p className={s.nota}>{tx.dobles}</p>
          </section>
        ) : (
          <section ref={practica} className={s.practica} aria-label={leccion.titulo[idioma]}>
            <article className={`${s.tarjeta}${estado === "exito" ? ` ${s.tarjetaExito}` : ""}`}>
              {estado === "fin" ? (
                <div className={s.fin}>
                  <Mascota animo={hechas > 0 ? "feliz" : "quieta"} tamano={72} />
                  <p>{hechas === objetivos.length ? tx.leccionLista(objetivos.length) : tx.leccionVista(hechas, objetivos.length)}</p>
                  <div className={s.dosBotones}>
                    <button type="button" onClick={() => irA(0)}>
                      {tx.otraVez}
                    </button>
                    {siguienteLeccion && (
                      <button type="button" className={s.principal} onClick={() => elegirLeccion(siguienteLeccion)}>
                        {tx.siguienteLeccion}
                      </button>
                    )}
                  </div>
                </div>
              ) : (
                <>
                  <div className={s.tarjetaCabeza}>
                    <span>{palabra ? tx.palabra(indice + 1, objetivos.length) : tx.tarjeta(indice + 1, objetivos.length)}</span>
                    {yaRevisada && (
                      <span className={s.revisada}>
                        <Palomita />
                        {tx.revisada}
                      </span>
                    )}
                  </div>

                  {palabra && (
                    <div className={s.palabra}>
                      <h2>{tx.deletrea(palabra.texto)}</h2>
                      <ol aria-label={tx.letraDe(letra + 1, objetivo.length)}>
                        {[...objetivo].map((l, i) => (
                          <li key={i} className={i < letra || estado === "exito" ? s.letraHecha : i === letra ? s.letraActual : undefined} aria-current={i === letra ? "step" : undefined}>
                            {l}
                          </li>
                        ))}
                      </ol>
                    </div>
                  )}

                  <div className={s.cuerpo}>
                    <div className={s.dibujo}>
                      <ManoSena forma={meta} />
                    </div>
                    <div className={s.texto}>
                      <h2 className={tipoTabla === "gestos" ? s.nombreGesto : s.nombreLetra}>{metaNombre}</h2>
                      <p>{tipoTabla === "gestos" ? GESTOS[meta]?.forma[idioma] : SENAS[meta]?.forma[idioma]}</p>
                      {tipoTabla === "gestos" && GESTOS[meta] && (
                        <p className={s.enLab}>
                          <span>{tx.enElLab}</span>
                          <b>{GESTOS[meta].accion[idioma]}</b>
                        </p>
                      )}
                    </div>
                  </div>

                  <div className={s.pie}>
                    <ol className={s.puntos}>
                      {objetivos.map((o, i) => (
                        <li key={o}>
                          <button
                            type="button"
                            aria-label={`${palabra ? tx.palabra(i + 1, objetivos.length) : tx.tarjeta(i + 1, objetivos.length)}: ${palabra ? PALABRAS[idioma][i].texto : nombreDe(o, tipoTabla, idioma)}`}
                            aria-current={i === indice ? "step" : undefined}
                            className={`${i === indice ? s.puntoActual : ""} ${logradas.has(claveDe(leccion.tipo, o, idioma)) ? s.puntoHecho : ""}`}
                            onClick={() => irA(i)}
                          />
                        </li>
                      ))}
                    </ol>
                    <div className={s.dosBotones}>
                      <button type="button" onClick={() => irA(indice - 1)} disabled={indice === 0}>
                        {tx.anterior}
                      </button>
                      <button type="button" className={s.principal} onClick={() => irA(indice + 1)}>
                        {tx.siguiente}
                      </button>
                    </div>
                  </div>
                </>
              )}
            </article>

            <div className={s.panel}>
              <div className={s.video}>
                {camara ? (
                  <>
                    <CamaraManos idioma={idioma} alCuadro={alCuadro} />
                    {lista && (
                    <div className={s.lectura} aria-hidden>
                      {lectura.mano ? (
                        lectura.vista ? (
                          <>
                            <span>{tx.veo}</span> <b>{nombreDe(lectura.vista, tipoTabla, idioma)}</b>
                          </>
                        ) : (
                          <span>{tx.veo}…</span>
                        )
                      ) : (
                        <span>{tx.ponMano}</span>
                      )}
                    </div>
                    )}
                    <span className={s.sostener} aria-hidden style={{ width: `${Math.round((estado === "exito" ? 1 : lectura.progreso) * 100)}%` }} />
                    {estado === "exito" && (
                      <div className={s.exito} aria-hidden>
                        <Palomita />
                        {tx.logrado}
                      </div>
                    )}
                  </>
                ) : (
                  <div className={s.apagada}>
                    <p>{tx.sinCamara}</p>
                    <button
                      type="button"
                      className={s.principal}
                      onClick={() => {
                        setCamara(true);
                        acomodar.current = true;
                      }}
                    >
                      {tx.prender}
                    </button>
                  </div>
                )}
              </div>

              {camara && lista && estado !== "fin" && (
                <>
                  <div className={s.ayuda}>
                    <Mascota animo={animo} tamano={40} />
                    <p>{ayuda}</p>
                  </div>
                  <div className={s.cercania}>
                    <span>
                      {tx.cercania}
                      <b>{metaNombre}</b>
                    </span>
                    <i aria-hidden>
                      <i style={{ width: `${Math.round(Math.min(1, estado === "exito" ? 1 : lectura.cercania) * 100)}%` }} />
                    </i>
                  </div>
                </>
              )}
              <div className={s.panelPie}>
                <p>{tx.consejo}</p>
                {camara && (
                  <button
                    type="button"
                    className={s.textoBoton}
                    onClick={() => {
                      setCamara(false);
                      setLista(false);
                      conteo.current.ultimaLectura = 0;
                      setLectura(SIN_LECTURA);
                    }}
                  >
                    {tx.apagar}
                  </button>
                )}
              </div>
            </div>

            {leccion.tipo === "gestos" && <p className={`${s.nota} ${s.notaAncha}`}>{tx.notaGestos}</p>}
          </section>
        )}

        {/* Lector de pantalla */}
        <p className={s.soloLector} aria-live="polite">
          {anuncio}
        </p>
      </div>
    </main>
  );
}

function Palomita() {
  return (
    <svg className={s.palomita} viewBox="0 0 16 16" aria-hidden>
      <path d="M3.5 8.5l3 3 6-7" />
    </svg>
  );
}

// Dibujo de la mano de ejemplo, un poco de lado para que se vean los dedos doblados
type Trazo = { x1: number; y1: number; x2: number; y2: number; color: string; ancho: number };
const cacheManos = new Map<string, { palma: string; trazos: Trazo[]; puntas: [number, number][] }>();
const LADEO = (30 * Math.PI) / 180;
const CABECEO = (12 * Math.PI) / 180;

function ManoSena({ forma }: { forma: string }) {
  let m = cacheManos.get(forma);
  if (!m) {
    const f = FORMAS[forma];
    if (!f) m = { palma: "", trazos: [], puntas: [] };
    else {
      // Gira la mano para verla en tres cuartos
      // La C y la O ya vienen de lado
      const lad = f.ladeo ? 0 : LADEO;
      const p = manoDe(f).map(([x, y, z]) => {
        const x1 = x * Math.cos(lad) + z * Math.sin(lad);
        const z1 = -x * Math.sin(lad) + z * Math.cos(lad);
        return [x1, y * Math.cos(CABECEO) - z1 * Math.sin(CABECEO), y * Math.sin(CABECEO) + z1 * Math.cos(CABECEO)];
      });
      const xs = p.map((q) => q[0]);
      const ys = p.map((q) => q[1]);
      const zs = p.map((q) => q[2]);
      const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
      const [z0, z1] = [Math.min(...zs), Math.max(...zs)];
      const k = 80 / Math.max(x1 - x0, y1 - y0);
      const ox = 50 - ((x0 + x1) / 2) * k;
      const oy = 50 - ((y0 + y1) / 2) * k;
      const q = p.map(([x, y, z]) => [x * k + ox, y * k + oy, z] as const);
      const palma = [0, 1, 5, 9, 13, 17].map((i) => `${q[i][0].toFixed(1)},${q[i][1].toFixed(1)}`).join(" ");
      // De lo más lejos a lo más cerca; lo lejano más claro y delgado
      const trazos = CONEXIONES.map(([a, b]) => ({ a, b, z: (q[a][2] + q[b][2]) / 2 }))
        .sort((u, v) => v.z - u.z)
        .map(({ a, b, z }) => {
          const t = z1 > z0 ? (z - z0) / (z1 - z0) : 0;
          const g = Math.round(20 + t * 120);
          return { x1: q[a][0], y1: q[a][1], x2: q[b][0], y2: q[b][1], color: `rgb(${g}, ${g + 18}, ${g + 27})`, ancho: 4.2 - t * 1.6 };
        });
      m = { palma, trazos, puntas: [4, 8, 12, 16, 20].map((i) => [q[i][0], q[i][1]]) };
    }
    cacheManos.set(forma, m);
  }
  return (
    <svg viewBox="0 0 100 100" aria-hidden>
      <polygon className={s.palma} points={m.palma} />
      {m.trazos.map((t, i) => (
        <line key={i} x1={t.x1} y1={t.y1} x2={t.x2} y2={t.y2} stroke={t.color} strokeWidth={t.ancho} strokeLinecap="round" />
      ))}
      {m.puntas.map(([x, y], i) => (
        <circle key={i} cx={x} cy={y} r={3} className={s.punta} />
      ))}
    </svg>
  );
}
