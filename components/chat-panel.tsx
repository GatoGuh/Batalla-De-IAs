"use client"

import { useEffect, useRef, useState } from "react"
import { RiArrowDownLine, RiTrophyFill } from "@remixicon/react"

import { NeuInput } from "@/components/neu-input"
import { DEBATERS, FIGHTERS, MEDIATOR, type Fighter } from "@/lib/fighters"
import { MISTRAL_END, MISTRAL_PASS } from "@/lib/mistral-personality"

type Speaker = "user" | Fighter

type Message = {
  id: string
  speaker: Speaker
  content: string
  error?: boolean
  verdict?: boolean
}

/** Modo de turno de la mediadora: revisar la ronda o dictar el veredicto. */
type MediatorMode = "mediate" | "verdict"

/** Rondas máximas por tema (cada ronda = un turno de cada debatiente). Evita gastar tokens sin fin. */
const MAX_ROUNDS = 5

const SIGNALS = [MISTRAL_PASS, MISTRAL_END]

/** True si el texto es (o puede acabar siendo) una señal de control de la mediadora. */
function isSignal(text: string) {
  const t = text.trim()
  return SIGNALS.some((s) => s.startsWith(t) || t.startsWith(s))
}

function label(fighter: Fighter) {
  const { name, role } = FIGHTERS[fighter]
  return role === "mediator" ? `${name} (mediadora)` : name
}

/**
 * Convierte el historial al punto de vista de una IA:
 * sus mensajes son "assistant"; los del moderador y del resto, "user".
 */
function toHistory(messages: Message[], self: Fighter) {
  return messages
    .filter((m) => !m.error && m.content)
    .map((m) => {
      if (m.speaker === self) return { role: "assistant", content: m.content }
      if (m.speaker === "user")
        return { role: "user", content: `[Moderador]: ${m.content}` }
      return { role: "user", content: `[${label(m.speaker)}]: ${m.content}` }
    })
}

export function ChatPanel() {
  const [messages, setMessages] = useState<Message[]>([])
  const [running, setRunning] = useState(false)
  const [round, setRound] = useState(0)
  const abortRef = useRef<AbortController | null>(null)
  const scrollRef = useRef<HTMLDivElement>(null)
  // true mientras el usuario está abajo del todo: solo entonces se sigue el texto nuevo.
  const stickRef = useRef(true)
  const [showJump, setShowJump] = useState(false)

  useEffect(() => {
    const el = scrollRef.current
    if (el && stickRef.current) el.scrollTop = el.scrollHeight
  }, [messages])

  function handleScroll() {
    const el = scrollRef.current
    if (!el) return
    const atBottom = el.scrollHeight - el.scrollTop - el.clientHeight < 40
    stickRef.current = atBottom
    setShowJump(!atBottom)
  }

  function jumpToBottom() {
    const el = scrollRef.current
    if (!el) return
    stickRef.current = true
    setShowJump(false)
    el.scrollTo({ top: el.scrollHeight, behavior: "smooth" })
  }

  /**
   * Pide un turno a una IA y va pintando su respuesta en streaming.
   * Devuelve null si se paró el debate o si la mediadora respondió con una señal
   * (en ese caso `signal` indica cuál).
   */
  async function takeTurn(
    fighter: Fighter,
    history: Message[],
    abort: AbortSignal,
    mode?: MediatorMode
  ): Promise<{ message: Message | null; signal?: string }> {
    const id = crypto.randomUUID()
    const verdict = mode === "verdict"
    setMessages((prev) => [...prev, { id, speaker: fighter, content: "", verdict }])

    const update = (patch: Partial<Message>) =>
      setMessages((prev) =>
        prev.map((m) => (m.id === id ? { ...m, ...patch } : m))
      )
    const remove = () => setMessages((prev) => prev.filter((m) => m.id !== id))

    let content = ""
    try {
      const res = await fetch(FIGHTERS[fighter].endpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ messages: toHistory(history, fighter), mode }),
        signal: abort,
      })

      if (!res.ok || !res.body) {
        const data = await res.json().catch(() => null)
        throw new Error(
          [data?.error ?? `Error ${res.status}`, data?.detail]
            .filter(Boolean)
            .join(": ")
        )
      }

      const reader = res.body.getReader()
      const decoder = new TextDecoder()
      while (true) {
        const { done, value } = await reader.read()
        if (done) break
        content += decoder.decode(value, { stream: true })
        // Mientras la mediadora podría estar escribiendo una señal, no se muestra nada.
        if (mode === "mediate" && isSignal(content)) continue
        update({ content })
      }

      const signal = SIGNALS.find((s) => content.trim().startsWith(s))
      if (mode === "mediate" && signal) {
        remove()
        return { message: null, signal }
      }
      return { message: { id, speaker: fighter, content, verdict } }
    } catch (err) {
      if (abort.aborted) {
        // Parado por el usuario: se conserva lo que haya escrito hasta ahora.
        if (content && !isSignal(content))
          return { message: { id, speaker: fighter, content, verdict } }
        remove()
        return { message: null }
      }
      const msg = err instanceof Error ? err.message : "Error desconocido"
      update({ content: msg, error: true })
      return { message: { id, speaker: fighter, content: msg, error: true } }
    }
  }

  /**
   * El moderador lanza un tema y DeepSeek y ChatGPT debaten solos, por turnos.
   * Tras cada ronda, Mistral decide si intervenir, pasar o dar el debate por
   * decidido. Al acabar (MAX_ROUNDS o señal de Mistral), Mistral dicta el veredicto.
   * Si un debatiente falla, el debate se para; si falla la mediadora, el debate
   * sigue sin ella.
   */
  async function send(text: string) {
    const userMsg: Message = {
      id: crypto.randomUUID(),
      speaker: "user",
      content: text,
    }
    let history = [...messages, userMsg]
    stickRef.current = true
    setShowJump(false)
    setMessages(history)
    setRunning(true)

    const controller = new AbortController()
    abortRef.current = controller
    const { signal: abort } = controller

    let mediatorOk = true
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

      // Tras la última ronda no hace falta revisión: viene el veredicto.
      if (!mediatorOk || r === MAX_ROUNDS || abort.aborted) continue

      const { message, signal } = await takeTurn(MEDIATOR, history, abort, "mediate")
      if (signal === MISTRAL_END) break
      if (!message) continue
      if (message.error) mediatorOk = false
      else history = [...history, message]
    }

    if (mediatorOk && !debaterFailed && !abort.aborted) {
      await takeTurn(MEDIATOR, history, abort, "verdict")
    }

    abortRef.current = null
    setRunning(false)
  }

  function stop() {
    abortRef.current?.abort()
  }

  return (
    <>
      {/* Chat area */}
      <div className="neu-inset relative flex min-h-0 flex-1 flex-col overflow-hidden rounded-[1.75rem]">
        {messages.length === 0 ? (
          <EmptyState />
        ) : (
          <div
            ref={scrollRef}
            onScroll={handleScroll}
            className="neu-scroll flex flex-1 flex-col gap-4 overflow-y-auto py-5 pr-2 pl-5"
          >
            {messages.map((m) => (
              <Bubble key={m.id} message={m} />
            ))}
          </div>
        )}

        {showJump && (
          <button
            type="button"
            onClick={jumpToBottom}
            aria-label="Ir al final"
            className="neu-raised-sm absolute bottom-4 left-1/2 flex size-10 -translate-x-1/2 items-center justify-center rounded-full text-[var(--neu-text)] transition-all duration-150 animate-in fade-in zoom-in-90 active:neu-inset-sm"
          >
            <RiArrowDownLine className="size-5" />
            {running && (
              <span className="absolute top-1 right-1 size-2 animate-pulse rounded-full bg-red-500" />
            )}
          </button>
        )}
      </div>

      {/* Input */}
      <NeuInput running={running} onSubmit={send} onStop={stop} />

      {/* Footer */}
      <footer className="flex items-center justify-between px-2 text-xs text-[var(--neu-muted)]">
        <span className="font-heading font-semibold tracking-wide uppercase">
          Batalla de IAs
        </span>
        <span className="flex items-center gap-1.5">
          {running && (
            <span className="size-1.5 animate-pulse rounded-full bg-red-500" />
          )}
          Ronda {round} / {MAX_ROUNDS}
        </span>
      </footer>
    </>
  )
}

function Bubble({ message }: { message: Message }) {
  if (message.speaker === "user") {
    return (
      <div className="flex justify-end">
        <div className="neu-inset-sm max-w-[80%] rounded-2xl rounded-br-md px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap">
          <p className="mb-1 font-heading text-xs font-bold text-[var(--neu-muted)]">
            Moderador
          </p>
          {message.content}
        </div>
      </div>
    )
  }

  const { name, color, Icon, role } = FIGHTERS[message.speaker]
  const body = message.content ? message.content : <TypingDots />

  if (role === "mediator") {
    return <MediatorBubble message={message} name={name} color={color} body={body} />
  }

  return (
    <div className="flex items-end gap-2.5">
      <div
        className="neu-raised-sm flex size-8 shrink-0 items-center justify-center rounded-xl"
        style={{ color }}
      >
        <Icon className="size-4" />
      </div>
      <div
        className={`neu-raised-sm max-w-[80%] rounded-2xl rounded-bl-md px-4 py-3 text-sm leading-relaxed whitespace-pre-wrap ${
          message.error ? "text-red-500" : ""
        }`}
      >
        <p className="mb-1 font-heading text-xs font-bold" style={{ color }}>
          {name}
        </p>
        {body}
      </div>
    </div>
  )
}

/** Intervenciones y veredicto de la mediadora: centrados, a todo el ancho. */
function MediatorBubble({
  message,
  name,
  color,
  body,
}: {
  message: Message
  name: string
  color: string
  body: React.ReactNode
}) {
  const { Icon } = FIGHTERS[MEDIATOR]

  return (
    <div className="flex justify-center px-2">
      <div
        className={`neu-raised-sm w-full rounded-2xl border-t-2 px-4 py-3 text-center text-sm leading-relaxed whitespace-pre-wrap ${
          message.error ? "text-red-500" : ""
        }`}
        style={{ borderColor: color }}
      >
        <p
          className="mb-1.5 flex items-center justify-center gap-1.5 font-heading text-xs font-bold tracking-wide uppercase"
          style={{ color }}
        >
          {message.verdict ? (
            <RiTrophyFill className="size-3.5" />
          ) : (
            <Icon className="size-3.5" />
          )}
          {message.verdict ? `Veredicto de ${name}` : `${name} · Mediadora`}
        </p>
        {body}
      </div>
    </div>
  )
}

function TypingDots() {
  return (
    <span className="inline-flex gap-1 py-1">
      {[0, 150, 300].map((delay) => (
        <span
          key={delay}
          className="size-1.5 animate-bounce rounded-full bg-[var(--neu-muted)]"
          style={{ animationDelay: `${delay}ms` }}
        />
      ))}
    </span>
  )
}

function EmptyState() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-3 p-5 text-center">
      <div className="neu-raised-sm flex size-16 items-center justify-center rounded-2xl">
        <span className="relative flex size-3">
          <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--neu-muted)] opacity-50" />
          <span className="relative inline-flex size-3 rounded-full bg-[var(--neu-muted)]" />
        </span>
      </div>
      <p className="font-heading text-base font-semibold">
        Esperando el primer asalto
      </p>
      <p className="max-w-[260px] text-sm text-[var(--neu-muted)]">
        DeepSeek y ChatGPT debatirán; Mistral mediará y decidirá quién gana.
      </p>
    </div>
  )
}
