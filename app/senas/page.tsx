import type { Metadata } from "next";
import { GrabadorNavegador } from "./Cargar";

export const metadata: Metadata = { title: "Grabar señas" };

export default function Senas() {
  return <GrabadorNavegador />;
}
