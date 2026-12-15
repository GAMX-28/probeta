export type Idioma = "es" | "en";

export type Valor = number | string | boolean;

export type DefParametro = {
  id: string;
  nombre: string;
  unidad: string;
  min: number;
  max: number;
  paso: number;
  valor: Valor;
  opciones: string[] | null;
  interruptor: boolean;
  descripcion: string;
  tope: [number, number]; // lo que se puede escribir a mano
  ideal?: Valor; // valor en condiciones ideales
  real?: Valor; // un valor típico de la vida real
};
export type DefMedidor = { id: string; nombre: string; unidad: string; decimales: number };
export type DefGrafica = { id: string; titulo: string; x: string; y: string };
export type DefBoton = { id: string; nombre: string };
export type Definiciones = {
  parametros: DefParametro[];
  medidores: DefMedidor[];
  graficas: DefGrafica[];
  botones: DefBoton[];
  inicio: { esperar: boolean; texto: string }; // botón de lanzar
  tocar: boolean; // si se puede arrastrar en el lienzo
};

export type EstadoSim = {
  t: number;
  corriendo: boolean;
  esperando: boolean;
  terminado: boolean;
  corrida: number;
  parametros: Record<string, Valor>;
  medidas: Record<string, number | null>;
};

// Renglón de la tabla: controles y medidas
export type Medicion = { n: number; valores: Record<string, Valor>; medidas: Record<string, number | null> };

export type ErrorSim = { donde: string; mensaje: string; linea: number | null; pila: string };

// Experimento guiado
export type Experimento = {
  titulo: string;
  pregunta: string;
  opciones: string[];
  cambios: { id: string; valor: Valor }[];
  observar: string;
};

// Prueba de ciencia: controles, tiempo y valor esperado
export type ModoPrueba = "final" | "maximo" | "minimo" | "promedio";
export type Prueba = {
  descripcion: string;
  cambios: { id: string; valor: Valor }[];
  segundos: number;
  medidor: string;
  modo: ModoPrueba;
  calculo: string; // de dónde sale el valor esperado (fórmula o ley)
  esperado: number;
  margen: number; // tolerancia en las unidades del medidor
};
export type ResultadoPrueba = { obtenido: number | null; error: string | null; linea?: number | null; termino: boolean; segundos: number };
export type Comprobacion = { prueba: Prueba; resultado: ResultadoPrueba; ok: boolean };

export type Simulacion = {
  titulo: string;
  tema: string;
  resumen: string;
  codigo: string;
  experimentos: Experimento[];
  conceptos: string[];
  pruebas: Prueba[];
  idioma: Idioma;
};

export function evaluar(prueba: Prueba, resultado: ResultadoPrueba): Comprobacion {
  const ok =
    !resultado.error && resultado.obtenido !== null && Number.isFinite(resultado.obtenido) && Math.abs(resultado.obtenido - prueba.esperado) <= Math.abs(prueba.margen) + 1e-12;
  return { prueba, resultado, ok };
}

// Clase

// Piezas de la hoja
export type Pieza =
  | { tipo: "idea"; texto: string }
  | { tipo: "formula"; latex: string; texto?: string }
  | { tipo: "lista"; items: string[] }
  | { tipo: "cita"; texto: string; autor?: string }
  | { tipo: "linea_tiempo"; eventos: { fecha: string; texto: string }[] }
  | { tipo: "diagrama"; svg: string; texto?: string };

export type OpcionPregunta = { texto: string; correcta: boolean; explicacion: string };

export type PasoClase =
  | { tipo: "explicar"; titulo: string; dice: string; piezas: Pieza[] }
  | { tipo: "laboratorio"; titulo: string; dice: string; tema: string; objetivo: string }
  | { tipo: "pregunta"; titulo: string; dice: string; pregunta: string; opciones: OpcionPregunta[] }
  | { tipo: "ordenar"; titulo: string; dice: string; instruccion: string; elementos: string[] }; // elementos en el orden correcto

export type Clase = { titulo: string; materia: string; resumen: string; pasos: PasoClase[]; idioma: Idioma };
