"use client"

import { useEffect, useRef } from "react"
import type { BoopFace } from "boopface"

import { registerAvatar } from "@/lib/avatars"
import { AVATARS, FIGHTERS, type Fighter } from "@/lib/fighters"

const BOOPFACE_URL = "https://cdn.jsdelivr.net/npm/boopface@0.9.2/boopface.js"

/** El avatar Boopface de una IA. Se registra para que el debate lo haga reaccionar. */
export function FighterAvatar({
  fighter,
  size = 72,
}: {
  fighter: Fighter
  size?: number
}) {
  const ref = useRef<BoopFace>(null)
  const config = AVATARS[fighter]

  useEffect(() => {
    const avatar = ref.current
    if (!avatar || !config) return
    let unregister: (() => void) | undefined
    let cancelled = false

    // La configuración va como atributos HTML, no como props de React: con el
    // elemento ya registrado, React 19 intentaría asignarlas como propiedades,
    // y en Boopface algunas (como `view`) son de solo lectura.
    const attributes: Record<string, string | undefined> = {
      size: String(size),
      skin: config.skin,
      view: config.view,
      "eye-color": config.eyeColor,
    }
    for (const [name, value] of Object.entries(attributes)) {
      if (value === undefined) avatar.removeAttribute(name)
      else avatar.setAttribute(name, value)
    }

    // Boopface carga sus skins en tiempo de ejecución con import(new URL(...)),
    // algo que el bundler no puede resolver: se carga tal cual desde el CDN
    // (versión fija) y sin empaquetar. El paquete npm se usa solo para los tipos.
    import(/* webpackIgnore: true */ BOOPFACE_URL)
      .then(() => customElements.whenDefined("boop-face"))
      .then(() => {
        if (cancelled) return
        avatar.setHeadRoundness(config.headRoundness)
        unregister = registerAvatar(fighter, avatar)
      })
      .catch((err) => console.error("No se pudo cargar Boopface", err))

    return () => {
      cancelled = true
      unregister?.()
    }
  }, [fighter, config, size])

  if (!config) return null

  return (
    <boop-face
      ref={ref}
      role="img"
      aria-label={`Avatar de ${FIGHTERS[fighter].name}`}
      style={{ width: size, height: size, display: "block" }}
    />
  )
}
