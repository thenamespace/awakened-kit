/** The egg drawn without the graphics card: for the button, for the moment before the stage is there, and for a browser that has no other way. */
import { makeCanvas } from "../../look/canvas.ts"
import { bytesOf, cssToHex } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import type { Cover } from "../styles.ts"
import { placesIn } from "./layout.ts"
import { printShell } from "./print.ts"
import { onSheet, printed, radiusAt, rimAt } from "./shape.ts"
import { stand, whoIn } from "./who.ts"

type Context = CanvasRenderingContext2D

/** What the studio of the stage leaves on the egg, measured there: how bright, and where and how wide across and up. */
const shines = [
  { most: 0.5, x: -0.12, y: 0.51, w: 0.32, h: 0.2 },
  { most: 0.46, x: -0.58, y: 0.05, w: 0.11, h: 0.42 },
  { most: 0.23, x: 0.6, y: -0.08, w: 0.06, h: 0.38 },
  { most: 0.09, x: 0.2, y: 0, w: 0.08, h: 0.32 }
] as const
/** The floor, which it is a little darker over. */
const shade = { most: 0.12, x: 0, y: -0.64, w: 0.44, h: 0.08 } as const
/** How much larger the closest point of it looks than its edge, and how far it leans, as on the stage. */
const closer = 0.12
const leaning = 0.03
/** It is worked out point by point on the click, so not at more pixels than this in height. A second later the stage is there. */
const tallest = 480
/** How thick the shell looks where it is broken off. */
const thick = 0.035

/** Flat in the middle and soft at its sides, as the light of a lamp with a cloth over it. */
const spotAt = ({ h, most, w, x, y }: typeof shines[number] | typeof shade, across: number, up: number): number => {
  const far = Math.abs((across - x) / w) ** 3 + Math.abs((up - y) / h) ** 3

  // Most of the shell is in none of them.
  return far > 5 ? 0 : most * Math.exp(-far)
}

/** How much of the print is seen at a point of the shell, and how much white there is over it. `across` is from -1 to 1. */
const lightAt = (across: number, up: number, steep: number): { readonly light: number; readonly shine: number } => {
  const away = 1 - Math.sqrt(1 - across * across) / steep
  let shine = 0.36 * away ** 2.5
  for (const one of shines) shine += spotAt(one, across, up)

  return { light: 0.94 + 0.06 * up + 0.2 * shine - 0.12 * away ** 3 - spotAt(shade, across, up), shine }
}

/** Fills the canvas with the shell, over what is there. With `isOpen` it is only what is left of it. */
const paintShell = (context: Context, look: Look, isOpen: boolean): void => {
  const { height, width } = context.canvas
  const k = height / 2
  const sheet = makeCanvas(printed.w * k, printed.h * k, { willReadFrequently: true })
  printShell(sheet.context, look)
  const [wide, tall] = [sheet.canvas.width, sheet.canvas.height]
  const { data: print } = sheet.context.getImageData(0, 0, wide, tall)
  const image = context.getImageData(0, 0, width, height)
  const { data } = image
  const chalk = bytesOf(cssToHex(look.appearance.egg.inside))
  for (let row = 0; row < height; row++) {
    const y = 1 - (row + 0.5) / k
    const r = radiusAt(y)
    const slope = (radiusAt(Math.min(1, y + 0.01)) - radiusAt(Math.max(-1, y - 0.01))) / 0.02
    const steep = Math.hypot(1, slope)
    for (let column = 0; column < width; column++) {
      const x = (column + 0.5 - width / 2) / k
      const across = Math.max(-1, Math.min(1, x / r))
      const under = isOpen ? rimAt(Math.asin(across)) - y : 1
      // Its edge runs through the middle of some pixels.
      const covers = Math.min(1, ((r - Math.abs(x)) * k) / steep + 0.5, under * k + 0.5)
      if (covers <= 0) continue
      const deep = r * Math.sqrt(1 - across * across)
      const larger = 1 + closer * deep
      const { u, v } = onSheet(x / larger, y / larger + deep * leaning)
      // Between the four points of the print that are closest.
      const left = u * wide - 0.5
      const top = v * tall - 0.5
      const f = left - Math.floor(left)
      const g = top - Math.floor(top)
      const first = (Math.floor(top) * wide + Math.floor(left)) * 4
      const below = first + wide * 4
      const to = (row * width + column) * 4
      const { light, shine } = lightAt(across, y, steep)
      const behind = ((data[to + 3] ?? 0) / 255) * (1 - covers)
      for (let c = 0; c < 3; c++) {
        const upper = (print[first + c] ?? 0) * (1 - f) + (print[first + 4 + c] ?? 0) * f
        const lower = (print[below + c] ?? 0) * (1 - f) + (print[below + 4 + c] ?? 0) * f
        const ink = upper * (1 - g) + lower * g
        // The stage makes colours a little deeper.
        const colour = Math.max(0, ink * light - 20 * (1 - ink / 300))
        const seen = under < thick ? chalk[c] ?? 255 : colour + (255 - colour) * shine
        data[to + c] = (seen * covers + (data[to + c] ?? 0) * behind) / (covers + behind)
      }
      data[to + 3] = (covers + behind) * 255
    }
  }
  context.putImageData(image, 0, 0)
}

/** @internal */
export const cover: Cover = {
  small: { w: 152, h: 198 },
  printSmall: (context, look) => paintShell(context, look, false),
  printAwake: (context, look) => {
    const { height, width } = context.canvas
    const k = height / 2
    const size = stand.size * k
    context.drawImage(whoIn(look), (width - size) / 2, k * (1 - stand.foot) - size, size, size)
    paintShell(context, look, true)
  },
  print: (context, look) => {
    const { height, width } = context.canvas
    const k = Math.min(1, tallest / height)
    const egg = makeCanvas(width * k, height * k)
    paintShell(egg.context, look, false)
    context.clearRect(0, 0, width, height)
    context.drawImage(egg.canvas, 0, 0, width, height)
  },
  boxIn: (size) => placesIn(size).closed
}
