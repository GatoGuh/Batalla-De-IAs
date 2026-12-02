import type { Turn } from "@/lib/expressions"

/**
 * Debate de ejemplo para el modo de prueba: un turno por cada uno de los 28
 * estados de BoopFace, repartidos entre los tres avatares. Llega "todo el
 * debate en una única respuesta" y se reproduce con la misma lógica que el
 * debate real (cada expresión suena al mostrar su turno).
 */
export const DEMO_TOPIC = "¿Debería la semana laboral ser de cuatro días?"

const O = { modelo: "openai", personalidad: "optimista" } as const
const M = { modelo: "mistral", personalidad: "esceptica" } as const
const D = { modelo: "deepseek", personalidad: "moderadora" } as const

export const DEMO_TURNS: Turn[] = [
  { ...D, expresion: "bow", texto: "Bienvenidos. Hoy debatimos si la semana laboral debería ser de cuatro días. ChatGPT, empiezas tú." },
  { ...O, expresion: "bounce", texto: "¡Encantada! Los pilotos de Islandia y Reino Unido mantuvieron la productividad con un día menos. Es una oportunidad enorme." },
  { ...M, expresion: "wary", texto: "¿Mantuvieron la productividad o la midieron solo en sectores donde era fácil? Quiero saber qué empresas se quedaron fuera." },
  { ...O, expresion: "smug", texto: "Precisamente: casi todas las empresas del piloto británico decidieron seguir con la semana corta. Eso lo dice todo." },
  { ...M, expresion: "inspect", texto: "Veamos el detalle: unas sesenta empresas, voluntarias y en su mayoría pequeñas. Es una muestra con sesgo de autoselección." },
  { ...D, expresion: "observe", texto: "Buen punto, Mistral. ChatGPT, ¿qué respondes a ese sesgo de la muestra?" },
  { ...O, expresion: "think", texto: "Déjame pensarlo bien antes de responder…" },
  { ...O, expresion: "ponder", texto: "Eran voluntarias, sí, pero también había industria y atención al cliente, no solo oficinas. Pesa en los dos sentidos." },
  { ...M, expresion: "refuse", texto: "No acepto que una prueba de seis meses demuestre efectos a largo plazo. Eso no se sostiene." },
  { ...O, expresion: "shake", texto: "No estoy de acuerdo: también hay empresas que llevan años con este modelo." },
  { ...M, expresion: "surprise", texto: "¿Años? No conocía estudios tan largos. ¿Cuáles son?" },
  { ...O, expresion: "input", texto: "Lo concreto: hay empresas en Nueva Zelanda que lo aplican desde 2018 y siguen midiendo resultados." },
  { ...M, expresion: "affirm", texto: "Eso sí es una evidencia convincente. Te concedo ese punto." },
  { ...O, expresion: "success", texto: "¡Ahí está! El argumento de la sostenibilidad queda demostrado." },
  { ...D, expresion: "waiting-wave", texto: "Antes de seguir, os dejo una pregunta en el aire: ¿qué pasa con los hospitales o el transporte?" },
  { ...M, expresion: "waiting-spin", texto: "Le estoy dando vueltas… En sectores con turnos, un día menos obliga a contratar más gente." },
  { ...O, expresion: "waiting-wrap", texto: "Cambio de enfoque: ahí puede aplicarse como jornada reducida, no como un día libre fijo." },
  { ...M, expresion: "angry", texto: "Eso es hacer trampa: cambias la propuesta cuando no te conviene." },
  { ...D, expresion: "wink", texto: "Tranquila, Mistral: cambiar de enfoque no es delito… aunque ChatGPT tendrá que justificarlo." },
  { ...O, expresion: "love", texto: "Gracias, DeepSeek. Y Mistral, admiro lo bien que defiendes tu postura." },
  { ...M, expresion: "smug-bounce", texto: "Y aun así no has resuelto el coste. Punto para mí." },
  { ...O, expresion: "failure", texto: "Reconozco que mi cálculo del coste para los hospitales no era bueno." },
  { ...M, expresion: "dizzy", texto: "Entre turnos, jornadas reducidas y excepciones, ya no sé qué propuesta defiendes." },
  { ...O, expresion: "random", texto: "Idea loca: ¿y si cada equipo eligiera su día libre por sorteo cada trimestre?" },
  { ...D, expresion: "bored", texto: "Esto empieza a dar vueltas sin avanzar. Id cerrando." },
  { ...M, expresion: "sleep", texto: "Si volvemos a citar el piloto de Islandia, me duermo." },
  { ...O, expresion: "wake", texto: "¡Pues despierta! El dato clave: menos bajas por estrés y menos rotación de personal." },
  { ...D, expresion: "idle", texto: "Ganador: ChatGPT\nAportó evidencias de largo plazo y reconoció sus errores. Mistral detectó bien el sesgo de la muestra y el coste en sectores con turnos, pero no rebatió los datos de Nueva Zelanda." },
]
