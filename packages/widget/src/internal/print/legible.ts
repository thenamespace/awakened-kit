import { makeCanvas } from "../look/canvas.ts"
import { toRgb } from "../look/colour.ts"

/** A part of a canvas, in its pixels. @internal */
export interface Box {
  readonly x: number
  readonly y: number
  readonly w: number
  readonly h: number
}

const small = { w: 48, h: 16 }
// WCAG asks 3 of large text. A pattern may break into a letter here and there.
const enough = 2.8
const allowed = 0.1
// Light and dark shapes behind a text hide it, even where each of them would do.
const busy = 1.9

const linear = (v: number) => (v <= 0.040_45 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4)

/** How much light a colour gives, as WCAG counts it. Channels from 0 to 1. @internal */
export const luminance = (r: number, g: number, b: number): number =>
  0.2126 * linear(r) + 0.7152 * linear(g) + 0.0722 * linear(b)

/** From 1, the same, to 21, black on white. @internal */
export const contrast = (a: number, b: number): number => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05)

let reader: CanvasRenderingContext2D | null = null

/** Whether something in `ink` can be read on what is printed in a part of a canvas. `lose` is the share that may be lost. @internal */
export const canRead = (canvas: HTMLCanvasElement, ink: string, { h, w, x, y }: Box, lose = allowed): boolean => {
  reader ??= makeCanvas(small.w, small.h, { willReadFrequently: true }).context
  reader.imageSmoothingQuality = "high"
  reader.drawImage(canvas, x, y, w, h, 0, 0, small.w, small.h)
  const { data } = reader.getImageData(0, 0, small.w, small.h)
  const own = luminance(...toRgb(ink))
  const under = Array.from(
    { length: data.length / 4 },
    (_, i) => luminance((data[i * 4] ?? 0) / 255, (data[i * 4 + 1] ?? 0) / 255, (data[i * 4 + 2] ?? 0) / 255)
  ).sort((a, b) => a - b)
  const at = (part: number) => under[Math.floor(part * (under.length - 1))] ?? 0
  const lost = under.filter((light) => contrast(own, light) < enough).length

  return lost / under.length <= lose && contrast(at(1 - lose * 0.8), at(lose * 0.8)) <= busy
}
