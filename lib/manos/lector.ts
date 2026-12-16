import { accionDeSena, esLetra, tieneAlgo, type AccionLSM, type Dataset } from "./dataset";
import { cuadroDe, escalaDe, normalizar, type Punto } from "./normalizar";
import { Reconocedor } from "./plantillas";
import { gestoDe, mejorDe, puntajesDeletreo, puntajesGestos, rasgosDe, type Puntajes } from "./reglas";

// Junta reglas y señas grabadas; una seña cuenta si se sostiene un momento

export type ModoLSM = "comandos" | "deletreo";

export type LecturaLSM = {
  // lo que ve ahorita
  etiqueta: string | null;
  confianza: number;
  // avance para aceptarlo, 0 a 1
  progreso: number;
  mano: boolean;
  fuente: "reglas" | "grabadas" | null;
};

export type EventoLSM = { tipo: "accion"; accion: AccionLSM; etiqueta: string } | { tipo: "letra"; letra: string };

const GESTO_A_ACCION: Record<string, AccionLSM> = {
  PALMA: "pausa",
  PULGAR_ARRIBA: "seguir",
  PULGAR_ABAJO: "no_entiendo",
  INDICE: "preguntar",
  V: "repetir",
  Y: "ejemplo",
};
const EDICION: Record<string, AccionLSM> = { PULGAR_ARRIBA: "enviar", PULGAR_ABAJO: "borrar" };
const ACCIONES_COMANDOS = new Set<AccionLSM>(["seguir", "pausa", "repetir", "no_entiendo", "ejemplo", "preguntar"]);
const ACCIONES_DELETREO = new Set<AccionLSM>(["enviar", "borrar", "espacio"]);

const SOSTENER_MS = { comando: 650, letra: 450, edicion: 650 };
const ENFRIAR_COMANDO_MS = 800;
const ESPACIO_SIN_MANO_MS = 1200;
const CONFIANZA_MINIMA = 0.55;
const MARGEN_MINIMO = 0.12;
// Ya sostenida, la seña aguanta un poco menos de puntaje para que no parpadee
const CONFIANZA_SOSTENIDA = 0.42;
const MARGEN_SOSTENIDO = 0.05;
const SUAVIZADO = 0.45; // peso del cuadro nuevo en el promedio
const GRACIA_MS = 180; // un cuadro malo no reinicia el avance
const CAMBIO_MS = 130; // otra forma sostenida para soltar el gesto anterior

export class LectorLSM {
  modo: ModoLSM = "comandos";
  private plantillas: Reconocedor | null;
  private candidato = { etiqueta: "", desde: 0 };
  private ultimo = { clave: "", t: -1e9 };
  private distinto = { desde: -1 }; // desde cuándo ve algo distinto
  private sinMano: number | null = null;
  private letrasSinEspacio = 0;
  private ultimoGesto: string | null = null; // forma de comandos del último cuadro
  // Al cambiar de modo, espera a que la mano cambie de forma
  private esperarCambio: string | null = null;
  private cambioDesde: number | null = null;
  private suave: Puntajes = {};
  private perdidoDesde = -1;

  constructor(dataset: Dataset | null) {
    this.plantillas = tieneAlgo(dataset) ? new Reconocedor(dataset) : null;
  }

  get usaGrabadas() {
    return !!this.plantillas && !this.plantillas.vacio;
  }

  cambiarModo(m: ModoLSM) {
    if (m !== this.modo) this.esperarCambio = this.ultimoGesto;
    this.modo = m;
    this.suave = {};
    this.candidato = { etiqueta: "", desde: 0 };
    this.ultimo = { clave: "", t: performance.now() };
    this.letrasSinEspacio = 0;
  }

  // Un cuadro de la cámara
  alimentar(puntos: Punto[] | null, izquierda: boolean, aspecto: number, t: number): { lectura: LecturaLSM; evento: EventoLSM | null } {
    const nada: LecturaLSM = { etiqueta: null, confianza: 0, progreso: 0, mano: false, fuente: null };

    if (!puntos) {
      this.esperarCambio = null;
      this.ultimoGesto = null;
      this.plantillas?.alimentar(null, t);
      this.candidato = { etiqueta: "", desde: 0 };
      this.suave = {};
      this.sinMano ??= t;
      if (t - this.sinMano > 250) this.ultimo.clave = ""; // bajar la mano permite repetir letra
      // Deletreando, bajar la mano es un espacio
      if (this.modo === "deletreo" && this.letrasSinEspacio > 0 && t - this.sinMano > ESPACIO_SIN_MANO_MS) {
        this.letrasSinEspacio = 0;
        return { lectura: nada, evento: { tipo: "accion", accion: "espacio", etiqueta: "ESPACIO" } };
      }
      return { lectura: nada, evento: null };
    }
    this.sinMano = null;

    const rasgos = rasgosDe(puntos, aspecto);
    const gesto = gestoDe(rasgos);
    this.ultimoGesto = gesto.confianza >= 0.4 ? gesto.etiqueta : null;
    // Tras el índice arriba, se espera otra forma sostenida un momento antes de leer letras
    if (this.esperarCambio) {
      if (this.ultimoGesto === this.esperarCambio) this.cambioDesde = null;
      else this.cambioDesde ??= t;
      if (this.cambioDesde === null || t - this.cambioDesde < CAMBIO_MS) {
        this.plantillas?.alimentar(null, t);
        return { lectura: { ...nada, mano: true }, evento: null };
      }
      this.esperarCambio = null;
      this.cambioDesde = null;
    }

    // Señas grabadas
    if (this.plantillas) {
      const pose = normalizar(puntos, izquierda);
      const r = this.plantillas.alimentar(cuadroDe(pose, puntos[0], escalaDe(puntos), izquierda), t);
      if (r.evento) {
        const e = r.evento.etiqueta;
        const evento = this.deGrabada(e);
        if (evento && this.aceptar(clave(evento), t, evento.tipo === "accion" && ACCIONES_COMANDOS.has(evento.accion))) {
          return { lectura: { etiqueta: e, confianza: r.evento.confianza, progreso: 1, mano: true, fuente: "grabadas" }, evento };
        }
      }
    }

    // Reglas, promediadas entre cuadros
    const crudos = this.modo === "comandos" ? puntajesGestos(rasgos) : puntajesDeletreo(rasgos);
    for (const [k, v] of Object.entries(crudos)) this.suave[k] = (this.suave[k] ?? v) * (1 - SUAVIZADO) + v * SUAVIZADO;
    const p = mejorDe(this.suave);
    const sostenida = !!this.candidato.etiqueta && p.etiqueta === this.candidato.etiqueta;
    let etiqueta =
      p.etiqueta && p.confianza >= (sostenida ? CONFIANZA_SOSTENIDA : CONFIANZA_MINIMA) && p.confianza - p.segunda >= (sostenida ? MARGEN_SOSTENIDO : MARGEN_MINIMO)
        ? p.etiqueta
        : null;
    if (!etiqueta && this.candidato.etiqueta) {
      if (this.perdidoDesde < 0) this.perdidoDesde = t;
      if (t - this.perdidoDesde < GRACIA_MS) etiqueta = this.candidato.etiqueta;
    } else this.perdidoDesde = -1;

    if (etiqueta !== this.candidato.etiqueta) this.candidato = { etiqueta: etiqueta ?? "", desde: t };
    const claveActual = etiqueta ? claveDeRegla(etiqueta, this.modo) : "";
    if (claveActual !== this.ultimo.clave) {
      if (this.distinto.desde < 0) this.distinto.desde = t;
      if (t - this.distinto.desde > 150) this.ultimo.clave = "";
    } else this.distinto.desde = -1;

    if (!etiqueta) return { lectura: { ...nada, mano: true, etiqueta: p.etiqueta, confianza: p.confianza }, evento: null };

    const esEdicion = this.modo === "deletreo" && etiqueta in EDICION;
    const necesita = this.modo === "comandos" ? SOSTENER_MS.comando : esEdicion ? SOSTENER_MS.edicion : SOSTENER_MS.letra;
    const progreso = Math.min(1, (t - this.candidato.desde) / necesita);
    const lectura: LecturaLSM = { etiqueta, confianza: p.confianza, progreso, mano: true, fuente: "reglas" };
    if (progreso < 1) return { lectura, evento: null };

    const evento: EventoLSM =
      this.modo === "comandos"
        ? { tipo: "accion", accion: GESTO_A_ACCION[etiqueta], etiqueta }
        : esEdicion
          ? { tipo: "accion", accion: EDICION[etiqueta], etiqueta }
          : { tipo: "letra", letra: etiqueta };
    if (!this.aceptar(clave(evento), t, this.modo === "comandos")) return { lectura, evento: null };
    return { lectura, evento };
  }

  private deGrabada(e: string): EventoLSM | null {
    if (this.modo === "deletreo" && esLetra(e)) return { tipo: "letra", letra: e };
    const a = accionDeSena(e);
    if (!a) return null;
    if (this.modo === "comandos" ? ACCIONES_COMANDOS.has(a) : ACCIONES_DELETREO.has(a)) return { tipo: "accion", accion: a, etiqueta: e };
    return null;
  }

  private aceptar(c: string, t: number, esComando: boolean) {
    if (c === this.ultimo.clave) return false;
    if (esComando && t - this.ultimo.t < ENFRIAR_COMANDO_MS) return false;
    if (t - this.ultimo.t < 250) return false;
    this.ultimo = { clave: c, t };
    this.distinto.desde = -1;
    if (c.startsWith("letra:")) this.letrasSinEspacio++;
    return true;
  }
}

const clave = (e: EventoLSM) => (e.tipo === "letra" ? `letra:${e.letra}` : `accion:${e.accion}`);
function claveDeRegla(etiqueta: string, modo: ModoLSM) {
  if (modo === "comandos") return `accion:${GESTO_A_ACCION[etiqueta]}`;
  return etiqueta in EDICION ? `accion:${EDICION[etiqueta]}` : `letra:${etiqueta}`;
}
