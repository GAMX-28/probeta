// Limpia el SVG del modelo con una lista cerrada de etiquetas y anima los trazos

const ETIQUETAS = new Set(["g", "path", "line", "circle", "ellipse", "rect", "polyline", "polygon", "text", "tspan"]);
const TRAZOS = new Set(["path", "line", "circle", "ellipse", "rect", "polyline", "polygon"]);
const ATRIBUTOS = new Set([
  "d", "x", "y", "x1", "y1", "x2", "y2", "cx", "cy", "r", "rx", "ry", "width", "height", "points",
  "fill", "stroke", "stroke-width", "stroke-linecap", "stroke-linejoin", "fill-opacity", "opacity",
  "font-size", "font-weight", "text-anchor", "dominant-baseline", "transform", "dx", "dy",
]);
const VALOR_PELIGROSO = /url\(|javascript:|expression|[<>"`]/i;

const escapar = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");

export function limpiarSvg(interno: string, duracionMs: number, retrasoMs: number): string {
  if (typeof DOMParser === "undefined") return "";
  const doc = new DOMParser().parseFromString(`<svg xmlns="http://www.w3.org/2000/svg">${interno}</svg>`, "image/svg+xml");
  if (doc.getElementsByTagName("parsererror").length) return "";

  // Cuenta los trazos para repartir el tiempo
  const todos = Array.from(doc.documentElement.getElementsByTagName("*")).filter((e) => ETIQUETAS.has(e.tagName) && e.tagName !== "g" && e.tagName !== "tspan");
  const total = Math.max(1, todos.length);
  const porTrazo = Math.max(250, (duracionMs / total) * 1.4);
  let n = 0;

  const copiar = (nodo: Node): string => {
    if (nodo.nodeType === Node.TEXT_NODE) return escapar(nodo.textContent || "");
    if (nodo.nodeType !== Node.ELEMENT_NODE) return "";
    const el = nodo as Element;
    const tag = el.tagName;
    if (!ETIQUETAS.has(tag)) return "";
    const attrs: string[] = [];
    for (const a of Array.from(el.attributes)) {
      if (ATRIBUTOS.has(a.name) && !VALOR_PELIGROSO.test(a.value)) attrs.push(`${a.name}="${escapar(a.value)}"`);
    }
    if (TRAZOS.has(tag) || tag === "text") {
      const retraso = retrasoMs + (n++ / total) * duracionMs * 0.85;
      attrs.push(`class="${tag === "text" ? "pz-letrero" : "pz-trazo"}"`);
      attrs.push(`style="--retraso:${Math.round(retraso)}ms;--dur:${Math.round(porTrazo)}ms"`);
      if (tag !== "text") attrs.push('pathLength="1"');
    }
    const hijos = Array.from(el.childNodes).map(copiar).join("");
    return `<${tag} ${attrs.join(" ")}>${hijos}</${tag}>`;
  };

  return Array.from(doc.documentElement.childNodes).map(copiar).join("");
}
