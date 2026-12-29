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
  /** The pointer over it. */
  readonly cursor: "grab" | "pointer"
  readonly say: (words: Words) => Said
}

/** What is said about it. `{nft}` is its title. */
interface Said {
  readonly label: string
  readonly title: string
  readonly text: string
  /** How to write a name on it, with a keyboard and on a touch screen. */
  readonly write: string
  readonly tap: string
  readonly flip: string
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
      player.rub("tear", 0.5 + i / 40)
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
      if (next > progress && stepX !== 0) player.rub("tear", speed)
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
    cursor: "grab",
    say: ({ flip, nameHint, nameTap, sealedText, sealedTitle, tear: label }) => ({
      label,
      title: sealedTitle,
      text: sealedText,
      write: nameHint,
      tap: nameTap,
      flip
    })
  }
}

/** An egg needs this many taps. */
const taps = 3
/** Between the taps of somebody with a keyboard, in seconds. */
const beat = 0.42

/** It cracks under each tap, wherever that is, and the last one breaks it open. */
const cracking: Create = (root, awakening) => {
  const tap = (at: { readonly x: number; readonly y: number } | null): void => {
    const { player } = awakening
    const stage = stageIn(awakening, "egg")
    // The last tap opens it, and that has to wait until it stands still.
    if (stage === null || awakening.isOpened || (stage.taps === taps - 1 && awakening.isBusy)) return
    const count = stage.crack(at)
    player.play("crack", { take: count - 1 })
    if (count < taps) return awakening.changed()
    void awakening.open(() => stage.open({ fall: () => void player.play("shell") }))
  }

  const byKey = async (): Promise<void> => {
    while (stageIn(awakening, "egg") !== null && !awakening.isOpened && !awakening.isLeaving) {
      tap(null)
      await wait(beat)
    }
  }

  return {
    drag: new Drag(root, { onStart: tap, onMove: () => undefined, onEnd: () => undefined }),
    byKey: () => void byKey(),
    reach: { left: 8, right: 8 },
    cursor: "pointer",
    say: ({ crack: label, crackAgain, crackLast, crackTitle, sealedText, shellFlip, shellHint, shellTap }) => ({
      label,
      title: [crackTitle, crackAgain, crackLast][stageIn(awakening, "egg")?.taps ?? 0] ?? crackLast,
      text: sealedText,
      write: shellHint,
      tap: shellTap,
      flip: shellFlip
    })
  }
}

/** The frost comes off where the finger goes. Once enough of it is gone, the rest melts. */
const rubbing: Create = (root, awakening) => {
  let isSweeping = false
  const stageOf = () => stageIn(awakening, "ice")

  const open = () => {
    const stage = stageOf()

    return stage === null || awakening.isOpened
      ? Promise.resolve()
      : awakening.open(() => stage.open({ clear: () => void awakening.player.play("melt") }))
  }

  /** Rubs it for somebody who taps or presses a key. */
  const byKey = async (): Promise<void> => {
    const { nft, player } = awakening
    const stage = stageOf()
    if (stage === null || isSweeping || awakening.isBusy || awakening.isOpened) return
    isSweeping = true
    root()?.setAttribute("data-held", "")
    await stage.sweep({ rub: (speed) => player.rub("frost", speed) })
    isSweeping = false
    root()?.removeAttribute("data-held")
    if (!awakening.isLeaving && nft === awakening.nft) await open()
  }

  const drag = new Drag(root, {
    onStart: (at) => {
      if (awakening.isOpened) return
      root()?.setAttribute("data-held", "")
      stageOf()?.hold(at)
    },
    onMove: ({ vx, vy, x, y }) => {
      const stage = stageOf()
      if (stage === null || awakening.isOpened) return
      const speed = Math.min(1.5, Math.hypot(vx, vy) / 900)
      awakening.player.rub("frost", speed)
      if (stage.rub({ x, y }, speed)) void open()
    },
    onEnd: (_, { isLost, isTap }) => {
      root()?.removeAttribute("data-held")
      if (awakening.isOpened) return
      if (isTap && !isLost) void byKey()
      else stageOf()?.letBe()
    }
  })

  return {
    drag,
    byKey: () => void byKey(),
    reach: { left: 24, right: 24 },
    cursor: "grab",
    say: ({ frostHint, frostTap, iceFlip, rub: label, rubTitle, sealedText }) => ({
      label,
      title: rubTitle,
      text: sealedText,
      write: frostHint,
      tap: frostTap,
      flip: iceFlip
    })
  }
}

/** @internal */
export const openings: Readonly<Record<Style, Create>> = { card: tearing, egg: cracking, ice: rubbing }
