/** What each movement of a hand does to who is awake. How a style is opened is in opening.ts. */
import type { Awakening } from "./awakening.ts"
import { Drag } from "./drag.ts"

/** @internal */
export const turnOver = (awakening: Awakening): void => {
  awakening.player.play("slide")
  awakening.stage?.turnOver()
  awakening.changed()
}

/** It turns with the finger, and carries on to a side when let go. @internal */
export const createTurn = (root: () => HTMLElement | null, awakening: Awakening): Drag =>
  new Drag(root, {
    onMove: ({ stepX, stepY }) => awakening.stage?.drag(stepX, stepY),
    onEnd: ({ vx }, { isTap, on }) => {
      // A tap on a link opens the link.
      if (isTap && on instanceof HTMLAnchorElement) return
      if (isTap) return turnOver(awakening)
      awakening.stage?.release(vx)
      awakening.changed()
    }
  })
