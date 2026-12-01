import { DEEPSEEK_SYSTEM_PROMPT } from "@/lib/deepseek-personality"

const OLLAMA_URL = process.env.OLLAMA_URL ?? "http://localhost:11434"
const OLLAMA_MODEL = process.env.OLLAMA_MODEL ?? "deepseek-r1:8b"

type ChatMessage = { role: "system" | "user" | "assistant"; content: string }

export async function POST(req: Request) {
  let messages: ChatMessage[]
  try {
    const body = await req.json()
    messages = body.messages
    if (!Array.isArray(messages) || messages.length === 0) throw new Error()
  } catch {
    return Response.json(
      { error: "Se esperaba { messages: [{ role, content }] }" },
      { status: 400 }
    )
  }

  let upstream: Response
  try {
    upstream = await fetch(`${OLLAMA_URL}/api/chat`, {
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
      signal: req.signal,
    })
  } catch {
    return Response.json(
      { error: `No se pudo conectar con Ollama en ${OLLAMA_URL}` },
      { status: 502 }
    )
  }

  if (!upstream.ok || !upstream.body) {
    const detail = await upstream.text().catch(() => "")
    return Response.json(
      { error: `Ollama respondió ${upstream.status}`, detail },
      { status: 502 }
    )
  }

  // Ollama devuelve NDJSON; lo convertimos en un stream de texto plano.
  const decoder = new TextDecoder()
  const encoder = new TextEncoder()
  let buffer = ""

  const stream = upstream.body.pipeThrough(
    new TransformStream<Uint8Array, Uint8Array>({
      transform(chunk, controller) {
        buffer += decoder.decode(chunk, { stream: true })
        const lines = buffer.split("\n")
        buffer = lines.pop() ?? ""
        for (const line of lines) {
          if (!line.trim()) continue
          const data = JSON.parse(line)
          const text = data.message?.content
          if (text) controller.enqueue(encoder.encode(text))
        }
      },
      flush(controller) {
        if (!buffer.trim()) return
        const text = JSON.parse(buffer).message?.content
        if (text) controller.enqueue(encoder.encode(text))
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
