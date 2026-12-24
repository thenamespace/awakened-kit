import type * as Colors from "../../Colors.ts"
import { clamp, cssToHex, fromLch, hexOf, type Lch, lchOf, type Rgb, toHex, toLch } from "./colour.ts"

/** The colours of a pack, as `#rrggbb`. @internal */
export interface Palette {
  /** The pack and the card. */
  readonly foil: string
  /** The other end of a gradient. */
  readonly foilEnd: string | null
  /** Degrees. */
  readonly angle: number
  readonly ink: string
  /** For patterns with more than one colour. */
  readonly accents: ReadonlyArray<string>
  /** The light around it. */
  readonly light: string
  /** What the foil reflects. */
  readonly ground: string
}

const bins = 20
// Below this, a colour is a grey.
const grey = 0.035

/** How far two hues are from each other. @internal */
export const apart = (a: number, b: number) => Math.abs(Math.atan2(Math.sin(a - b), Math.cos(a - b)))

/**
 * The colours in a picture, the strongest first. `pixels` is RGBA, and `isSubject` weighs what is drawn above what is behind it.
 *
 * @internal
 */
export const findColours = (
  pixels: Uint8ClampedArray,
  isSubject: (pixel: number) => boolean
): ReadonlyArray<Lch> => {
  const found = Array.from({ length: bins }, () => ({ weight: 0, l: 0, c: 0, x: 0, y: 0, count: 0 }))
  const total = pixels.length / 4
  for (let i = 0; i < total; i++) {
    const rgb: Rgb = [(pixels[i * 4] ?? 0) / 255, (pixels[i * 4 + 1] ?? 0) / 255, (pixels[i * 4 + 2] ?? 0) / 255]
    const lch = toLch(rgb)
    if (lch.c < grey || lch.l < 0.22) continue
    const bin = found[Math.floor(((lch.h / (Math.PI * 2) + 1) % 1) * bins)]
    if (bin === undefined) continue
    const weight = lch.c ** 1.6 * (isSubject(i) ? 2.2 : 1)
    bin.weight += weight
    bin.l += lch.l * weight
    bin.c += lch.c * weight
    bin.x += Math.cos(lch.h) * weight
    bin.y += Math.sin(lch.h) * weight
    bin.count += 1
  }

  return found
    // A few bright pixels are an accent, not the colour of the thing.
    .filter((bin) => bin.count > total * 0.006)
    .sort((a, b) => b.weight - a.weight)
    .map((bin) => ({ l: bin.l / bin.weight, c: bin.c / bin.weight, h: Math.atan2(bin.y, bin.x) }))
}

const tune = (colour: Lch, mood: Colors.Mood): Lch => {
  switch (mood) {
    case "natural":
      return colour
    case "vivid":
      return { ...colour, l: clamp(colour.l, 0.6, 0.78), c: clamp(colour.c * 1.35, 0.17, 0.3) }
    case "pastel":
      return { ...colour, l: 0.87, c: clamp(colour.c * 0.45, 0.03, 0.075) }
    case "dark":
      return { ...colour, l: 0.3, c: clamp(colour.c * 0.65, 0.03, 0.11) }
    case "neon":
      return { ...colour, l: clamp(colour.l + 0.12, 0.74, 0.88), c: 0.32 }
    case "mono":
      return { ...colour, l: clamp(colour.l, 0.35, 0.85), c: 0 }
  }
}

const inkOn = ({ h, l }: Lch, isBright: boolean): string =>
  hexOf(l > (isBright ? 0.55 : 0.64) ? { l: 0.2, c: 0.05, h } : { l: 0.99, c: 0.005, h })

/**
 * @param found The colours of the picture, the strongest first.
 * @param behind The colour behind whoever is in the picture.
 * @param traits The NFT's traits.
 * @param random The token's own numbers.
 * @internal
 */
export const makePalette = (
  colors: Colors.Colors,
  found: ReadonlyArray<Lch>,
  behind: Lch,
  traits: ReadonlyArray<{ readonly name: string | null; readonly value: string | number | boolean }>,
  random: () => number,
  /** The material adds light of its own, so the text goes dark sooner. */
  isBright = false
): Palette => {
  const mood = colors.mood ?? "natural"
  const from = colors.from ?? "nft"
  const own: Lch = { l: 0.62 + random() * 0.14, c: 0.17, h: random() * Math.PI * 2 }
  const sources = from === "seed" ? [own, { ...own, h: own.h + 1.4 + random() }] : from === "nft-background"
    ? [behind, ...found]
    : found
  const [main] = sources
  const other = main === undefined ? undefined : sources.find((colour) => apart(colour.h, main.h) > 0.7)

  const wanted = colors.trait === undefined || colors.trait === null ? undefined : colors.trait
  const value = traits.find(({ name }) => name === wanted?.name)?.value
  const byTrait = value === undefined ? undefined : wanted?.foils[String(value)]
  const [siteFoil, siteEnd = null] = typeof colors.foil === "string" ? [colors.foil] : colors.foil ?? []
  const chosen = byTrait ?? siteFoil

  const picked: Lch = main === undefined
    ? { l: 0.836, c: 0.013, h: 4.77 }
    : from === "nft-background"
    ? main
    : { l: clamp(main.l, 0.52, 0.8), c: clamp(main.c * 1.25, 0.12, 0.23), h: main.h }
  const foil = chosen === undefined ? hexOf(tune(picked, mood)) : cssToHex(chosen)
  const base = lchOf(foil)
  const second = other ?? { ...picked, h: picked.h + 0.9 }
  const foilEnd = chosen !== undefined
    ? byTrait === undefined && siteEnd !== null ? cssToHex(siteEnd) : null
    : from === "nft-gradient"
    ? hexOf(tune({ l: clamp(second.l, 0.5, 0.8), c: clamp(second.c * 1.2, 0.1, 0.22), h: second.h }, mood))
    : null
  // The text sits on both ends of a gradient, so it goes by what is between them.
  const middle = foilEnd === null ? base : { ...base, l: (base.l + lchOf(foilEnd).l) / 2 }

  // Seen on the pack: apart from it in lightness, and no stronger than its mood.
  const strongest = { natural: 0.17, vivid: 0.23, pastel: 0.1, dark: 0.13, neon: 0.26, mono: 0 }[mood]
  const isPale = middle.l > 0.6
  const against = (colour: Lch, far: number): Lch => ({
    // Darkened, a yellow turns to mud. An orange does not.
    h: isPale && middle.l - far < 0.7 && Math.abs(apart(colour.h, 1.85)) < 0.55 ? 0.85 : colour.h,
    l: isPale ? Math.max(0.3, middle.l - far) : Math.min(0.92, middle.l + far),
    c: Math.min(colour.c, strongest)
  })
  const beside = apart(second.h, base.h) > 0.5 ? second : { ...second, h: base.h + 2.1 }
  // One colour that stands against the pack, a deeper shade of the pack itself, and a light. More would fight.
  const accents = colors.accents?.map(cssToHex) ?? [
    hexOf(against({ ...beside, c: clamp(beside.c * 1.2, 0.1, 0.23) }, 0.26)),
    hexOf(against({ ...base, c: base.c * 1.1 }, 0.2)),
    isPale ? "#ffffff" : hexOf({ l: 0.93, c: Math.min(0.03, base.c), h: base.h })
  ]
  const shine = other ?? main

  return {
    foil,
    foilEnd,
    angle: colors.angle ?? 20,
    ink: colors.ink
      ? cssToHex(colors.ink)
      : main === undefined && chosen === undefined
      ? "#17181c"
      : inkOn(middle, isBright),
    accents,
    light: colors.light
      ? cssToHex(colors.light)
      : shine === undefined
      ? "#dfe6f5"
      : hexOf({ l: 0.84, c: clamp(shine.c, 0.07, 0.15), h: shine.h }),
    ground: toHex(fromLch({ l: 0.93, c: Math.min(0.018, base.c), h: base.h }))
  }
}
