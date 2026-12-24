/** What makes a design good, in numbers, and how much each of them counts. */
import { clamp, type Lch, lchOf, toRgb } from "../look/colour.ts"
import { apart, type Palette } from "../look/palette.ts"
import { contrast, luminance } from "../print/legible.ts"
import type { Art } from "./art.ts"
import { type Part, type Theme, themes } from "./ingredients.ts"

/** The numbers of one design, by name. @internal */
export type Marks = Readonly<Record<string, number>>

/** How much each number counts, before anything is learned. A choice of a part, such as `motif:rays`, starts at nothing. @internal */
export const weights: Marks = {
  scheme: 1.1,
  motif: 1.5,
  finish: 0.8,
  scene: 0.7,
  theme: 1.7,
  clean: 1.3,
  calm: 1.1,
  harmony: 0.7,
  kinship: 1,
  separation: 0.8,
  contrast: 0.7,
  colour: 0.8,
  depth: 0.6,
  chance: 0.9
}

/** @internal */
export const total = (marks: Marks, taste: Marks): number =>
  Object.entries(marks).reduce((sum, [name, mark]) => sum + mark * ((weights[name] ?? 0) + (taste[name] ?? 0)), 0)

/** How well a part suits a picture. @internal */
export const suit = ({ suits }: Part, art: Art): number => {
  let sum = 0.35
  for (const [quality, weight] of Object.entries(suits)) sum += weight * art[quality as keyof Art]

  return clamp(sum, 0, 1.15)
}

/** Whether the parts tell one story: 1 when all of them share a theme. @internal */
export const togetherness = (...parts: ReadonlyArray<ReadonlyArray<Theme>>): number => {
  let most = 1
  for (const theme of themes) {
    let count = 0
    for (const part of parts) if (part.includes(theme)) count += 1
    if (count > most) most = count
  }

  return (most - 1) / (parts.length - 1)
}

/** A busy picture wants a quiet pack, and a simple one can have more going on. @internal */
export const calmness = (busy: number, { detail, flat }: Art): number =>
  1 - clamp(Math.abs(busy - (0.34 + 0.24 * flat - 0.26 * detail)) / 0.55)

// Hues that go together: the same, neighbours, a third of the way round, and opposite.
const pleasing = [0, 0.5, 2.1, 2.62, Math.PI]

const accord = (a: Lch, b: Lch): number => {
  // A grey goes with everything.
  if (Math.min(a.c, b.c) < 0.03) return 0.8
  const off = Math.min(...pleasing.map((hue) => Math.abs(apart(a.h, b.h) - hue)))

  return 1 - clamp(off / 0.5)
}

/** The numbers that follow from the colours alone. @internal */
export const markColours = (palette: Palette, found: ReadonlyArray<Lch>, behind: Lch): Marks => {
  const foil = lchOf(palette.foil)
  const own = [palette.accents[0] ?? palette.foil, palette.light].map(lchOf)
  const [main] = found
  const near = main === undefined
    ? foil.c < 0.04 ? 1 : 0.4
    : Math.max(...found.slice(0, 3).map((colour, i) => (1 - i * 0.2) * (1 - clamp(apart(colour.h, foil.h) / 0.9))))
  const ink = luminance(...toRgb(palette.ink))

  return {
    harmony: own.reduce((sum, colour) => sum + accord(foil, colour), 0) / own.length,
    kinship: near,
    // The card has the picture on it, and the two should not run into each other.
    separation: clamp(
      Math.abs(foil.l - behind.l) / 0.22 + clamp(apart(foil.h, behind.h) / 1.2) * Math.min(1, behind.c / 0.08)
    ),
    contrast: clamp((contrast(ink, luminance(...toRgb(palette.foil))) - 3) / 6)
  }
}

/** The numbers that need the pack printed: its pixels, four bytes each. @internal */
export const markPrint = (pixels: Uint8ClampedArray, art: Art): Marks => {
  const count = pixels.length / 4
  let [sumA, sumB, sumL, squareA, squareB, squareL] = [0, 0, 0, 0, 0, 0]
  for (let i = 0; i < pixels.length; i += 4) {
    const [r, g, b] = [(pixels[i] ?? 0) / 255, (pixels[i + 1] ?? 0) / 255, (pixels[i + 2] ?? 0) / 255]
    const [a, c, l] = [r - g, (r + g) / 2 - b, r * 0.3 + g * 0.59 + b * 0.11]
    sumA += a
    sumB += c
    sumL += l
    squareA += a * a
    squareB += c * c
    squareL += l * l
  }
  const spread = (sum: number, square: number) => Math.sqrt(Math.max(0, square / count - (sum / count) ** 2))
  // Colourfulness as Hasler and Süsstrunk measure it.
  const colourful = Math.hypot(spread(sumA, squareA), spread(sumB, squareB)) +
    0.3 * Math.hypot(sumA / count, sumB / count)
  const wanted = 0.12 + 0.24 * art.vivid * (1 - art.grey * 0.6)

  return {
    colour: 1 - clamp(Math.abs(colourful - wanted) / 0.25),
    // Flat all over is dull, and black against white everywhere is noise.
    depth: 1 - clamp(Math.abs(spread(sumL, squareL) - 0.17) / 0.17)
  }
}
