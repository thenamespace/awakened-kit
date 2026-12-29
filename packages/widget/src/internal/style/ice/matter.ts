/** What the ice is made of: its colours, those of the frost on it, and those of the light over the water. */
import { clamp, cssToHex, fromLch, type Rgb, toLch, toLight, toLinear, toRgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { apart } from "../../look/palette.ts"
import { randomFrom } from "../../look/random.ts"

/** @internal */
export interface Matter {
  /** What it takes out of the light on the way, and the colour it gives back. */
  readonly absorb: Rgb
  readonly body: Rgb
  /** How much air is frozen in it. */
  readonly milk: number
  /** What the cold leaves of the picture's colours. */
  readonly chill: Rgb
  readonly snow: Rgb
}

const clear: Matter = {
  absorb: [0.5, 0.14, 0.08],
  body: [0.031, 0.043, 0.052],
  milk: 0,
  chill: [0.26, 0.46, 0.66],
  snow: [0.8, 0.93, 1]
}

const times = ([r, g, b]: Rgb, k: number): Rgb => [r * k, g * k, b * k]

/** @internal */
export const matterOf = ({ appearance: { ice: { type } }, palette }: Look): Matter => {
  if (type === "cloudy") return { ...clear, milk: 1, body: [0.05, 0.065, 0.075] }
  if (type === "black") {
    return {
      ...clear,
      absorb: [1.5, 1.2, 1.05],
      body: [0.008, 0.01, 0.013],
      chill: [0.6, 0.72, 0.85],
      snow: [0.34, 0.4, 0.48]
    }
  }
  if (type === "tinted") {
    const own = toLight(palette.foil)
    const hue = times(own, 1 / Math.max(...own, 0.05))

    return {
      ...clear,
      absorb: [1.25 - hue[0] * 1.2, 1.25 - hue[1] * 1.2, 1.25 - hue[2] * 1.2],
      body: times(hue, 0.07),
      chill: [0.45 + hue[0] * 0.5, 0.45 + hue[1] * 0.5, 0.5 + hue[2] * 0.5],
      snow: [0.62 + hue[0] * 0.3, 0.68 + hue[1] * 0.3, 0.72 + hue[2] * 0.3]
    }
  }

  return clear
}

/** An aurora is light, so it has to be bright and strong in colour. */
const shining = (l: number, c: number, h: number): Rgb => {
  const [r, g, b] = fromLch({ l: clamp(l, 0.7, 0.86), c: Math.max(0.15, c), h })

  return [toLinear(r), toLinear(g), toLinear(b)]
}
/** A real one is green, and violet high up. That is what a grey picture gets. */
const real = { low: 2.85, high: 5.1 } as const

/** The two colours of the aurora: at its foot, and high up. @internal */
export const auroraOf = ({ appearance: { light }, palette }: Look): { readonly low: Rgb; readonly high: Rgb } => {
  const [first, second] = light.colors ?? [palette.foil, palette.light]
  const [high, low] = [toLch(toRgb(cssToHex(first))), toLch(toRgb(cssToHex(second)))]
  const isGrey = high.c < 0.04 && low.c < 0.04
  const under = isGrey ? real.low : low.c < 0.04 ? high.h : low.h
  const over = isGrey ? real.high : high.c < 0.04 ? low.h : high.h
  // One colour alone looks like smoke, so the other goes a little further round.
  const isOne = light.colors === null && apart(under, over) < 0.7

  return { low: shining(low.l, low.c, under), high: shining(high.l, high.c, isOne ? under - 0.95 : over) }
}

/** The frost is one drawing, and each NFT has it another way round. @internal */
export const mirrorOf = (id: string): readonly [x: 1 | -1, y: 1 | -1] => {
  const random = randomFrom(`${id}/frost`)

  return [random() < 0.5 ? -1 : 1, random() < 0.5 ? -1 : 1]
}

/** A picture can always be seen through it, and there is always some to rub. @internal */
export const thicknessOf = ({ frost }: Look["appearance"]["ice"]): number => 0.35 + 0.65 * frost
