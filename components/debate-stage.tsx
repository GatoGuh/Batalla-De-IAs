import { ChatPanel } from "@/components/chat-panel"
import { LiquidBackground } from "@/components/liquid-background"

/** Fondo líquido + tarjeta de cristal con el debate. */
export function DebateStage({ demo = false }: { demo?: boolean }) {
  return (
    <main className="relative isolate flex h-dvh w-dvw items-center justify-center overflow-hidden bg-[var(--neu-bg)] p-2 text-[var(--neu-text)] sm:p-6">
      <LiquidBackground />
      <section
        data-liquid-card
        className="relative z-10 flex h-full max-h-[820px] w-full max-w-[600px] flex-col gap-3 rounded-[2rem] p-3 neu-raised sm:gap-4 sm:rounded-[2.5rem] sm:p-6"
      >
        {/* key: al cambiar entre debate y prueba, el panel empieza de cero */}
        <ChatPanel key={demo ? "demo" : "live"} demo={demo} />
      </section>
    </main>
  )
}
