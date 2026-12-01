import { DEEPSEEK_SYSTEM_PROMPT } from "@/lib/deepseek-personality"

/**
 * Streaming de respuestas desde el navegador.
 *
 * - "ollama": el NAVEGADOR llama directamente a Ollama (normalmente en el
 *   ordenador del usuario). En Vercel, el servidor no puede llegar a tu
 *   localhost, pero el navegador sí.
 * - "openai" y "mistral": pasan por las rutas /api del servidor, porque sus
 *   API keys nunca deben llegar al navegador.
 */

export type Provider = "ollama" | "openai" | "mistral"

export type ChatMessage = {
  role: "system" | "user" | "assistant"
  content: string
}

// Next.js inserta las NEXT_PUBLIC_* en el bundle al hacer build, y solo si se
// leen así, de forma literal (no vale process.env[nombre]).
export const OLLAMA_URL = (
  process.env.NEXT_PUBLIC_OLLAMA_URL || "http://localhost:11434"
).replace(/\/+$/, "")
export const OLLAMA_MODEL =
  process.env.NEXT_PUBLIC_OLLAMA_MODEL || "deepseek-r1:8b"

const SERVER_ENDPOINTS: Record<Exclude<Provider, "ollama">, string> = {
  openai: "/api/openai",
  mistral: "/api/mistral",
}

type Options = {
  /** Solo para "mistral": "mediate" o "verdict". */
  mode?: string
}

/** Devuelve el texto de la respuesta trozo a trozo, según va llegando. */
export function streamReply(
  provider: Provider,
  messages: ChatMessage[],
  signal?: AbortSignal,
  options: Options = {}
): AsyncGenerator<string> {
  return provider === "ollama"
    ? streamOllama(messages, signal)
    : streamServer(SERVER_ENDPOINTS[provider], messages, signal, options)
}

/* ------------------------------- Ollama -------------------------------- */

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

async function* streamOllama(
  messages: ChatMessage[],
  signal?: AbortSignal
): AsyncGenerator<string> {
  let res: Response
  try {
    res = await fetch(`${OLLAMA_URL}/api/chat`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        model: OLLAMA_MODEL,
        messages: [
          { role: "system", content: DEEPSEEK_SYSTEM_PROMPT },
          ...messages.filter((m) => m.role !== "system"),
        ],
        stream: true,
        think: false, // deepseek-r1: no devolver el razonamiento interno
      }),
      signal,
    })
  } catch (err) {
    if (signal?.aborted) throw err
    // fetch solo lanza TypeError por red/CORS: Ollama apagado, origen no
    // permitido o acceso a red local bloqueado por el navegador.
    throw new Error(ollamaConnectionHelp())
  }

  if (!res.ok || !res.body) {
    const detail = await readOllamaError(res)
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

  // Ollama responde NDJSON: un objeto JSON por línea.
  for await (const data of readNdjson(res.body)) {
    if (typeof data.error === "string") throw new Error(`Ollama: ${data.error}`)
    const text = data.message?.content
    if (text) yield text
  }
}

async function readOllamaError(res: Response) {
  const text = await res.text().catch(() => "")
  try {
    return (JSON.parse(text) as { error?: string }).error ?? text
  } catch {
    return text
  }
}

type OllamaChunk = { message?: { content?: string }; error?: unknown }

async function* readNdjson(
  body: ReadableStream<Uint8Array>
): AsyncGenerator<OllamaChunk> {
  let buffer = ""
  for await (const chunk of readText(body)) {
    buffer += chunk
    const lines = buffer.split("\n")
    buffer = lines.pop() ?? ""
    for (const line of lines) {
      if (line.trim()) yield JSON.parse(line)
    }
  }
  if (buffer.trim()) yield JSON.parse(buffer)
}

/* ------------------------ Rutas del servidor (/api) --------------------- */

async function* streamServer(
  endpoint: string,
  messages: ChatMessage[],
  signal: AbortSignal | undefined,
  { mode }: Options
): AsyncGenerator<string> {
  const res = await fetch(endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ messages, mode }),
    signal,
  })

  if (!res.ok || !res.body) {
    const data = await res.json().catch(() => null)
    throw new Error(
      [data?.error ?? `Error ${res.status}`, data?.detail]
        .filter(Boolean)
        .join(": ")
    )
  }

  // Las rutas /api ya devuelven texto plano.
  yield* readText(res.body)
}

/* -------------------------------- Común -------------------------------- */

async function* readText(
  body: ReadableStream<Uint8Array>
): AsyncGenerator<string> {
  const reader = body.getReader()
  const decoder = new TextDecoder()
  try {
    while (true) {
      const { done, value } = await reader.read()
      if (done) break
      const text = decoder.decode(value, { stream: true })
      if (text) yield text
    }
    const rest = decoder.decode()
    if (rest) yield rest
  } finally {
    // Si se corta el bucle (stop del usuario o error), se libera la conexión.
    reader.cancel().catch(() => {})
  }
}
