"use client";

import dynamic from "next/dynamic";

// Solo en el navegador
export const LaboratorioNavegador = dynamic(() => import("./Laboratorio"), { ssr: false, loading: () => <main className="pagina" /> });
