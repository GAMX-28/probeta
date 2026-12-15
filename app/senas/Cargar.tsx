"use client";

import dynamic from "next/dynamic";

// Solo en el navegador
export const GrabadorNavegador = dynamic(() => import("./Grabador"), { ssr: false, loading: () => <main /> });
