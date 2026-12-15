"use client";

type Props = {
  encendido: boolean;
  alCambiar: (v: boolean) => void;
  etiqueta: string;
  deshabilitado?: boolean;
};

// La perilla se estira hacia donde va y rebota tantito al llegar
export default function Interruptor({ encendido, alCambiar, etiqueta, deshabilitado }: Props) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={encendido}
      aria-label={etiqueta}
      disabled={deshabilitado}
      className={`perilla${encendido ? " encendido" : ""}`}
      onClick={() => alCambiar(!encendido)}
    >
      <i aria-hidden />
    </button>
  );
}
