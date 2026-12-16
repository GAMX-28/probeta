"use client";

import dynamic from "next/dynamic";

// Solo en el navegador: usa la cámara y localStorage
export const AprenderNavegador = dynamic(() => import("@/components/AprenderLSM"), { ssr: false, loading: () => <main className="pagina" /> });
