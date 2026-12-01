import { CHATGPT_SYSTEM_PROMPT } from "@/lib/chatgpt-personality"

const OPENAI_URL = "https://api.openai.com/v1/chat/completions"
const OPENAI_MODEL = process.env.OPENAI_MODEL ?? "gpt-4o-mini"

type ChatMessage = { role: "system" | "user" | "assistant"; content: string }

export async function POST(req: Request) {
  const apiKey = process.env.OPENAI_API_KEY
  if (!apiKey) {
    return Response.json(
      { error: "Falta OPENAI_API_KEY en .env.local" },
      { status: 500 }
    )
  }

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
    upstream = await fetch(OPENAI_URL, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Authorization: `Bearer ${apiKey}`,
      },
      body: JSON.stringify({
        model: OPENAI_MODEL,
        messages: [
          { role: "system", content: CHATGPT_SYSTEM_PROMPT },
          ...messages.filter((m) => m.role !== "system"),
        ],
        stream: true,
      }),
      signal: req.signal,
    })
  } catch {
    return Response.json(
      { error: "No se pudo conectar con la API de OpenAI" },
      { status: 502 }
    )
  }

  if (!upstream.ok || !upstream.body) {
    const data = await upstream.json().catch(() => null)
    return Response.json(
      {
        error: `OpenAI respondió ${upstream.status}`,
        detail: data?.error?.message,
      },
      { status: 502 }
    )
  }

  // OpenAI devuelve Server-Sent Events; los convertimos en texto plano.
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
