import { buildTurn } from "@/lib/expressions"
import type { Debater } from "@/lib/fighters"
import { isPersonality } from "@/lib/personalities"
import { debaterSystemPrompt } from "@/lib/prompts"

/**
 * Turno de un debatiente (OpenAI o Mistral) en el servidor:
 * 1. Recibe { messages, personalidad } del cliente.
 * 2. Llama al modelo pidiéndole JSON { texto, expresion } (la API key nunca
 *    sale del servidor).
 * 3. Valida la expresión contra el catálogo (si falta o es desconocida: idle,
 *    conservando el texto) y añade "modelo" y "personalidad" desde la
 *    configuración, no desde lo que diga el modelo.
 */

type ChatMessage = { role: "system" | "user" | "assistant"; content: string }

type ProviderConfig = {
  modelo: Debater
  label: string
  url: string
  model: string
  apiKey: string | undefined
  envName: string
}

/** Une mensajes seguidos del mismo rol (Mistral es estricta con la alternancia). */
function mergeConsecutive(messages: ChatMessage[]) {
  const merged: ChatMessage[] = []
  for (const m of messages) {
    const last = merged.at(-1)
    if (last && last.role === m.role) last.content += `\n\n${m.content}`
    else merged.push({ ...m })
  }
  return merged
}

export async function handleDebaterTurn(req: Request, config: ProviderConfig) {
  if (!config.apiKey) {
    return Response.json(
      { error: `Falta ${config.envName} en las variables de entorno` },
      { status: 500 }
    )
  }

  let messages: ChatMessage[]
  let personalidad: string
  try {
    const body = await req.json()
    messages = body.messages
    personalidad = body.personalidad
    if (!Array.isArray(messages) || messages.length === 0) throw new Error()
    if (!isPersonality(personalidad)) throw new Error()
  } catch {
    return Response.json(
      {
        error:
          'Se esperaba { messages: [{ role, content }], personalidad: "esceptica" | "optimista" | "provocadora" | "pragmatica" | "agresiva" }',
      },
      { status: 400 }
    )
  }

  let upstream: Response
  try {
    upstream = await fetch(config.url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${config.apiKey}`,
      },
      body: JSON.stringify({
        model: config.model,
        messages: [
          {
            role: "system",
            content: debaterSystemPrompt(config.modelo, personalidad),
          },
          ...mergeConsecutive(messages.filter((m) => m.role !== "system")),
        ],
        response_format: { type: "json_object" },
      }),
      signal: req.signal,
    })
  } catch {
    return Response.json(
      { error: `No se pudo conectar con la API de ${config.label}` },
      { status: 502 }
    )
  }

  const data = await upstream.json().catch(() => null)
  if (!upstream.ok) {
    return Response.json(
      {
        error: `${config.label} respondió ${upstream.status}`,
        detail: data?.error?.message ?? data?.message ?? data?.detail,
      },
      { status: 502 }
    )
  }

  const raw = data?.choices?.[0]?.message?.content
  if (typeof raw !== "string") {
    return Response.json(
      { error: `${config.label} no devolvió ninguna respuesta` },
      { status: 502 }
    )
  }

  return Response.json(buildTurn(config.modelo, personalidad, raw))
}
