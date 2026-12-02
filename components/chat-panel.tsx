"use client"

import {
  useEffect,
  useEffectEvent,
  useRef,
  useState,
  useSyncExternalStore,
} from "react"
import Link from "next/link"
import {
  RiArrowDownSLine,
  RiArrowLeftSLine,
  RiArrowRightSLine,
  RiPauseFill,
  RiPlayFill,
  RiSkipForwardFill,
  RiTrophyFill,
} from "@remixicon/react"

import { FighterAvatar } from "@/components/fighter-avatar"
import { NeuInput } from "@/components/neu-input"
import { PersonalitySelect } from "@/components/personality-select"
import { cueAvatar, playExpression } from "@/lib/avatars"
import { DEMO_TOPIC, DEMO_TURNS } from "@/lib/demo-debate"
import { expressionLabel, normalizeTurn, type Turn } from "@/lib/expressions"
import {
  DEBATERS,
  FIGHTERS,
  MODERATOR,
  type Debater,
  type Fighter,
} from "@/lib/fighters"
import { PERSONALITIES, type Personality } from "@/lib/personalities"
import { MODERATOR_END, MODERATOR_PASS } from "@/lib/prompts"
import { setSpeaker } from "@/lib/stage"
import { splitVerdict } from "@/lib/verdict"
import { requestTurn, type ChatMessage, type ModeratorMode } from "@/lib/turns"

type Speaker = "user" | Fighter

type Message = {
  id: string
  speaker: Speaker
  /** Texto mostrado (crece con el efecto de escritura). */
  content: string
  /** Turno completo y validado (solo en las intervenciones de las IAs). */
  turn?: Turn
  /** Esperando la respuesta del modelo. */
  pending?: boolean
  error?: boolean
  /** Conclusión final de la moderadora. */
  verdict?: boolean
}

/** Rondas máximas por tema (cada ronda = un turno de cada debatiente). */
const MAX_ROUNDS = 5
/** Tiempo que se muestra cada turno en la reproducción automática de la prueba. */
const DEMO_STEP_MS = 2600

const DEFAULT_PERSONALITIES: Record<Debater, Personality> = {
  openai: "optimista",
  mistral: "esceptica",
}

/* --------------------------------- Utilidades -------------------------------- */

const SIGNALS = [MODERATOR_PASS, MODERATOR_END]
const SIGNAL_TAG = /[*_]*\[\s*(?:PASA|VEREDICTO)\s*\][*_]*/gi

/**
 * Separa las señales de la moderadora ([PASA], [VEREDICTO]) del texto. Los
 * modelos a veces las ponen junto a una intervención, así que se buscan en
 * cualquier parte y nunca se muestran.
 */
function splitSignals(text: string): { text: string; signal?: string } {
  const signal = /\[\s*VEREDICTO\s*\]/i.test(text)
    ? MODERATOR_END
    : /\[\s*PASA\s*\]/i.test(text)
      ? MODERATOR_PASS
      : undefined
  const clean = text
    .replace(SIGNAL_TAG, " ")
    .replace(/[ \t]{2,}/g, " ")
    .trim()
  return { text: clean, signal: SIGNALS.find((s) => s === signal) }
}

function speakerLabel(fighter: Fighter) {
  const { name, role } = FIGHTERS[fighter]
  return role === "moderator" ? `${name} (moderadora)` : name
}

/**
 * Historial desde el punto de vista de una IA: sus turnos son "assistant" (en
 * el mismo JSON que se le pide, para que mantenga el formato) y el resto "user".
 */
function toHistory(messages: Message[], self: Fighter): ChatMessage[] {
  return messages
    .filter((m) => !m.error && !m.pending && (m.turn || m.speaker === "user"))
    .map((m) => {
      if (m.speaker === "user")
        return { role: "user", content: `[Pregunta del público]: ${m.content}` }
      const turn = m.turn!
      if (m.speaker === self)
        return {
          role: "assistant",
          content: JSON.stringify({
            texto: turn.texto,
            expresion: turn.expresion,
          }),
        }
      return {
        role: "user",
        content: `[${speakerLabel(m.speaker)}]: ${turn.texto}`,
      }
    })
}

/** Al empezar un turno: quien habla se pone a pensar y el resto observa. */
function cueTurnStart(speaker: Fighter) {
  for (const f of Object.keys(FIGHTERS) as Fighter[])
    cueAvatar(f, f === speaker ? "thinking" : "observe")
}

/** Tras la conclusión, cada debatiente celebra, se hunde o asiente (empate). */
function cueVerdict(texto: string) {
  const { winner } = splitVerdict(texto)
  for (const d of DEBATERS)
    cueAvatar(d, !winner ? "tie" : winner === d ? "win" : "lose")
}

/**
 * Lo que pasa al mostrar un turno, igual en el debate real y en la prueba:
 * el avatar de su modelo ejecuta avatar.play(turno.expresion) y el fondo pasa
 * a su color y dirección.
 */
function playTurn(turn: Turn, verdict?: boolean) {
  playExpression(turn.modelo, turn.expresion)
  setSpeaker(turn.modelo)
  if (verdict) cueVerdict(turn.texto)
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms))

function useMediaQuery(query: string) {
  return useSyncExternalStore(
    (onChange) => {
      const media = window.matchMedia(query)
      media.addEventListener("change", onChange)
      return () => media.removeEventListener("change", onChange)
    },
    () => window.matchMedia(query).matches,
    () => false
  )
}

function demoMessages(): Message[] {
  return [
    { id: "demo-topic", speaker: "user", content: DEMO_TOPIC },
    ...DEMO_TURNS.map((raw, i) => {
      // Misma validación que los turnos reales.
      const turn = normalizeTurn(raw)
      return {
        id: `demo-${i}`,
        speaker: turn.modelo,
        content: turn.texto,
        turn,
        verdict: i === DEMO_TURNS.length - 1,
      }
    }),
  ]
}

/* ---------------------------------- Panel ---------------------------------- */

export function ChatPanel({ demo = false }: { demo?: boolean }) {
  const [messages, setMessages] = useState<Message[]>(() =>
    demo ? demoMessages() : []
  )
  const [visibleId, setVisibleId] = useState<string | null>(() =>
    demo ? "demo-0" : null
  )
  const [thinking, setThinking] = useState<Fighter | null>(null)
  const [running, setRunning] = useState(false)
  const [round, setRound] = useState(0)
  const [personalities, setPersonalities] = useState(DEFAULT_PERSONALITIES)
  const [autoplay, setAutoplay] = useState(demo)

  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  /** true: al llegar un turno nuevo, pasa a ser el turno visible. */
  const followRef = useRef(true)
  /** true: el diálogo está pegado al final y se desplaza solo con el texto nuevo. */
  const stickRef = useRef(true)
  const lastTopRef = useRef(0)
  /** El próximo turno visible lo eligió la app (no quien lee). */
  const autoShowRef = useRef(false)
  /** Quien lee subió para releer: se deja de desplazar solo. */
  const [detached, setDetached] = useState(false)

  const reducedMotion = useMediaQuery("(prefers-reduced-motion: reduce)")
  const narrow = useMediaQuery("(max-width: 639px)")

  // Turnos navegables: las intervenciones de las IAs ya recibidas.
  const turns = messages.filter((m) => m.turn && !m.error)
  const visibleIndex = turns.findIndex((m) => m.id === visibleId)
  const visible = visibleIndex >= 0 ? turns[visibleIndex] : null
  const active: Fighter | null = thinking ?? visible?.turn?.modelo ?? null

  /** Muestra un turno: lo marca como visible y reproduce su expresión. */
  function showTurn(message: Message) {
    if (!message.turn) return
    setVisibleId(message.id)
    playTurn(message.turn, message.verdict)
  }

  function goTo(index: number) {
    const target = turns[Math.max(0, Math.min(turns.length - 1, index))]
    if (!target) return
    followRef.current = target === turns.at(-1)
    showTurn(target)
  }

  // En la prueba, el primer turno se reproduce al cargar (los avatares lo
  // ejecutan en cuanto están listos).
  const playFirstDemoTurn = useEffectEvent(() => {
    const first = turns[0]
    if (first?.turn) playTurn(first.turn, first.verdict)
  })
  useEffect(() => {
    if (demo) playFirstDemoTurn()
  }, [demo])

  // Reproducción automática de la prueba: avanza un turno cada pocos segundos.
  const advanceDemo = useEffectEvent(() => {
    if (visibleIndex >= turns.length - 1) setAutoplay(false)
    else goTo(visibleIndex + 1)
  })
  useEffect(() => {
    if (!autoplay) return
    const timer = setTimeout(advanceDemo, DEMO_STEP_MS)
    return () => clearTimeout(timer)
  }, [autoplay, visibleId])

  // El turno visible siempre a la vista (salvo si la app lo cambió sola
  // mientras quien lee está releyendo más arriba).
  useEffect(() => {
    const auto = autoShowRef.current
    autoShowRef.current = false
    if (!visibleId || (auto && !stickRef.current)) return
    document
      .getElementById(`turn-${visibleId}`)
      ?.scrollIntoView({
        block: "nearest",
        behavior: reducedMotion ? "auto" : "smooth",
      })
  }, [visibleId, reducedMotion])

  // Mientras se sigue el debate en directo, el texto nuevo queda a la vista.
  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current && running) el.scrollTop = el.scrollHeight
  }, [messages, running])

  /**
   * Si quien lee sube, el diálogo deja de bajar solo; al volver al final, se
   * vuelve a pegar. Que crezca el texto no mueve scrollTop, así que solo una
   * subida real despega.
   */
  function handleScroll() {
    const el = scrollRef.current
    if (!el) return
    const top = el.scrollTop
    const atBottom = el.scrollHeight - top - el.clientHeight < 48
    if (atBottom) stickRef.current = true
    else if (top < lastTopRef.current - 2) stickRef.current = false
    lastTopRef.current = top
    setDetached(!stickRef.current)
  }

  function scrollToEnd() {
    const el = scrollRef.current
    if (!el) return
    stickRef.current = true
    setDetached(false)
    el.scrollTo({
      top: el.scrollHeight,
      behavior: reducedMotion ? "auto" : "smooth",
    })
  }

  /* ------------------------------ Debate real ----------------------------- */

  /** Escribe el texto de un turno letra a letra (al instante con movimiento reducido). */
  async function typeOut(id: string, text: string, abort: AbortSignal) {
    const set = (content: string) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, content } : m))
      )
    if (reducedMotion) return set(text)
    const step = Math.max(2, Math.ceil(text.length / 120)) // máx. ~2 s por turno
    for (let i = step; i < text.length; i += step) {
      if (abort.aborted) break
      set(text.slice(0, i))
      await wait(16)
    }
    set(text)
  }

  /**
   * Pide un turno, lo muestra y reproduce su expresión. Devuelve null si se
   * paró el debate o si la moderadora solo respondió con una señal.
   */
  async function takeTurn(
    fighter: Fighter,
    history: Message[],
    abort: AbortSignal,
    mode?: ModeratorMode
  ): Promise<{ message: Message | null; signal?: string }> {
    const id = crypto.randomUUID()
    const verdict = mode === "verdict"
    setMessages((prev) => [
      ...prev,
      { id, speaker: fighter, content: "", pending: true, verdict },
    ])
    const update = (patch: Partial<Message>) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
      )
    const remove = () => setMessages((prev) => prev.filter((m) => m.id !== id))

    cueTurnStart(fighter)
    setSpeaker(fighter)
    setThinking(fighter)

    try {
      const turn = await requestTurn(fighter, toHistory(history, fighter), {
        signal: abort,
        personalidad: fighter === MODERATOR ? undefined : personalities[fighter],
        mode,
      })
      setThinking(null)

      const { text, signal } = mode
        ? splitSignals(turn.texto)
        : { text: turn.texto, signal: undefined }
      // Solo una señal de la moderadora: no hay intervención que mostrar.
      if (mode === "mediate" && !text) {
        remove()
        cueAvatar(fighter, "idle")
        return { message: null, signal }
      }

      const full: Message = {
        id,
        speaker: fighter,
        content: text,
        turn: { ...turn, texto: text },
        verdict,
      }
      update({ pending: false, turn: full.turn, content: "" })
      if (followRef.current) {
        autoShowRef.current = true
        showTurn(full)
      }
      else cueAvatar(fighter, "idle") // se está revisando otro turno
      await typeOut(id, text, abort)

      return {
        message: full,
        signal: signal === MODERATOR_END ? signal : undefined,
      }
    } catch (err) {
      setThinking(null)
      if (abort.aborted) {
        cueAvatar(fighter, "idle")
        remove()
        return { message: null }
      }
      cueAvatar(fighter, "error")
      const msg = err instanceof Error ? err.message : "Error desconocido"
      update({ pending: false, error: true, content: msg })
      return {
        message: { id, speaker: fighter, content: msg, error: true },
      }
    }
  }

  /**
   * El público lanza una pregunta y ChatGPT y Mistral debaten por turnos con
   * la personalidad elegida. Tras cada ronda, DeepSeek (moderadora) decide si
   * intervenir, pasar o dar el debate por decidido; al acabar, dicta la
   * conclusión. Si falla un debatiente, el debate se para; si falla la
   * moderadora, sigue sin ella.
   */
  async function send(text: string) {
    const question: Message = {
      id: crypto.randomUUID(),
      speaker: "user",
      content: text,
    }
    let history = [...messages, question]
    followRef.current = true
    stickRef.current = true
    setDetached(false)
    setMessages(history)
    setRunning(true)

    const controller = new AbortController()
    abortRef.current = controller
    const abort = controller.signal

    let moderatorOk = true
    let debaterFailed = false

    debate: for (let r = 1; r <= MAX_ROUNDS; r++) {
      setRound(r)

      for (const fighter of DEBATERS) {
        if (abort.aborted) break debate
        const { message } = await takeTurn(fighter, history, abort)
        if (!message) break debate
        if (message.error) {
          debaterFailed = true
          break debate
        }
        history = [...history, message]
      }

      // Tras la última ronda no hace falta revisión: viene la conclusión.
      if (!moderatorOk || r === MAX_ROUNDS || abort.aborted) continue

      const { message, signal } = await takeTurn(
        MODERATOR,
        history,
        abort,
        "mediate"
      )
      if (message?.error) moderatorOk = false
      else if (message) history = [...history, message]
      if (signal === MODERATOR_END) break
    }

    if (moderatorOk && !debaterFailed && !abort.aborted) {
      await takeTurn(MODERATOR, history, abort, "verdict")
    } else if (abort.aborted) {
      for (const f of Object.keys(FIGHTERS) as Fighter[]) cueAvatar(f, "idle")
    }

    abortRef.current = null
    setRunning(false)
  }

  function stop() {
    abortRef.current?.abort()
  }

  /* --------------------------------- Vista -------------------------------- */

  function handleKeys(e: React.KeyboardEvent) {
    if (e.key === "ArrowLeft") goTo(visibleIndex - 1)
    else if (e.key === "ArrowRight") goTo(visibleIndex + 1)
    else return
    e.preventDefault()
    setAutoplay(false)
  }

  const avatarSize = narrow ? 52 : 72

  return (
    <>
      {/* Cabecera: los tres avatares; se resalta quién tiene el turno */}
      <header className="grid grid-cols-[1fr_auto_1fr] items-start gap-2">
        <Contender
          fighter="openai"
          size={avatarSize}
          active={active}
          thinking={thinking}
          personality={personalities.openai}
          locked={running || demo}
          onPersonality={(p) => setPersonalities((s) => ({ ...s, openai: p }))}
        />
        <ModeratorSlot size={avatarSize} active={active} thinking={thinking} />
        <Contender
          fighter="mistral"
          size={avatarSize}
          active={active}
          thinking={thinking}
          personality={personalities.mistral}
          locked={running || demo}
          onPersonality={(p) => setPersonalities((s) => ({ ...s, mistral: p }))}
        />
      </header>

      {/* Quién habla, en texto (también con movimiento reducido) */}
      <p className="sr-only" aria-live="polite">
        {thinking
          ? `${speakerLabel(thinking)} está pensando`
          : visible?.turn
            ? `Turno de ${speakerLabel(visible.turn.modelo)}`
            : ""}
      </p>

      {/* Diálogo */}
      <div className="relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem] neu-inset">
        {messages.length === 0 ? (
          <EmptyState />
        ) : (
          <div
            ref={scrollRef}
            tabIndex={0}
            onKeyDown={handleKeys}
            onScroll={handleScroll}
            aria-label="Diálogo del debate. Usa las flechas para recorrer los turnos."
            className="neu-scroll flex flex-1 flex-col gap-3 overflow-y-auto py-4 pr-2 pl-3 outline-none sm:gap-4 sm:py-5 sm:pl-5"
          >
            {messages.map((m) => (
              <Bubble
                key={m.id}
                message={m}
                isVisible={m.id === visibleId}
                onSelect={() => {
                  followRef.current = m === turns.at(-1)
                  setAutoplay(false)
                  showTurn(m)
                }}
              />
            ))}
          </div>
        )}
        {detached && running && (
          <button
            type="button"
            onClick={scrollToEnd}
            className="absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 items-center gap-1 rounded-full px-3 py-1.5 text-xs font-semibold text-[var(--neu-text)] neu-raised-sm active:neu-inset-sm"
          >
            <RiArrowDownSLine className="size-4" />
            Ir al final
          </button>
        )}
      </div>

      {/* Navegación por turnos */}
      {turns.length > 0 && (
        <TurnNavigator
          index={visibleIndex}
          total={turns.length}
          visible={visible?.turn ?? null}
          demo={demo}
          autoplay={autoplay}
          onPrev={() => {
            setAutoplay(false)
            goTo(visibleIndex - 1)
          }}
          onNext={() => {
            setAutoplay(false)
            goTo(visibleIndex + 1)
          }}
          onLast={() => {
            setAutoplay(false)
            goTo(turns.length - 1)
          }}
          onToggleAutoplay={() => {
            if (!autoplay && visibleIndex >= turns.length - 1) goTo(0)
            setAutoplay((a) => !a)
          }}
        />
      )}

      {demo ? (
        <p className="text-center text-xs text-[var(--neu-muted)]">
          Debate de ejemplo con un turno por cada una de las 28 expresiones.
        </p>
      ) : (
        <NeuInput running={running} onSubmit={send} onStop={stop} />
      )}

      <footer className="flex items-center justify-between gap-2 px-2 text-xs text-[var(--neu-muted)]">
        {demo ? (
          <Link
            href="/"
            className="rounded-full px-3 py-1.5 font-semibold text-[var(--neu-text)] neu-raised-sm active:neu-inset-sm"
          >
            ← Volver al debate
          </Link>
        ) : (
          <Link
            href="/prueba"
            className="rounded-full px-3 py-1.5 font-semibold text-[var(--neu-text)] neu-raised-sm active:neu-inset-sm"
          >
            Prueba · 28 expresiones
          </Link>
        )}
        <span className="flex items-center gap-1.5">
          {running && (
            <span className="size-1.5 animate-pulse rounded-full bg-red-500 motion-reduce:animate-none" />
          )}
          {demo ? "Modo de prueba" : `Ronda ${round} / ${MAX_ROUNDS}`}
        </span>
      </footer>
    </>
  )
}

/* -------------------------------- Cabecera -------------------------------- */

function StatusChip({
  fighter,
  active,
  thinking,
}: {
  fighter: Fighter
  active: Fighter | null
  thinking: Fighter | null
}) {
  if (active !== fighter) return null
  const color = FIGHTERS[fighter].color
  return (
    <span
      className="inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[10px] font-bold tracking-wide text-white uppercase"
      style={{ backgroundColor: color }}
    >
      {thinking === fighter ? "Pensando…" : "Habla"}
    </span>
  )
}

function Contender({
  fighter,
  size,
  active,
  thinking,
  personality,
  locked,
  onPersonality,
}: {
  fighter: Debater
  size: number
  active: Fighter | null
  thinking: Fighter | null
  personality: Personality
  locked: boolean
  onPersonality: (p: Personality) => void
}) {
  const { name, vendor, color } = FIGHTERS[fighter]
  const dimmed = active !== null && active !== fighter

  return (
    <div
      className={`flex min-w-0 flex-col items-center gap-1.5 text-center transition-opacity ${dimmed ? "opacity-55" : ""}`}
    >
      <FighterAvatar fighter={fighter} size={size} />
      <p
        className="max-w-full truncate font-heading text-sm font-bold underline-offset-4"
        style={
          active === fighter
            ? { textDecoration: "underline", textDecorationColor: color }
            : undefined
        }
      >
        {name}
        <span className="sr-only"> ({vendor})</span>
      </p>
      <PersonalitySelect
        value={personality}
        onChange={onPersonality}
        disabled={locked}
        color={color}
        label={`Personalidad de ${name}`}
      />
      <StatusChip fighter={fighter} active={active} thinking={thinking} />
    </div>
  )
}

/** DeepSeek, la moderadora, en el centro. */
function ModeratorSlot({
  size,
  active,
  thinking,
}: {
  size: number
  active: Fighter | null
  thinking: Fighter | null
}) {
  const { name, color, Icon } = FIGHTERS[MODERATOR]
  const dimmed = active !== null && active !== MODERATOR

  return (
    <div
      className={`flex flex-col items-center gap-1.5 text-center transition-opacity ${dimmed ? "opacity-55" : ""}`}
    >
      <FighterAvatar fighter={MODERATOR} size={size} />
      <p
        className="font-heading text-sm font-bold underline-offset-4"
        style={
          active === MODERATOR
            ? { textDecoration: "underline", textDecorationColor: color }
            : undefined
        }
      >
        {name}
      </p>
      <span
        className="flex items-center gap-1 rounded-full px-2 py-1 text-[11px] font-bold neu-raised-sm"
        style={{ color }}
      >
        <Icon className="size-3.5" />
        Moderadora
      </span>
      <StatusChip fighter={MODERATOR} active={active} thinking={thinking} />
    </div>
  )
}

/* --------------------------- Navegación por turnos --------------------------- */

function TurnNavigator({
  index,
  total,
  visible,
  demo,
  autoplay,
  onPrev,
  onNext,
  onLast,
  onToggleAutoplay,
}: {
  index: number
  total: number
  visible: Turn | null
  demo: boolean
  autoplay: boolean
  onPrev: () => void
  onNext: () => void
  onLast: () => void
  onToggleAutoplay: () => void
}) {
  const button =
    "flex size-9 shrink-0 items-center justify-center rounded-xl text-[var(--neu-text)] neu-raised-sm transition-all active:neu-inset-sm disabled:opacity-40"

  return (
    <nav
      aria-label="Turnos del debate"
      className="flex items-center gap-2 px-1"
    >
      <button
        type="button"
        onClick={onPrev}
        disabled={index <= 0}
        aria-label="Turno anterior"
        className={button}
      >
        <RiArrowLeftSLine className="size-5" />
      </button>
      <p className="min-w-0 flex-1 truncate text-center text-xs text-[var(--neu-muted)]">
        {visible ? (
          <>
            Turno <b className="text-[var(--neu-text)]">{index + 1}</b> de{" "}
            {total} ·{" "}
            <b style={{ color: FIGHTERS[visible.modelo].color }}>
              {FIGHTERS[visible.modelo].name}
            </b>{" "}
            · {expressionLabel(visible.expresion)}
          </>
        ) : (
          `${total} turnos`
        )}
      </p>
      <button
        type="button"
        onClick={onNext}
        disabled={index >= total - 1}
        aria-label="Turno siguiente"
        className={button}
      >
        <RiArrowRightSLine className="size-5" />
      </button>
      {demo ? (
        <button
          type="button"
          onClick={onToggleAutoplay}
          aria-label={autoplay ? "Pausar reproducción" : "Reproducir"}
          className={button}
        >
          {autoplay ? (
            <RiPauseFill className="size-4" />
          ) : (
            <RiPlayFill className="size-4" />
          )}
        </button>
      ) : (
        <button
          type="button"
          onClick={onLast}
          disabled={index === total - 1}
          aria-label="Último turno"
          className={button}
        >
          <RiSkipForwardFill className="size-4" />
        </button>
      )}
    </nav>
  )
}

/* -------------------------------- Mensajes -------------------------------- */

function Bubble({
  message,
  isVisible,
  onSelect,
}: {
  message: Message
  isVisible: boolean
  onSelect: () => void
}) {
  if (message.speaker === "user") return <Question text={message.content} />

  const fighter = message.speaker
  const { name, color, Icon, role } = FIGHTERS[fighter]
  const turn = message.turn

  if (message.verdict && turn) {
    return (
      <Conclusion
        message={message}
        isVisible={isVisible}
        onSelect={onSelect}
      />
    )
  }

  const moderator = role === "moderator"
  const selectable = Boolean(turn && !message.error)

  return (
    <div
      id={`turn-${message.id}`}
      className={`flex items-end gap-2 ${moderator ? "justify-center px-1" : fighter === "mistral" ? "flex-row-reverse" : ""}`}
    >
      {!moderator && (
        <div
          className="flex size-8 shrink-0 items-center justify-center rounded-xl neu-raised-sm"
          style={{ color }}
        >
          <Icon className="size-4" />
        </div>
      )}
      <button
        type="button"
        onClick={selectable ? onSelect : undefined}
        disabled={!selectable}
        aria-current={isVisible ? "step" : undefined}
        className={`rounded-2xl px-4 py-3 text-left text-sm leading-relaxed whitespace-pre-wrap neu-raised-sm transition-shadow ${
          moderator ? "w-full border-t-2 text-center" : "max-w-[82%]"
        } ${message.error ? "text-red-500" : ""} ${selectable ? "cursor-pointer" : "cursor-default"}`}
        style={{
          borderColor: moderator ? color : undefined,
          outline: isVisible ? `2px solid ${color}` : undefined,
          outlineOffset: 3,
        }}
      >
        <span
          className={`mb-1 flex flex-wrap items-center gap-x-2 gap-y-0.5 font-heading text-xs font-bold ${moderator ? "justify-center" : ""}`}
          style={{ color }}
        >
          {moderator && <Icon className="size-3.5" />}
          {moderator ? `${name} · Moderadora` : name}
          {turn && !moderator && (
            <span className="font-normal text-[var(--neu-muted)]">
              {PERSONALITIES[turn.personalidad as Personality]?.label ??
                turn.personalidad}
            </span>
          )}
        </span>
        {message.pending ? (
          <TypingDots />
        ) : (
          <span className="block">{message.content}</span>
        )}
        {turn && !message.pending && <ExpressionTag turn={turn} />}
      </button>
    </div>
  )
}

/** La expresión que el modelo eligió para el turno. */
function ExpressionTag({ turn }: { turn: Turn }) {
  return (
    <span className="mt-1.5 block text-[10px] text-[var(--neu-muted)]">
      Expresión: {expressionLabel(turn.expresion)} ·{" "}
      <code className="font-mono">{turn.expresion}</code>
    </span>
  )
}

/** La pregunta del debate: lo primero que se lee. */
function Question({ text }: { text: string }) {
  return (
    <div className="mx-auto w-full max-w-[92%] rounded-2xl px-4 py-3 text-center neu-raised-sm">
      <p className="mb-1 font-heading text-[11px] font-bold tracking-widest text-[var(--neu-muted)] uppercase">
        Pregunta
      </p>
      <p className="font-heading text-base leading-snug font-semibold text-[var(--neu-text)]">
        {text}
      </p>
    </div>
  )
}

/** Conclusión de DeepSeek: destacada para encontrarla de un vistazo. */
function Conclusion({
  message,
  isVisible,
  onSelect,
}: {
  message: Message
  isVisible: boolean
  onSelect: () => void
}) {
  const { name, color } = FIGHTERS[MODERATOR]
  const turn = message.turn!
  // "Ganador: X" / "Empate" va en la insignia; debajo, el porqué. El texto
  // completo da el ganador; el que se está escribiendo, el motivo.
  const { winner, tie } = splitVerdict(turn.texto)
  const { reason } = splitVerdict(message.content)

  return (
    <div id={`turn-${message.id}`} className="px-1">
      <button
        type="button"
        onClick={onSelect}
        aria-current={isVisible ? "step" : undefined}
        className="w-full rounded-3xl border-2 px-5 py-4 text-center neu-raised"
        style={{
          borderColor: color,
          outline: isVisible ? `2px solid ${color}` : undefined,
          outlineOffset: 3,
        }}
      >
        <span
          className="mb-2 flex items-center justify-center gap-1.5 font-heading text-xs font-bold tracking-widest uppercase"
          style={{ color }}
        >
          <RiTrophyFill className="size-4" />
          Conclusión de {name}
        </span>
        <span
          className="mb-2 inline-block rounded-full px-3 py-1 font-heading text-sm font-bold text-white"
          style={{
            backgroundColor: winner ? FIGHTERS[winner].color : color,
          }}
        >
          {winner ? `Gana ${FIGHTERS[winner].name}` : tie ? "Empate" : "Veredicto"}
        </span>
        {reason && (
          <span className="mb-1 block text-[11px] font-bold tracking-wide text-[var(--neu-muted)] uppercase">
            Por qué
          </span>
        )}
        <span className="block text-sm leading-relaxed whitespace-pre-wrap">
          {reason}
        </span>
        <ExpressionTag turn={turn} />
      </button>
    </div>
  )
}

function TypingDots() {
  return (
    <span className="inline-flex items-center gap-1 py-1" aria-label="Pensando">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-[var(--neu-muted)] motion-reduce:animate-none"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center">
      <p className="font-heading text-lg font-semibold">
        ¿Sobre qué debatimos?
      </p>
      <p className="max-w-[300px] text-sm text-[var(--neu-muted)]">
        Elige la personalidad de ChatGPT y de Mistral arriba y escribe una
        pregunta. DeepSeek moderará y dictará la conclusión.
      </p>
    </div>
  )
}
