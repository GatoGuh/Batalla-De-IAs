import { RiOpenaiFill, RiSparkling2Fill, RiWindyFill } from "@remixicon/react"

/**
 * Las IAs de la batalla.
 * - "debater": debaten entre sí; el orden del objeto es el orden de turnos.
 * - "moderator": DeepSeek (vía Ollama, desde el navegador). Interviene solo si
 *   hace falta y al final dicta la conclusión.
 */
export const FIGHTERS = {
  openai: {
    name: "ChatGPT",
    vendor: "OpenAI",
    role: "debater",
    color: "#10a37f",
    Icon: RiOpenaiFill,
  },
  mistral: {
    name: "Mistral",
    vendor: "Mistral AI",
    role: "debater",
    color: "#fa520f",
    Icon: RiWindyFill,
  },
  deepseek: {
    name: "DeepSeek",
    vendor: "Ollama",
    role: "moderator",
    color: "#4d6bfe",
    Icon: RiSparkling2Fill,
  },
} as const

export type Fighter = keyof typeof FIGHTERS
export type Debater = "openai" | "mistral"

export const DEBATERS: Debater[] = ["openai", "mistral"]
export const MODERATOR = "deepseek" satisfies Fighter

export function isFighter(value: unknown): value is Fighter {
  return typeof value === "string" && value in FIGHTERS
}

/** Configuración de un avatar Boopface. */
export type AvatarConfig = {
  skin: string
  view: "2d" | "3d"
  headRoundness: number
  eyeColor?: string
  /** Animación de espera mientras genera su turno: cada IA tiene la suya. */
  thinking: "spin" | "wrap" | "wave"
}

/**
 * Identidad de cada avatar: mismo estilo (3D, con skin) y diferenciados por
 * color, forma de la cabeza y acabado.
 */
export const AVATARS: Record<Fighter, AvatarConfig> = {
  openai: {
    skin: "1707", // "Topo pattern": verde azulado con relieve topográfico, cabeza redonda
    view: "3d",
    headRoundness: 88,
    thinking: "wave",
  },
  mistral: {
    skin: "606", // "Orange jelly": gelatina naranja translúcida, cabeza cuadrada
    view: "3d",
    headRoundness: 0,
    thinking: "spin",
  },
  deepseek: {
    skin: "1305", // "Bubble gloss": burbuja irisada, cabeza intermedia, ojos oscuros
    view: "3d",
    headRoundness: 67,
    eyeColor: "#08090b",
    thinking: "wrap",
  },
}
