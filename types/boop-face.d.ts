import type { BoopFace } from "boopface"
import type { DetailedHTMLProps, HTMLAttributes } from "react"

/**
 * Permite usar <boop-face> en JSX. Sus opciones (size, skin, view…) no se
 * pasan como props: React 19 las asignaría como propiedades del elemento y
 * algunas son de solo lectura. Se ponen como atributos (ver FighterAvatar).
 */
declare module "react" {
  namespace JSX {
    interface IntrinsicElements {
      "boop-face": DetailedHTMLProps<HTMLAttributes<BoopFace>, BoopFace>
    }
  }
}
