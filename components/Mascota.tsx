"use client";

import { useEffect, useRef } from "react";

// Probeta, la mascota

export type AnimoMascota = "quieta" | "hablando" | "escuchando" | "pensando" | "feliz" | "corrigiendo";

export default function Mascota({ animo = "quieta", tamano = 96 }: { animo?: AnimoMascota; tamano?: number }) {
  const boca = useRef<SVGPathElement>(null);
  const liquido = useRef<SVGPathElement>(null);
  const animoRef = useRef(animo);
  animoRef.current = animo;

  useEffect(() => {
    let cuadro = 0;
    const inicio = performance.now();
    const pintar = () => {
      const t = (performance.now() - inicio) / 1000;
      const a = animoRef.current;
      // El líquido se mece más al hablar
      const fuerza = a === "hablando" ? 3.2 : a === "feliz" ? 4 : 1.2;
      const ola = Math.sin(t * (a === "hablando" ? 7 : 2.2)) * fuerza;
      if (liquido.current) {
        liquido.current.setAttribute("d", `M28 ${92 + ola} Q48 ${92 - ola * 1.4} 68 ${92 + ola * 0.6} L68 134 Q68 150 48 150 Q28 150 28 134 Z`);
      }
      if (boca.current) {
        if (a === "hablando") {
          const abre = Math.max(0, Math.sin(t * 14) * 0.6 + Math.sin(t * 27) * 0.4);
          const h = 1 + abre * 6;
          boca.current.setAttribute("d", `M42 72 q6 -1 12 0 q-1 ${h} -6 ${h} q-5 0 -6 -${h}`);
          boca.current.setAttribute("fill", "#14262f");
        } else {
          boca.current.setAttribute("fill", "none");
          boca.current.setAttribute("d", a === "feliz" ? "M40 70 q8 9 16 0" : a === "escuchando" ? "M45 73 a3 3 0 1 0 6 0 a3 3 0 1 0 -6 0" : a === "pensando" || a === "corrigiendo" ? "M43 74 q5 -2 10 0" : "M42 71 q6 5 12 0");
        }
      }
      cuadro = requestAnimationFrame(pintar);
    };
    pintar();
    return () => cancelAnimationFrame(cuadro);
  }, []);

  return (
    <svg className={`mascota mascota-${animo}`} width={tamano} height={tamano * 1.7} viewBox="0 0 96 164" aria-hidden>
      <g className="mascota-cuerpo">
        {/* Burbujas (pensando) */}
        <g className="mascota-burbujas">
          <circle cx="40" cy="120" r="3" />
          <circle cx="54" cy="128" r="2.2" />
          <circle cx="47" cy="136" r="2.6" />
        </g>
        <path ref={liquido} className="mascota-liquido" d="M28 92 Q48 92 68 92 L68 134 Q68 150 48 150 Q28 150 28 134 Z" />
        {/* Vidrio */}
        <path className="mascota-vidrio" d="M24 22 H72 M28 22 V134 Q28 154 48 154 Q68 154 68 134 V22" />
        <path className="mascota-brillo" d="M34 34 V118" />
        <rect className="mascota-borde" x="20" y="14" width="56" height="10" rx="5" />
        <g className="mascota-ojos">
          <ellipse cx="40" cy="56" rx="4.2" ry="6" />
          <ellipse cx="56" cy="56" rx="4.2" ry="6" />
        </g>
        <path ref={boca} className="mascota-boca" d="M42 71 q6 5 12 0" />
        {/* Escuchando */}
        <g className="mascota-oye">
          <path d="M80 48 q8 10 0 20" />
          <path d="M87 42 q13 16 0 32" />
        </g>
      </g>
    </svg>
  );
}
