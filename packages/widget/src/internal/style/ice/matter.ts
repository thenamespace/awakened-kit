/** What the ice is made of: its colours, and those of the snow on it. */
import { type Rgb, toLight } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { randomFrom } from "../../look/random.ts"

/** @internal */
export interface Matter {
  /** Its own colour, what it takes out of the light, and how much of it is mist. */
  readonly body: Rgb
  readonly tint: Rgb
  readonly haze: number
  /** What the cold leaves of the picture's colours. */
  readonly chill: Rgb
  readonly snow: Rgb
  readonly shade: Rgb
  /** What is written in the snow. */
  readonly ink: Rgb
}

/** @internal */
export const clear: Matter = {
  body: [0.1, 0.27, 0.44],
  tint: [0.5, 0.16, 0.08],
  haze: 0.9,
  chill: [0.13, 0.25, 0.38],
  snow: [0.93, 0.98, 1],
  shade: [0.1, 0.24, 0.4],
  ink: [0.012, 0.03, 0.05]
}

/** @internal */
export const times = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k, b * k]
const between = (a: Rgb, b: Rgb, t: number): Rgb => [
  a[0] + (b[0] - a[0]) * t,
  a[1] + (b[1] - a[1]) * t,
  a[2] + (b[2] - a[2]) * t
]

/** @internal */
export const matterOf = ({ appearance: { ice: { type } }, palette }: Look): Matter => {
  if (type === "cloudy") return { ...clear, body: [0.42, 0.55, 0.66], haze: 5 }
  if (type === "black") {
    return {
      ...clear,
      body: [0.012, 0.018, 0.028],
      tint: [1.6, 1.3, 1.1],
      snow: [0.24, 0.29, 0.36],
      shade: [0.012, 0.02, 0.035],
      ink: [0.8, 0.88, 0.95]
    }
  }
  if (type === "tinted") {
    const own = toLight(palette.foil)
    const most = Math.max(...own, 0.05)
    const hue: Rgb = times(own, 1 / most)

    return {
      ...clear,
      body: times(hue, 0.42),
      tint: [1.1 - hue[0], 1.1 - hue[1], 1.1 - hue[2]],
      haze: 1,
      chill: between([0.16, 0.3, 0.45], times(hue, 0.6), 0.6),
      snow: between([0.9, 0.95, 1], hue, 0.32),
      shade: times(hue, 0.3)
    }
  }

  return clear
}

/** The frost is one drawing, and each NFT has it another way round. @internal */
export const mirrorOf = (id: string): readonly [x: 1 | -1, y: 1 | -1] => {
  const random = randomFrom(`${id}/frost`)

  return [random() < 0.5 ? -1 : 1, random() < 0.5 ? -1 : 1]
}

/** A picture can always be seen through it, and there is always some to rub. @internal */
export const thicknessOf = ({ frost }: Look["appearance"]["ice"]): number => 0.35 + 0.65 * frost
