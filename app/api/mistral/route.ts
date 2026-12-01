import {
  MISTRAL_MEDIATE_INSTRUCTION,
  MISTRAL_SYSTEM_PROMPT,
  MISTRAL_VERDICT_INSTRUCTION,
} from "@/lib/mistral-personality"

const MISTRAL_URL = "https://api.mistral.ai/v1/chat/completions"
const MISTRAL_MODEL = process.env.MISTRAL_MODEL ?? "mistral-small-latest"

type ChatMessage = { role: "system" | "user" | "assistant"; content: string }

/** "mediate": revisa la ronda y decide si intervenir. "verdict": decide el ganador. */
type Mode = "mediate" | "verdict"

const INSTRUCTIONS: Record<Mode, string> = {
  mediate: MISTRAL_MEDIATE_INSTRUCTION,
  verdict: MISTRAL_VERDICT_INSTRUCTION,
}

/** Une mensajes seguidos del mismo rol (la API de Mistral es estricta con la alternancia). */
function mergeConsecutive(messages: ChatMessage[]) {
  const merged: ChatMessage[] = []
  for (const m of messages) {
    const last = merged.at(-1)
    if (last && last.role === m.role) last.content += `\n\n${m.content}`
    else merged.push({ ...m })
  }
  return merged
}

export async function POST(req: Request) {
  const apiKey = process.env.MISTRAL_API_KEY
  if (!apiKey) {
    return Response.json(
      { error: "Falta MISTRAL_API_KEY en .env.local" },
      { status: 500 }
    )
  }

  let messages: ChatMessage[]
  let mode: Mode
  try {
    const body = await req.json()
    messages = body.messages
    mode = body.mode ?? "mediate"
    if (!Array.isArray(messages) || messages.length === 0) throw new Error()
    if (!(mode in INSTRUCTIONS)) throw new Error()
  } catch {
    return Response.json(
      { error: "Se esperaba { messages: [{ role, content }], mode?: \"mediate\" | \"verdict\" }" },
      { status: 400 }
    )
  }

  let upstream: Response
  try {
    upstream = await fetch(MISTRAL_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: MISTRAL_MODEL,
        messages: [
          { role: "system", content: MISTRAL_SYSTEM_PROMPT },
          ...mergeConsecutive([
            ...messages.filter((m) => m.role !== "system"),
            // La instrucción va al final como "user": así la conversación
            // nunca termina en "assistant", algo que la API de Mistral rechaza.
            { role: "user", content: INSTRUCTIONS[mode] },
          ]),
        ],
        stream: true,
      }),
      signal: req.signal,
    })
  } catch {
    return Response.json(
      { error: "No se pudo conectar con la API de Mistral" },
      { status: 502 }
    )
  }

  if (!upstream.ok || !upstream.body) {
    const data = await upstream.json().catch(() => null)
    return Response.json(
      {
        error: `Mistral respondió ${upstream.status}`,
        detail: data?.message ?? data?.error?.message ?? data?.detail,
      },
      { status: 502 }
    )
  }

  // Mistral devuelve Server-Sent Events (formato compatible con OpenAI); los convertimos en texto plano.
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let buffer = ""

  const emit = (line: string, controller: TransformStreamDefaultController<Uint8Array>) => {
    const data = line.replace(/^data:\s*/, "").trim()
    if (!data || data === "[DONE]" || !line.startsWith("data:")) return
    const text = JSON.parse(data).choices?.[0]?.delta?.content
    if (text) controller.enqueue(encoder.encode(text))
  }

  const stream = upstream.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        const lines = buffer.split("\n")
        buffer = lines.pop() ?? ""
        for (const line of lines) emit(line, controller)
      },
      flush(controller) {
        emit(buffer, controller)
      },
    })
  )

  return new Response(stream, {
    headers: {
      "Content-Type": "text/plain; charset=utf-8",
      "Cache-Control": "no-cache",
    },
  })
}
