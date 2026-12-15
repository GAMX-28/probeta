// Íconos de línea

type P = { className?: string };

const Base = ({ children, className }: P & { children: React.ReactNode }) => (
  <svg className={`icono ${className ?? ""}`} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.8} strokeLinecap="round" strokeLinejoin="round" aria-hidden>
    {children}
  </svg>
);

export const IconoPausa = (p: P) => (
  <Base {...p}>
    <path d="M9 5v14M15 5v14" />
  </Base>
);

export const IconoSeguir = (p: P) => (
  <Base {...p}>
    <path d="M7 5.5v13a.6.6 0 0 0 .9.5l10.4-6.5a.6.6 0 0 0 0-1L7.9 5a.6.6 0 0 0-.9.5z" />
  </Base>
);

export const IconoRepetir = (p: P) => (
  <Base {...p}>
    <path d="M4 12a8 8 0 1 0 2.4-5.7" />
    <path d="M4 4v4h4" />
  </Base>
);

export const IconoMicrofono = (p: P) => (
  <Base {...p}>
    <rect x="9" y="3" width="6" height="11" rx="3" />
    <path d="M5.5 11a6.5 6.5 0 0 0 13 0M12 17.5V21" />
  </Base>
);

export const IconoMano = (p: P) => (
  <Base {...p}>
    <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11" />
    <path d="M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5" />
    <path d="M14 10.5V5.5a1.5 1.5 0 0 1 3 0V14" />
    <path d="M8 12.5l-1.6-1.8a1.6 1.6 0 0 0-2.4 2.1l3.3 4.6A6 6 0 0 0 12.2 20H13a4 4 0 0 0 4-4v-2" />
  </Base>
);

export const IconoEnviar = (p: P) => (
  <Base {...p}>
    <path d="M5 12h13M13 6l6 6-6 6" />
  </Base>
);

export const IconoAtras = (p: P) => (
  <Base {...p}>
    <path d="M19 12H6M11 6l-6 6 6 6" />
  </Base>
);

export const IconoLapiz = (p: P) => (
  <Base {...p}>
    <path d="M4 20l1-4L16.5 4.5a2.1 2.1 0 0 1 3 3L8 19z" />
    <path d="M14.5 6.5l3 3" />
  </Base>
);

export const IconoBorrador = (p: P) => (
  <Base {...p}>
    <path d="M9 20h11" />
    <path d="M5.6 15.4l8.8-8.8a2 2 0 0 1 2.8 0l1.2 1.2a2 2 0 0 1 0 2.8L11 18H8.2z" />
  </Base>
);

export const IconoCerrar = (p: P) => (
  <Base {...p}>
    <path d="M6 6l12 12M18 6L6 18" />
  </Base>
);
