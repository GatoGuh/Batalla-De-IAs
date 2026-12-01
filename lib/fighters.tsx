import { RiOpenaiFill, RiSparkling2Fill, RiWindyFill } from "@remixicon/react"

/**
 * Las IAs de la batalla.
 * - "debater": debaten entre sí; el orden del objeto es el orden de turnos.
 * - "mediator": observa, interviene solo si hace falta y decide el ganador.
 */
export const FIGHTERS = {
  deepseek: {
    name: "DeepSeek",
    role: "debater",
    endpoint: "/api/ollama",
    color: "#4d6bfe",
    Icon: RiSparkling2Fill,
  },
  chatgpt: {
    name: "ChatGPT",
    role: "debater",
    endpoint: "/api/openai",
    color: "#10a37f",
    Icon: RiOpenaiFill,
  },
  mistral: {
    name: "Mistral",
    role: "mediator",
    endpoint: "/api/mistral",
    color: "#fa520f",
    Icon: RiWindyFill,
  },
} as const

export type Fighter = keyof typeof FIGHTERS

export const DEBATERS = (Object.keys(FIGHTERS) as Fighter[]).filter(
  (f) => FIGHTERS[f].role === "debater"
)

export const MEDIATOR: Fighter = "mistral"
