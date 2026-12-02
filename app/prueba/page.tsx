import type { Metadata } from "next"

import { DebateStage } from "@/components/debate-stage"

export const metadata: Metadata = {
  title: "Prueba de las 28 expresiones",
}

/** Modo de prueba: un debate de ejemplo con un turno por expresión. */
export default function PruebaPage() {
  return <DebateStage demo />
}
