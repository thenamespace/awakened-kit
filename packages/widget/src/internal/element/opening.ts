/** How each style is opened: what a finger does to it, what a key does, and the words for it. */
import type { Style } from "../../Appearance.ts"
import type { Words } from "../../Words.ts"
import { wait } from "../stage/timeline.ts"
import type { Stage } from "../style/styles.ts"
import type { Awakening } from "./awakening.ts"
import { Drag } from "./drag.ts"

/** @internal */
export interface Opening {
  readonly drag: Drag
  /** Does all of it, for somebody with a keyboard or a screen reader. */
  readonly byKey: () => void
  /** How far past its sides it can be taken hold of, in pixels. */
  readonly reach: { readonly left: number; readonly right: number }
  /** What is said about it. `{nft}` is its title. */
  readonly say: (words: Words) => { readonly label: string; readonly title: string; readonly text: string }
}

type Create = (root: () => HTMLElement | null, awakening: Awakening) => Opening

const stageIn = <S extends Style>({ stage }: Awakening, style: S): Extract<Stage, { readonly style: S }> | null =>
  stage?.style === style ? stage as Extract<Stage, { readonly style: S }> : null

/**
 * The tear follows the finger from whichever end it sets off. It can set off anywhere on the pack, and whatever else somebody tries on the
 * pack opens it too.
 */
const tearing: Create = (root, awakening) => {
  let side: 1 | -1 | 0 = 0
  let progress = 0
  const stageOf = () => stageIn(awakening, "card")

  const open = () => {
    const { player } = awakening
    const stage = stageOf()
    if (stage === null) return Promise.resolve()

    return awakening.open(async () => {
      await stage.open({
        snap: () => void player.play("rip"),
        slide: () => {
          player.play("drop")
          player.play("slide")
        }
      })
      player.play("land")
    })
  }

  /** Tears it for somebody who taps or presses a key. */
  const byKey = async (): Promise<void> => {
    const { player } = awakening
    const stage = stageOf()
    if (stage === null || awakening.isBusy) return
    player.play("grab")
    stage.holdTear()
    for (let i = 1; i <= 26; i++) {
      stage.tear((i / 26) ** 1.4, 0.75)
      player.tear(0.5 + i / 40)
      await wait(0.016)
    }
    await open()
  }

  const drag = new Drag(root, {
    onStart: () => {
      side = 0
      progress = 0
      // The room dims under a held finger, and words would only distract.
      root()?.setAttribute("data-held", "")
      awakening.player.play("grab")
      stageOf()?.holdTear()
    },
    onMove: ({ dx, stepX, vx, x }) => {
      const { places, player } = awakening
      const stage = stageOf()
      if (places === null || stage === null || awakening.isOpened) return
      if (side === 0) {
        if (Math.abs(dx) < 5) return
        side = dx > 0 ? 1 : -1
      }
      const { w, x: left } = places.closed
      const start = x - dx
      const room = side === 1 ? left + w - start : start - left
      const next = Math.min(1, Math.max(progress, (dx * side) / Math.max(room * 0.94, w * 0.4)))
      const speed = Math.abs(vx) / 900
      if (next > progress && stepX !== 0) player.tear(speed)
      progress = next
      stage.tear(next, Math.min(1.2, speed), side)
      if (next > 0.94) void open()
    },
    onEnd: ({ dy }, { isLost, isTap }) => {
      root()?.removeAttribute("data-held")
      if (progress > 0.94) return
      const isPulledAnotherWay = Math.abs(dy) > 60 && progress < 0.2
      if (isLost) stageOf()?.dropTear()
      else if (isTap || isPulledAnotherWay) void byKey()
      else if (progress > 0.35) void open()
      else stageOf()?.dropTear()
    }
  })

  return {
    drag,
    byKey: () => void byKey(),
    reach: { left: 48, right: 8 },
    say: ({ sealedText, sealedTitle, tear: label }) => ({ label, title: sealedTitle, text: sealedText })
  }
}

/** @internal */
export const openings: Readonly<Record<Style, Create>> = { card: tearing }
