/** The picture of whoever is in the egg. Somebody who cannot be cut out of theirs is shown whole, in an oval frame. */
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"

/** How large the picture is, and how high its lower edge is, in the units of the egg. @internal */
export const stand = { size: 1.72, foot: -0.6 } as const

const side = 720

/** The whole picture, for a piece nobody is cut out of. */
const framed = (picture: HTMLCanvasElement): HTMLCanvasElement => {
  const { canvas, context } = makeCanvas(side, side)
  const oval = (inset: number) => {
    context.beginPath()
    context.ellipse(side / 2, side * 0.49, side * 0.375 - inset, side * 0.465 - inset, 0, 0, Math.PI * 2)
  }
  context.fillStyle = "#fffaf0"
  oval(0)
  context.fill()
  context.save()
  oval(17)
  context.clip()
  context.drawImage(picture, side * 0.03, side * 0.02, side * 0.94, side * 0.94)
  context.restore()

  return canvas
}

/** Whoever is in the picture of a look, as they stand in the egg. @internal */
export const whoIn = ({ appearance: { egg }, artwork: { figure, picture } }: Look): HTMLCanvasElement =>
  figure === null || !egg.isLifted ? framed(picture) : figure.self
