/** What each movement of a hand does to the stage. */
import type { Awakening } from "./awakening.ts"
import { Drag } from "./drag.ts"

/**
 * The tear follows the finger from whichever end it sets off. It can set off anywhere on the pack, and whatever else somebody tries on the
 * pack opens it too.
 *
 * @internal
 */
export const createTear = (root: () => HTMLElement | null, awakening: Awakening): Drag => {
  let side: 1 | -1 | 0 = 0
  let progress = 0

  return new Drag(root, {
    onStart: () => {
      side = 0
      progress = 0
      // The room dims under a held finger, and words would only distract.
      root()?.setAttribute("data-held", "")
      awakening.player.play("grab")
      awakening.stage?.holdTear()
    },
    onMove: ({ dx, stepX, vx, x }) => {
      const { places, player, stage } = awakening
      if (places === null || stage === null || awakening.isTorn) return
      if (side === 0) {
        if (Math.abs(dx) < 5) return
        side = dx > 0 ? 1 : -1
      }
      const { w, x: left } = places.pack
      const start = x - dx
      const room = side === 1 ? left + w - start : start - left
      const next = Math.min(1, Math.max(progress, (dx * side) / Math.max(room * 0.94, w * 0.4)))
      const speed = Math.abs(vx) / 900
      if (next > progress && stepX !== 0) player.tear(speed)
      progress = next
      stage.tear(next, Math.min(1.2, speed), side)
      if (next > 0.94) void awakening.open()
    },
    onEnd: ({ dy }, { isLost, isTap }) => {
      root()?.removeAttribute("data-held")
      if (progress > 0.94) return
      const isPulledAnotherWay = Math.abs(dy) > 60 && progress < 0.2
      if (isLost) awakening.stage?.dropTear()
      else if (isTap || isPulledAnotherWay) void awakening.openByTap()
      else if (progress > 0.35) void awakening.open()
      else awakening.stage?.dropTear()
    }
  })
}

/** @internal */
export const turnOver = (awakening: Awakening): void => {
  awakening.player.play("slide")
  awakening.stage?.turnOver()
  awakening.turned()
}

/** The card turns with the finger, and carries on to a face when let go. @internal */
export const createTurn = (root: () => HTMLElement | null, awakening: Awakening): Drag =>
  new Drag(root, {
    onMove: ({ stepX, stepY }) => awakening.stage?.dragCard(stepX, stepY),
    onEnd: ({ vx }, { isTap, on }) => {
      // A tap on a link opens the link.
      if (isTap && on instanceof HTMLAnchorElement) return
      if (isTap) return turnOver(awakening)
      awakening.stage?.releaseCard(vx)
      awakening.turned()
    }
  })
