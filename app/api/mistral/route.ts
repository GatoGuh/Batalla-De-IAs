import { handleDebaterTurn } from "@/lib/debater-route"

/** Turno de Mistral: devuelve { modelo, personalidad, texto, expresion }. */
export async function POST(req: Request) {
  return handleDebaterTurn(req, {
    modelo: "mistral",
    label: "Mistral",
    url: "https://api.mistral.ai/v1/chat/completions",
    model: process.env.MISTRAL_MODEL ?? "mistral-small-latest",
    apiKey: process.env.MISTRAL_API_KEY,
    envName: "MISTRAL_API_KEY",
  })
}
