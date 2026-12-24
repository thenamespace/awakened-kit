/** What a picture is like, in numbers from 0 to 1. All of it comes from the pixels, so it works for any NFT. */
import type { Artwork } from "../look/artwork.ts"
import { makeCanvas } from "../look/canvas.ts"
import { clamp, type Lch, toLch } from "../look/colour.ts"

/** @internal */
export const qualities = [
  "pixel",
  "flat",
  "detail",
  "vivid",
  "grey",
  "dark",
  "light",
  "warm",
  "figure"
] as const

/** How much of each quality a picture has. @internal */
export type Art = Readonly<Record<typeof qualities[number], number>>

const side = 240
/** The grids that pixel art is drawn on, in squares across. */
const grids = [12, 16, 20, 24, 28, 32, 36, 40, 42, 48, 56, 64] as const

const between = (value: number, low: number, high: number) => clamp((value - low) / (high - low))

/**
 * How much the picture looks drawn in squares. In pixel art the colour only changes where one square meets the next, so nearly all of its
 * edges are on the lines of one grid.
 */
const squareness = (edges: ReadonlyArray<number>, total: number): number => {
  if (total === 0) return 0
  const fits = grids.map((count) => {
    const cell = side / count
    let on = 0
    let lines = 0
    for (let i = 1; i < side; i++) {
      const off = Math.abs(i / cell - Math.round(i / cell)) * cell
      if (off >= 0.75) continue
      lines += 1
      on += edges[i] ?? 0
    }
    // A fine grid has a line nearly everywhere, so it counts only how much better than chance it fits.
    const chance = lines / side

    return (on / total - chance) / (1 - chance)
  })

  return between(Math.max(...fits), 0.45, 0.85)
}

/** @internal */
export const readArt = ({ colours, figure, picture }: Artwork): Art => {
  const { context } = makeCanvas(side, side, { willReadFrequently: true })
  // Without smoothing, so the corners of pixel art stay corners.
  context.imageSmoothingEnabled = false
  context.drawImage(picture, 0, 0, side, side)

  return judge(context.getImageData(0, 0, side, side).data, colours, figure !== null)
}

/** The same from the pixels themselves: a square of 240 by 240, four bytes each. @internal */
export const judge = (data: Uint8ClampedArray, colours: ReadonlyArray<Lch>, hasFigure: boolean): Art => {
  const at = (x: number, y: number, k: number) => data[(y * side + x) * 4 + k] ?? 0
  const edges = Array.from({ length: side }, () => 0)
  let [strong, soft, still, total] = [0, 0, 0, 0]
  let [chroma, lightness, greys, seen] = [0, 0, 0, 0]
  for (let y = 0; y < side; y += 2) {
    for (let x = 1; x < side; x++) {
      const step = Math.abs(at(x, y, 0) - at(x - 1, y, 0)) + Math.abs(at(x, y, 1) - at(x - 1, y, 1)) +
        Math.abs(at(x, y, 2) - at(x - 1, y, 2))
      if (step > 60) {
        edges[x] = (edges[x] ?? 0) + 1
        total += 1
        strong += 1
      } else if (step > 9) soft += 1
      else still += 1
      if (x % 4 !== 0) continue
      const lch = toLch([at(x, y, 0) / 255, at(x, y, 1) / 255, at(x, y, 2) / 255])
      chroma += lch.c
      lightness += lch.l
      greys += lch.c < 0.03 ? 1 : 0
      seen += 1
    }
  }
  const all = strong + soft + still
  const [main] = colours
  const mean = lightness / seen

  return {
    pixel: squareness(edges, total),
    // Drawings have areas of one colour, and photos and paintings change a little everywhere.
    flat: between(still / all, 0.55, 0.92),
    detail: between(strong / all, 0.03, 0.2),
    vivid: Math.max(between(chroma / seen, 0.03, 0.14), between(main?.c ?? 0, 0.06, 0.2) * 0.7),
    grey: between(greys / seen, 0.45, 0.95),
    dark: between(mean, 0.62, 0.3),
    light: between(mean, 0.68, 0.92),
    warm: main === undefined ? 0 : clamp(0.5 + 0.7 * Math.cos(main.h - 0.9)) * between(main.c, 0.02, 0.08),
    figure: hasFigure ? 1 : 0
  }
}
