/**
 * A flat picture of what is about to open. It comes out of the button on the click, and stands where the scene will be until that can be
 * seen. The browser moves it apart from the page's code, so it keeps moving while the scene is built.
 */
import { makeCanvas } from "../look/canvas.ts"
import type { Look } from "../look/look.ts"
import type { Spot } from "../stage/layout.ts"
import { wait } from "../stage/timeline.ts"
import type { Cover } from "../style/styles.ts"

const flight = { duration: 520, easing: "cubic-bezier(0.3, 1.18, 0.5, 1)", fill: "backwards" } as const
const fade = { duration: 180, easing: "ease-out", fill: "both" } as const
/** A font that takes longer than this many seconds is drawn when it is there. */
const patience = 0.06

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Another animation, or none, took its place. */
const ended = (animation: Animation): Promise<unknown> => animation.finished.catch(() => undefined)

/** @internal */
export class Poster {
  readonly element = document.createElement("div")
  private readonly print: () => void
  private readonly box: { readonly x: number; readonly y: number; readonly w: number; readonly h: number }

  constructor(cover: Cover, look: Look, size: { readonly w: number; readonly h: number; readonly foot: number }) {
    this.box = cover.boxIn(size)
    const { h, w, x, y } = this.box
    const sharp = Math.min(2, window.devicePixelRatio)
    const { canvas, context } = makeCanvas(Math.round(w * sharp), Math.round(h * sharp))
    this.print = () => cover.print(context, look)
    this.element.className = "standin"
    this.element.dataset["of"] = look.appearance.style
    this.element.ariaHidden = "true"
    Object.assign(this.element.style, { left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })
    this.element.append(canvas)
  }

  /** Draws it, once `font` is there or a moment later without it. */
  async draw(font: Promise<void>): Promise<void> {
    let isLate = false
    void font.then(() => {
      if (isLate) this.print()
    })
    await Promise.race([font, wait(patience).then(() => isLate = true)])
    this.print()
  }

  /** Comes out of the button. `up` is when it can be seen, and `landed` when it is there. With `null` it only appears. */
  enter(from: Spot | null): { readonly up: Promise<unknown>; readonly landed: Promise<unknown> } {
    const moves = from === null || isCalm()
      ? this.element.animate([{ opacity: 0 }, { opacity: 1 }], fade)
      : this.element.animate([{ transform: this.at(from) }, { transform: "none" }], flight)

    return { up: moves.ready, landed: ended(moves) }
  }

  /** Goes back into the button, because nothing opened after all. */
  async back(to: Spot | null): Promise<void> {
    if (to === null || isCalm()) return this.leave()
    const now = getComputedStyle(this.element).transform
    await ended(
      this.element.animate([{ transform: now }, { transform: this.at(to) }], {
        duration: 320,
        easing: "cubic-bezier(0.5, 0, 0.2, 1)",
        fill: "both"
      })
    )
  }

  /** What it stood for is there. */
  async leave(): Promise<void> {
    await ended(this.element.animate([{ opacity: 1 }, { opacity: 0 }], fade))
  }

  /** As large as the one in the button, and lying as that does. */
  private at({ h, x, y }: Spot): string {
    const { box } = this

    return `translate(${x - box.x - box.w / 2}px, ${y - box.y - box.h / 2}px) scale(${h / box.h}) rotate(-6deg)`
  }
}
