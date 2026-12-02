import type { BoopFace } from "boopface"

import { REFEREE_REACTIONS, type Expression } from "@/lib/expressions"
import { AVATARS, FIGHTERS, MODERATOR, type Fighter } from "@/lib/fighters"

/**
 * Registro de los avatares montados en pantalla, para que el debate pueda
 * moverlos desde cualquier sitio (están en la cabecera; el debate, en el chat).
 */
const mounted = new Map<Fighter, BoopFace>()

export function registerAvatar(fighter: Fighter, avatar: BoopFace) {
  mounted.set(fighter, avatar)
  return () => {
    if (mounted.get(fighter) === avatar) mounted.delete(fighter)
  }
}

/** Señales de acción del debate (no vienen del modelo, sino de la app). */
export type AvatarCue =
  | "thinking" // le toca y espera su turno
  | "observe" // está hablando otro
  | "idle"
  | "error"
  | "win"
  | "lose"
  | "tie"

const CUE_ACTIONS = {
  observe: "observe",
  error: "failure",
  win: "bounce",
  lose: "failure",
  tie: "affirm",
} as const

/** Reacción de la moderadora pendiente (llega un instante después del turno). */
let refereeTimer: ReturnType<typeof setTimeout> | undefined

function cancelReferee(fighter: Fighter) {
  if (fighter !== MODERATOR) return
  clearTimeout(refereeTimer)
  refereeTimer = undefined
}

export function cueAvatar(fighter: Fighter, cue: AvatarCue) {
  cancelReferee(fighter)
  const avatar = mounted.get(fighter)
  if (!avatar) return
  if (cue === "thinking")
    void avatar.startWaiting({ variant: AVATARS[fighter].thinking })
  else if (cue === "idle") avatar.reset()
  else void avatar.play(CUE_ACTIONS[cue])
}

/**
 * Reproduce la expresión de un turno en el avatar de su modelo:
 * avatar.play(turno.expresion). Si es un debatiente, la moderadora reacciona
 * como árbitra un momento después.
 */
export function playExpression(fighter: Fighter, expresion: Expression) {
  cancelReferee(fighter)
  void mounted.get(fighter)?.play(expresion)

  if (FIGHTERS[fighter].role === "debater") {
    clearTimeout(refereeTimer)
    refereeTimer = setTimeout(() => {
      void mounted.get(MODERATOR)?.play(REFEREE_REACTIONS[expresion])
    }, 900)
  }
}
