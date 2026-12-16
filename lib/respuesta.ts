import type { Idioma } from "./tipos";

// Qué opción eligió el alumno al decirla en voz alta

const sinAcentos = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .replace(/[^a-z0-9ñ.,\s-]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Palabras que nombran la posición de la opción: primero los ordinales, luego números y letras
const ORDINALES: Record<Idioma, string[][]> = {
  es: [
    ["primera", "primero"],
    ["segunda", "segundo"],
    ["tercera", "tercero"],
    ["cuarta", "cuarto"],
  ],
  en: [["first"], ["second"], ["third"], ["fourth"]],
};
const CARDINALES: Record<Idioma, string[][]> = {
  es: [
    ["uno", "1", "a"],
    ["dos", "2", "b", "be"],
    ["tres", "3", "c", "ce"],
    ["cuatro", "4", "d", "de"],
  ],
  en: [
    ["one", "1", "a"],
    ["two", "2", "b", "bee"],
    ["three", "3", "c", "see"],
    ["four", "4", "d", "dee"],
  ],
};

const VACIAS = new Set(["el", "la", "los", "las", "de", "del", "que", "y", "en", "es", "un", "una", "the", "a", "an", "of", "is", "it", "to", "and", "creo", "think", "i", "yo", "mi", "my"]);

const palabras = (s: string) => sinAcentos(s).split(" ").filter((w) => w && !VACIAS.has(w));

export function elegirOpcion(dicho: string, opciones: string[], idioma: Idioma): number | null {
  const d = sinAcentos(dicho);
  if (!d) return null;
  const n = opciones.length;
  const limpias = opciones.map(sinAcentos);

  // Dijo la opción completa
  const completas = limpias.map((o, i) => (o && d.includes(o) ? i : -1)).filter((i) => i >= 0);
  if (completas.length === 1) return completas[0];
  if (completas.length > 1) return completas.sort((a, b) => limpias[b].length - limpias[a].length)[0];

  // "la segunda", "opción b", "la tres"
  const tokens = d.split(" ");
  for (let i = 0; i < Math.min(n, 4); i++) if (tokens.some((t) => ORDINALES[idioma][i].includes(t))) return i;
  // Letras y números sueltos solo cuentan si dijo poco, para no confundir "a" con un artículo
  const pidio = /opcion|option|letra|letter|numero|number|respuesta|answer/.test(d);
  if (tokens.length <= 3 || (pidio && tokens.length <= 7)) {
    for (let i = 0; i < Math.min(n, 4); i++) {
      const nombres = CARDINALES[idioma][i];
      // Con "la respuesta es c" cuenta la última palabra
      const dijo = pidio && tokens.length > 3 ? nombres.includes(tokens[tokens.length - 1]) : tokens.some((t) => nombres.includes(t));
      const claro = tokens.length === 1 || pidio || /^la |^el /.test(d) || tokens.some((t) => t.length > 2 && nombres.includes(t));
      // "uno" solo vale si ninguna opción lo dice con palabras
      if (dijo && claro && !limpias.some((o) => o.split(" ").some((w) => tokens.includes(w) && w.length > 2))) return i;
    }
  }

  // Coincidencia de palabras con cada opción
  const dichas = new Set(palabras(dicho));
  const puntos = opciones.map((o) => {
    const ws = palabras(o);
    if (!ws.length) return 0;
    const iguales = ws.filter((w) => dichas.has(w) || [...dichas].some((x) => x.length > 3 && w.length > 3 && (x.startsWith(w.slice(0, 4)) || w.startsWith(x.slice(0, 4))))).length;
    return iguales / ws.length;
  });
  const orden = puntos.map((p, i) => [p, i]).sort((a, b) => b[0] - a[0]);
  if (orden[0][0] >= 0.5 && orden[0][0] - (orden[1]?.[0] ?? 0) >= 0.2) return orden[0][1];
  // Dijo poco pero solo una opción tiene esas palabras ("crece")
  if (dichas.size && dichas.size <= 3) {
    const cubren = opciones.map((o) => {
      const ws = palabras(o);
      return [...dichas].every((x) => ws.some((w) => w === x || (x.length > 3 && w.startsWith(x.slice(0, 4)))));
    });
    if (cubren.filter(Boolean).length === 1) return cubren.indexOf(true);
  }
  return null;
}
