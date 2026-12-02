import type { BoopFaceAction } from "boopface"

import type { Fighter } from "@/lib/fighters"

/**
 * Catálogo de los 28 estados de BoopFace que pueden usar los tres avatares.
 * El identificador es el que se pasa a avatar.play().
 *
 * - label: nombre en castellano (se muestra en la interfaz).
 * - hint: cuándo usarlo (se le da al modelo en su prompt).
 */
export const EXPRESSIONS = [
  { id: "idle", label: "Reposo", hint: "tono neutro, sin emoción marcada" },
  { id: "bored", label: "Aburrido", hint: "el debate te parece repetitivo" },
  {
    id: "waiting-spin",
    label: "Espera · giro",
    hint: "le das vueltas a algo antes de concluir",
  },
  {
    id: "waiting-wrap",
    label: "Espera · vuelta",
    hint: "cambias de enfoque o retomas otro punto",
  },
  {
    id: "waiting-wave",
    label: "Espera · ola",
    hint: "dejas una pregunta en el aire y esperas respuesta",
  },
  {
    id: "input",
    label: "Escribiendo",
    hint: "tomas nota de un dato o precisas un detalle",
  },
  {
    id: "affirm",
    label: "Asentir",
    hint: "das la razón o aceptas una evidencia convincente",
  },
  { id: "success", label: "Éxito", hint: "crees haber demostrado tu punto" },
  {
    id: "failure",
    label: "Fallo",
    hint: "reconoces un error o un argumento que no ha funcionado",
  },
  { id: "wary", label: "Recelo", hint: "pones en duda una afirmación" },
  {
    id: "inspect",
    label: "Examinar",
    hint: "examinas un dato o argumento punto por punto",
  },
  {
    id: "observe",
    label: "Observar",
    hint: "algo te interesa y quieres saber más",
  },
  { id: "think", label: "Pensar", hint: "reflexionas antes de responder" },
  {
    id: "ponder",
    label: "Cavilar",
    hint: "sopesas con calma pros y contras",
  },
  {
    id: "bow",
    label: "Reverencia",
    hint: "agradeces, saludas o reconoces un buen argumento",
  },
  {
    id: "angry",
    label: "Enfado",
    hint: "algo te parece injusto, falso o tramposo",
  },
  { id: "refuse", label: "Negar", hint: "rechazas de plano una premisa" },
  {
    id: "shake",
    label: "Apartar la vista",
    hint: "no estás de acuerdo y te desmarcas",
  },
  { id: "surprise", label: "Sorpresa", hint: "alguien dijo algo inesperado" },
  { id: "love", label: "Amor", hint: "momento amable, admiración o gratitud" },
  { id: "wink", label: "Guiño", hint: "ironía, broma o complicidad" },
  {
    id: "smug",
    label: "Presumido",
    hint: "estás segura de tu argumento y lo disfrutas",
  },
  { id: "bounce", label: "Rebote", hint: "entusiasmo o celebración" },
  {
    id: "smug-bounce",
    label: "Rebote presumido",
    hint: "orgullo tras un golpe certero",
  },
  {
    id: "dizzy",
    label: "Mareo",
    hint: "demasiados datos o un argumento enrevesado",
  },
  {
    id: "random",
    label: "Azar",
    hint: "una ocurrencia o idea inesperada",
  },
  {
    id: "sleep",
    label: "Dormir",
    hint: "lo que se ha dicho te parece soporífero",
  },
  {
    id: "wake",
    label: "Despertar",
    hint: "algo te espabila y vuelves con fuerza",
  },
] as const satisfies readonly {
  id: BoopFaceAction
  label: string
  hint: string
}[]

export type Expression = (typeof EXPRESSIONS)[number]["id"]

/** Expresión por defecto si el modelo no da una válida. */
export const DEFAULT_EXPRESSION: Expression = "idle"

const BY_ID = new Map<string, (typeof EXPRESSIONS)[number]>(
  EXPRESSIONS.map((e) => [e.id, e])
)

export function isExpression(value: unknown): value is Expression {
  return typeof value === "string" && BY_ID.has(value)
}

export function expressionLabel(id: Expression) {
  return BY_ID.get(id)?.label ?? id
}

/** Formato de respuesta que se pide a los tres modelos (va en su prompt). */
export const RESPONSE_FORMAT_INSTRUCTION = `
## Formato de respuesta (obligatorio)
Responde SIEMPRE con un único objeto JSON, sin texto antes ni después:
{"texto": "tu intervención", "expresion": "una expresión del catálogo"}

- "texto": lo que dices, en español.
- "expresion": la expresión de tu avatar en esta intervención. Elígela según el contenido de tu respuesta (por ejemplo, "wary" si pones en duda una afirmación, "affirm" si el otro aporta una evidencia convincente). Todas están disponibles para ti; decide tú cuál encaja.
- Usa solo uno de estos valores exactos:
${EXPRESSIONS.map((e) => `  - ${e.id}: ${e.hint}`).join("\n")}
`.trim()

/** Un turno del debate, tal como lo recibe la interfaz. */
export type Turn = {
  modelo: Fighter
  personalidad: string
  texto: string
  expresion: Expression
}

/** Campos del JSON que no son parte del texto. */
const KNOWN_FIELDS = new Set([
  "texto",
  "text",
  "expresion",
  "expression",
  "modelo",
  "personalidad",
])

/** Quita lo que algunos modelos añaden alrededor del JSON. */
function extractJson(raw: string) {
  const clean = raw
    .replace(/<think>[\s\S]*?<\/think>/gi, "") // razonamiento de deepseek-r1
    .replace(/```(?:json)?/gi, "")
    .trim()
  const start = clean.indexOf("{")
  const end = clean.lastIndexOf("}")
  return { clean, json: start !== -1 && end > start ? clean.slice(start, end + 1) : null }
}

/**
 * Valida la respuesta de un modelo y la convierte en un turno.
 * - Si "expresion" falta o no está en el catálogo, se usa "idle".
 * - Si la respuesta no es JSON, se conserva el texto tal cual (con "idle").
 * Se usa en el servidor (OpenAI, Mistral) y en el navegador (DeepSeek, que se
 * llama desde el navegador porque Ollama corre en el equipo del usuario).
 */
export function buildTurn(
  modelo: Fighter,
  personalidad: string,
  raw: string
): Turn {
  const { clean, json } = extractJson(raw)
  let texto = clean
  let expresion: Expression = DEFAULT_EXPRESSION

  if (json) {
    try {
      const data = JSON.parse(json) as Record<string, unknown>
      const text = data.texto ?? data.text
      if (typeof text === "string") texto = text.trim()
      // Algunos modelos ponen parte de la respuesta en otros campos
      // ("motivo", "razon"…): se añade al texto en vez de perderla.
      const extra = Object.entries(data)
        .filter(
          ([key, value]) =>
            !KNOWN_FIELDS.has(key) &&
            typeof value === "string" &&
            value.trim() &&
            !texto.includes(value.trim())
        )
        .map(([, value]) => (value as string).trim())
      if (extra.length) texto = [texto, ...extra].filter(Boolean).join("\n")
      const value =
        typeof data.expresion === "string"
          ? data.expresion.trim().toLowerCase()
          : data.expresion
      if (isExpression(value)) expresion = value
    } catch {
      // No era JSON válido: se queda el texto en bruto y "idle".
    }
  }

  return { modelo, personalidad, texto, expresion }
}

/**
 * Comprueba un turno que ya viene estructurado (respuesta de /api o el
 * debate de prueba): misma regla, expresión desconocida → "idle".
 */
export function normalizeTurn(turn: Turn): Turn {
  return {
    ...turn,
    texto: typeof turn.texto === "string" ? turn.texto : "",
    expresion: isExpression(turn.expresion)
      ? turn.expresion
      : DEFAULT_EXPRESSION,
  }
}

/** Cómo reacciona la moderadora, como árbitra, a la expresión de un debatiente. */
export const REFEREE_REACTIONS: Record<Expression, BoopFaceAction> = {
  idle: "observe",
  bored: "bored",
  "waiting-spin": "think",
  "waiting-wrap": "observe",
  "waiting-wave": "ponder",
  input: "inspect",
  affirm: "affirm",
  success: "affirm",
  failure: "ponder",
  wary: "inspect",
  inspect: "inspect",
  observe: "observe",
  think: "think",
  ponder: "ponder",
  bow: "bow",
  angry: "wary",
  refuse: "wary",
  shake: "inspect",
  surprise: "surprise",
  love: "love",
  wink: "wink",
  smug: "smug",
  bounce: "affirm",
  "smug-bounce": "smug",
  dizzy: "dizzy",
  random: "surprise",
  sleep: "bored",
  wake: "observe",
}
