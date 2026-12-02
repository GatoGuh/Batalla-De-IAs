import { DEBATERS, FIGHTERS, type Debater } from "@/lib/fighters"

export type Verdict = {
  /** Debatiente ganador; null si es empate o no se entiende. */
  winner: Debater | null
  tie: boolean
  /** Por qué: todo lo que viene después de "Ganador: X" / "Empate". */
  reason: string
}

/** Por debajo de esto, la conclusión no explica de verdad el motivo. */
export const MIN_REASON_LENGTH = 30

const NAMES = DEBATERS.map((d) => FIGHTERS[d].name).join("|")
// "Ganador: ChatGPT", "**Ganador:** Mistral.", "Empate —", etc., al principio.
const HEADLINE = new RegExp(
  `^[\\s*_#>]*(?:ganador(?:a)?[\\s*_]*:[\\s*_]*(${NAMES})|(empate))[\\s*_]*[.,:;!—–-]*\\s*`,
  "i"
)

/**
 * Separa la conclusión de la moderadora en ganador y motivo. Acepta que el
 * motivo venga en la misma línea ("Ganador: ChatGPT. Porque…") o debajo.
 */
export function splitVerdict(texto: string): Verdict {
  const text = texto.trim()
  const match = text.match(HEADLINE)
  if (!match) {
    // Sin la línea de ganador: se busca el nombre en cualquier parte.
    const name = text.match(new RegExp(`ganador(?:a)?\\s*:\\s*(${NAMES})`, "i"))?.[1]
    return { winner: toDebater(name), tie: false, reason: text }
  }
  return {
    winner: toDebater(match[1]),
    tie: Boolean(match[2]),
    reason: text.slice(match[0].length).trim(),
  }
}

function toDebater(name: string | undefined): Debater | null {
  if (!name) return null
  return (
    DEBATERS.find(
      (d) => FIGHTERS[d].name.toLowerCase() === name.trim().toLowerCase()
    ) ?? null
  )
}
