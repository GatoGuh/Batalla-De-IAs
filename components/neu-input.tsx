"use client"

import { useState } from "react"
import { RiSendPlane2Fill, RiStopFill } from "@remixicon/react"

type NeuInputProps = {
  placeholder?: string
  disabled?: boolean
  /** Mientras es true, el botón de enviar se convierte en botón de parar. */
  running?: boolean
  onSubmit?: (value: string) => void
  onStop?: () => void
}

export function NeuInput({
  placeholder = "Escribe un tema para el debate…",
  disabled = false,
  running = false,
  onSubmit,
  onStop,
}: NeuInputProps) {
  const [value, setValue] = useState("")
  const canSend = value.trim().length > 0 && !disabled && !running

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!canSend) return
    onSubmit?.(value.trim())
    setValue("")
  }

  return (
    <form onSubmit={handleSubmit} className="flex items-center gap-3">
      <div className="neu-inset-sm flex h-12 flex-1 items-center rounded-2xl px-4 transition-shadow focus-within:ring-2 focus-within:ring-[var(--neu-muted)]/30">
        <input
          type="text"
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={running ? "Las IAs están debatiendo…" : placeholder}
          disabled={disabled || running}
          className="w-full bg-transparent text-sm text-[var(--neu-text)] outline-none placeholder:text-[var(--neu-muted)] disabled:cursor-not-allowed"
        />
      </div>

      {running && onStop ? (
        <button
          type="button"
          onClick={onStop}
          aria-label="Parar debate"
          className="neu-raised-sm flex size-12 shrink-0 items-center justify-center rounded-2xl text-red-500 transition-all duration-150 active:neu-inset-sm"
        >
          <RiStopFill className="size-5" />
        </button>
      ) : (
        <button
          type="submit"
          disabled={!canSend}
          aria-label="Enviar"
          className="neu-raised-sm flex size-12 shrink-0 items-center justify-center rounded-2xl text-[var(--neu-text)] transition-all duration-150 active:neu-inset-sm disabled:cursor-not-allowed disabled:text-[var(--neu-muted)] disabled:opacity-60 enabled:hover:text-[#4d6bfe]"
        >
          <RiSendPlane2Fill className="size-5" />
        </button>
      )}
    </form>
  )
}
