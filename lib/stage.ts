import type { Fighter } from "@/lib/fighters"

/**
 * Quién tiene la palabra ahora mismo. El debate lo cambia y el fondo animado
 * lo escucha (están en componentes distintos).
 */
type Listener = (speaker: Fighter | null) => void

let current: Fighter | null = null
const listeners = new Set<Listener>()

export function setSpeaker(speaker: Fighter | null) {
  if (speaker === current) return
  current = speaker
  for (const listener of listeners) listener(speaker)
}

/** Avisa de cada cambio (y del valor actual al suscribirse). */
export function onSpeakerChange(listener: Listener) {
  listeners.add(listener)
  listener(current)
  return () => {
    listeners.delete(listener)
  }
}
