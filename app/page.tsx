import { ChatPanel } from "@/components/chat-panel"
import { DEBATERS, FIGHTERS, MEDIATOR, type Fighter } from "@/lib/fighters"

export default function Page() {
  const [left, right] = DEBATERS

  return (
    <main className="flex h-dvh w-dvw items-center justify-center overflow-hidden bg-[var(--neu-bg)] p-6 text-[var(--neu-text)]">
      <section className="neu-raised flex h-full max-h-[760px] w-full max-w-[560px] flex-col gap-6 rounded-[2.5rem] p-6 sm:p-8">
        {/* Header */}
        <header className="flex items-start justify-between gap-2">
          <Contender fighter={left} />
          <Mediator />
          <Contender fighter={right} />
        </header>

        <ChatPanel />
      </section>
    </main>
  )
}

function Contender({ fighter }: { fighter: Fighter }) {
  const { name, color, Icon } = FIGHTERS[fighter]

  return (
    <div className="flex min-w-0 flex-1 flex-col items-center gap-2 text-center">
      <div
        className="neu-raised-sm flex size-12 shrink-0 items-center justify-center rounded-2xl"
        style={{ color }}
      >
        <Icon className="size-6" />
      </div>
      <div className="min-w-0">
        <p className="truncate font-heading text-sm font-bold">{name}</p>
        <p className="flex items-center justify-center gap-1.5 text-xs text-[var(--neu-muted)]">
          <span
            className="size-1.5 rounded-full"
            style={{ backgroundColor: color }}
          />
          Lista
        </p>
      </div>
    </div>
  )
}

/** La mediadora, en el centro: hundida, entre los dos contendientes. */
function Mediator() {
  const { name, color, Icon } = FIGHTERS[MEDIATOR]

  return (
    <div className="flex shrink-0 flex-col items-center gap-2 text-center">
      <div className="neu-inset-sm flex size-12 items-center justify-center rounded-full">
        <span className="font-heading text-xs font-bold tracking-widest text-[var(--neu-muted)]">
          VS
        </span>
      </div>
      <div
        className="neu-raised-sm flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-semibold"
        style={{ color }}
      >
        <Icon className="size-3.5" />
        {name} · Mediadora
      </div>
    </div>
  )
}
