import { buildTurn, normalizeTurn, type Turn } from "@/lib/expressions"
import { isFighter, MODERATOR, type Debater, type Fighter } from "@/lib/fighters"
import { MODERATOR_PERSONALITY, type Personality } from "@/lib/personalities"
import {
  MODERATOR_MEDIATE_INSTRUCTION,
  MODERATOR_SYSTEM_PROMPT,
  MODERATOR_VERDICT_INSTRUCTION,
  MODERATOR_VERDICT_RETRY_INSTRUCTION,
} from "@/lib/prompts"
import { MIN_REASON_LENGTH, splitVerdict } from "@/lib/verdict"

/**
 * Pide un turno completo a una IA y lo devuelve validado:
 * { modelo, personalidad, texto, expresion }.
 *
 * - DeepSeek (moderadora): el NAVEGADOR llama directamente a Ollama, que corre
 *   en el equipo del usuario (en Vercel, el servidor no puede llegar a su
 *   localhost). Su respuesta se valida aquí con la misma regla que el servidor.
 * - OpenAI y Mistral: pasan por /api, porque sus API keys no pueden ir al
 *   navegador; el servidor valida y devuelve el turno.
 */

export type ChatMessage = {
  role: "system" | "user" | "assistant"
  content: string
}

/** Modo de la moderadora: revisar la ronda o dictar la conclusión. */
export type ModeratorMode = "mediate" | "verdict"

// Next.js inserta las NEXT_PUBLIC_* en el bundle al hacer build, y solo si se
// leen así, de forma literal.
export const OLLAMA_URL = (
  process.env.NEXT_PUBLIC_OLLAMA_URL || "http://localhost:11434"
).replace(/\/+$/, "")
export const OLLAMA_MODEL =
  process.env.NEXT_PUBLIC_OLLAMA_MODEL || "deepseek-r1:8b"

type Options = {
  signal?: AbortSignal
  /** Personalidad del debatiente (OpenAI, Mistral). */
  personalidad?: Personality
  /** Modo de la moderadora (DeepSeek). */
  mode?: ModeratorMode
}

export function requestTurn(
  fighter: Fighter,
  messages: ChatMessage[],
  options: Options = {}
): Promise<Turn> {
  return fighter === MODERATOR
    ? requestModerator(messages, options)
    : requestDebater(fighter, messages, options)
}

/* ------------------------- OpenAI y Mistral (/api) ------------------------ */

async function requestDebater(
  fighter: Debater,
  messages: ChatMessage[],
  { signal, personalidad }: Options
): Promise<Turn> {
  const res = await fetch(`/api/${fighter}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, personalidad }),
    signal,
  })
  const data = await res.json().catch(() => null)
  if (!res.ok || !data) {
    throw new Error(
      [data?.error ?? `Error ${res.status}`, data?.detail]
        .filter(Boolean)
        .join(": ")
    )
  }
  // El servidor ya validó; se comprueba igualmente antes de reproducirlo.
  const turn = normalizeTurn(data as Turn)
  if (!isFighter(turn.modelo)) turn.modelo = fighter
  return turn
}

/* ---------------------- DeepSeek (Ollama, en el navegador) ---------------- */

function ollamaConnectionHelp() {
  const origin =
    typeof window !== "undefined" ? window.location.origin : "esta web"
  return [
    `No se pudo conectar con Ollama en ${OLLAMA_URL}. Revisa:`,
    "1) Que Ollama esté abierto en este ordenador (ollama serve).",
    `2) Que OLLAMA_ORIGINS incluya ${origin} y que hayas reiniciado Ollama después de cambiarla.`,
    "3) Que el navegador permita el acceso a la red local (Chrome lo pide en un aviso; Safari y Brave lo bloquean).",
  ].join(" ")
}

async function requestModerator(
  messages: ChatMessage[],
  { signal, mode = "mediate" }: Options
): Promise<Turn> {
  const instruction =
    mode === "verdict"
      ? MODERATOR_VERDICT_INSTRUCTION
      : MODERATOR_MEDIATE_INSTRUCTION
  const request = [...messages, { role: "user", content: instruction } as const]
  const raw = await callOllama(request, signal)
  const turn = buildTurn(MODERATOR, MODERATOR_PERSONALITY, raw)
  if (mode !== "verdict" || hasReason(turn)) return turn

  // La conclusión llegó sin el porqué: se le pide una vez más.
  try {
    const retry = buildTurn(
      MODERATOR,
      MODERATOR_PERSONALITY,
      await callOllama(
        [
          ...request,
          { role: "assistant", content: raw },
          { role: "user", content: MODERATOR_VERDICT_RETRY_INSTRUCTION },
        ],
        signal
      )
    )
    if (hasReason(retry)) {
      // Si al repetir perdió la línea del ganador, se conserva la primera.
      const first = splitVerdict(turn.texto)
      const second = splitVerdict(retry.texto)
      if (!second.winner && !second.tie && (first.winner || first.tie))
        retry.texto = `${turn.texto.trim()}\n${second.reason}`
      return retry
    }
  } catch (err) {
    if (signal?.aborted) throw err
  }
  return turn
}

function hasReason(turn: Turn) {
  return splitVerdict(turn.texto).reason.length >= MIN_REASON_LENGTH
}

/** Llama a Ollama desde el navegador y devuelve el contenido en bruto. */
async function callOllama(
  messages: ChatMessage[],
  signal?: AbortSignal
): Promise<string> {
  let res: Response
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [
          { role: "system", content: MODERATOR_SYSTEM_PROMPT },
          ...messages.filter((m) => m.role !== "system"),
        ],
        stream: false,
        format: "json", // Ollama obliga a que la salida sea JSON válido
        think: false, // deepseek-r1: sin el razonamiento interno
      }),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    // fetch solo lanza por red/CORS: Ollama apagado, origen no permitido o
    // acceso a red local bloqueado por el navegador.
    throw new Error(ollamaConnectionHelp())
  }

  const text = await res.text().catch(() => "")
  let data: { message?: { content?: string }; error?: string } | null = null
  try {
    data = JSON.parse(text)
  } catch {
    // se trata abajo
  }

  if (!res.ok) {
    const detail = data?.error ?? text
    if (res.status === 404) {
      throw new Error(
        `Ollama no encuentra el modelo "${OLLAMA_MODEL}". Descárgalo con: ollama pull ${OLLAMA_MODEL}` +
          (detail ? ` (${detail})` : "")
      )
    }
    if (res.status === 403) {
      throw new Error(
        `Ollama rechazó la petición (403): el origen ${window.location.origin} no está en OLLAMA_ORIGINS.`
      )
    }
    throw new Error(
      [`Ollama respondió ${res.status}`, detail].filter(Boolean).join(": ")
    )
  }

  const raw = data?.message?.content
  if (typeof raw !== "string") throw new Error("Ollama no devolvió respuesta")
  // Se valida con buildTurn, la misma regla que en el servidor
  // (expresión desconocida → idle).
  return raw
}
