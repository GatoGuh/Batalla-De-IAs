import { handleDebaterTurn } from "@/lib/debater-route"

/** Turno de ChatGPT (OpenAI): devuelve { modelo, personalidad, texto, expresion }. */
export async function POST(req: Request) {
  return handleDebaterTurn(req, {
    modelo: "openai",
    label: "OpenAI",
    url: "https://api.openai.com/v1/chat/completions",
    model: process.env.OPENAI_MODEL ?? "gpt-4o-mini",
    apiKey: process.env.OPENAI_API_KEY,
    envName: "OPENAI_API_KEY",
  })
}
