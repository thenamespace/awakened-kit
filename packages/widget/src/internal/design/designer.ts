/**
 * Designs a pack for an NFT. It reads what the picture is like, tries every combination of colours, pattern, material and light on paper,
 * prints the best few, and ranks them by how they came out. The same NFT always gets the same design.
 */
import type {
  Appearance,
  CardAppearance,
  EggAppearance,
  Eyes,
  Ice,
  IceAppearance,
  Print,
  Printed
} from "../../Appearance.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import type { Artwork } from "../look/artwork.ts"
import { makeCanvas } from "../look/canvas.ts"
import { dress, idOf } from "../look/look.ts"
import { makePalette } from "../look/palette.ts"
import { randomFrom } from "../look/random.ts"
import { resolve } from "../look/resolve.ts"
import { printPack } from "../print/pack.ts"
import { type Art, readArt } from "./art.ts"
import {
  type Finish,
  finishes,
  type Motif,
  motifs,
  type Scene,
  scenes,
  type Scheme,
  schemes,
  type Theme
} from "./ingredients.ts"
import { calmness, markColours, markPrint, type Marks, suit, togetherness, total } from "./score.ts"

/** @internal */
export interface Designed {
  readonly appearance: Appearance
  readonly score: number
  readonly marks: Marks
}

/** The parts of one design. @internal */
export interface Recipe {
  readonly scheme: Scheme
  readonly motif: Motif
  readonly finish: Finish
  readonly scene: Scene
}

interface Draft extends Recipe {
  readonly score: number
  readonly marks: Marks
}

const mono = "ui-monospace, SFMono-Regular, Menlo, monospace"

const leading = ({ finish, motif, scene, scheme }: Recipe): Theme => {
  const all = [...scheme.themes, ...motif.themes, ...finish.themes, ...scene.themes]
  const count = (theme: Theme) => all.filter((each) => each === theme).length

  return all.reduce((best, theme) => count(theme) > count(best) ? theme : best)
}

const eyesFor = (theme: Theme, { busy, name: motif }: Motif, art: Art, chance: number): Eyes => {
  // The eyes are what wakes, so only their band makes way for the drawing.
  if (motif === "outline") return { style: "bare" }
  if (art.pixel > 0.6) return { style: "pixel" }
  if (theme === "soft" && busy < 0.4) return { style: "bare" }

  return { style: theme === "pop" && chance > 0.6 ? "goggles" : "visor" }
}

const prints: Readonly<Record<Theme, Print>> = {
  classic: { edge: "zigzag" },
  pop: { edge: "zigzag", weight: 700 },
  soft: { edge: "wave", weight: 600 },
  night: { edge: "zigzag" },
  tech: { edge: "straight" },
  craft: { edge: "straight", weight: 600, edition: "{id}" }
}

const corners: Readonly<Record<Theme, number>> = {
  classic: 0.4,
  pop: 0.4,
  soft: 0.75,
  night: 0.45,
  tech: 0.15,
  craft: 0.2
}

/** The parts as an appearance, with what follows from them: the eyes, the shapes and the card. */
const compose = (recipe: Recipe, art: Art, chance: number): CardAppearance => {
  const { finish, motif, scene, scheme } = recipe
  const theme = leading(recipe)
  const isPixel = art.pixel > 0.6

  return {
    colors: scheme.colors,
    pattern: motif.pattern,
    material: finish.material,
    light: scene.light,
    eyes: eyesFor(theme, motif, art, chance),
    print: { ...prints[theme], ...(isPixel ? { font: mono, edge: "straight" } : {}) },
    card: {
      holo: scene.holo,
      corners: isPixel ? 0 : corners[theme],
      // Somebody who can be lifted out steps over the edge. Anything else is a picture in a frame, or fills the card.
      layout: isPixel || (art.figure === 0 && theme === "craft")
        ? "frame"
        : art.figure === 0 || theme === "night"
        ? "full"
        : "plate"
    }
  }
}

/** The same for an egg, which has none of what is printed on a pack and no card. */
const asEgg = ({ card: _, print, style: __, ...rest }: CardAppearance): EggAppearance => ({
  ...rest,
  style: "egg",
  print: { font: print?.font, letters: print?.letters, weight: print?.weight }
})

const ices: Readonly<Record<Theme, Ice>> = {
  classic: { type: "clear", crystals: "ferns" },
  pop: { type: "tinted", crystals: "stars" },
  soft: { type: "cloudy", crystals: "ferns" },
  night: { type: "black", crystals: "stars" },
  tech: { type: "clear", crystals: "plain" },
  craft: { type: "clear", shape: "chunk" }
}

/** The same for the ice, on which nothing is printed. */
const asIce = ({ colors, eyes, light, print }: CardAppearance, theme: Theme): IceAppearance => ({
  style: "ice",
  colors,
  eyes,
  light,
  print: { font: print?.font, letters: print?.letters, weight: print?.weight },
  ice: ices[theme]
})

const inStyle = (style: Appearance["style"], appearance: CardAppearance, recipe: Recipe): Appearance => {
  if (style === "egg") return asEgg(appearance)

  return style === "ice" ? asIce(appearance, leading(recipe)) : appearance
}

/** What the site decided itself is not up for change. */
const partsFor = ({ colors, material, pattern }: Printed) => {
  const own = { name: "own", themes: [], suits: {} }

  return {
    schemes: colors?.foil === undefined && colors?.from === undefined && colors?.mood === undefined
      ? schemes
      : [{ ...own, colors: {} }],
    motifs: pattern === undefined ? motifs : [{ ...own, busy: 0.3, pattern }],
    finishes: material === undefined
      ? finishes
      : [{ ...own, material: typeof material === "string" ? { type: material } : material }]
  }
}

/** A rainbow over a dark colour turns it to mud. */
const cleanness = (scheme: Scheme, finish: Finish): number =>
  scheme.colors.mood === "dark" && finish.name === "holographic" ? 0 : 1

const likeness = (a: Recipe, b: Recipe): number =>
  (a.motif === b.motif ? 0.5 : 0) + (a.scheme === b.scheme ? 0.3 : 0) + (a.finish === b.finish ? 0.15 : 0) +
  (a.scene === b.scene ? 0.05 : 0)

/** How many combinations with the same pattern are compared. */
const perMotif = 40

/** The best first, and each unlike the ones before it. */
const pickApart = (drafts: ReadonlyArray<Draft>, count: number): ReadonlyArray<Draft> => {
  const rest = [...drafts]
  const picked: Array<Draft> = []
  while (picked.length < count && rest.length > 0) {
    const worth = (draft: Draft) =>
      draft.score - 2.4 * Math.max(0, ...picked.map((other) => likeness(draft, other))) -
      picked.filter(({ motif }) => motif === draft.motif).length
    let best = 0
    for (let i = 1; i < rest.length; i++) if (worth(rest[i]!) > worth(rest[best]!)) best = i
    picked.push(...rest.splice(best, 1))
  }

  return picked
}

/** Every combination, scored by what is known without drawing it, and the `count` best that differ. @internal */
export const draft = (
  { art, artwork, id, site }: {
    readonly art: Art
    readonly artwork: Pick<Artwork, "behind" | "colours">
    readonly id: string
    readonly site: Appearance
  },
  count: number
): ReadonlyArray<Draft> => {
  const taste = site.taste ?? {}
  const parts = partsFor(site)
  const random = randomFrom(`${id}/design`)
  /** A part with its own numbers. `share` is how much of the chance it holds. */
  const rate = <P extends Motif | Finish | Scene | Scheme>(
    all: ReadonlyArray<P>,
    kind: string,
    share: number,
    more: (part: P) => Marks = () => ({})
  ) =>
    all.map((part) => {
      const marks: Marks = {
        ...more(part),
        [kind]: suit(part, art),
        chance: random() * share,
        [`${kind}:${part.name}`]: 1
      }

      return { part, marks, score: total(marks, taste) }
    })
  const byScheme = rate<Scheme>(parts.schemes, "scheme", 0.2, (scheme) =>
    markColours(
      makePalette(
        { ...scheme.colors, ...site.colors },
        artwork.colours,
        artwork.behind,
        [],
        randomFrom(`${id}/colours`)
      ),
      artwork.colours,
      artwork.behind
    ))
  const byMotif = rate<Motif>(parts.motifs, "motif", 0.4, (motif) => ({ calm: calmness(motif.busy, art) }))
  const byFinish = rate<Finish>(parts.finishes, "finish", 0.2)
  const byScene = rate<Scene>(scenes, "scene", 0.2)
  const forTheme = total({ theme: 1 }, taste)
  const forClean = total({ clean: 1 }, taste)

  // Only the theme and the cleanness depend on more than one part, so the rest is added up, and most combinations never become an object.
  const combinations = byScheme.length * byMotif.length * byFinish.length * byScene.length
  const scores = new Float64Array(combinations)
  const at = (i: number) => {
    const scene = byScene[i % byScene.length]!
    const finish = byFinish[Math.floor(i / byScene.length) % byFinish.length]!
    const motif = byMotif[Math.floor(i / (byScene.length * byFinish.length)) % byMotif.length]!
    const scheme = byScheme[Math.floor(i / (byScene.length * byFinish.length * byMotif.length))]!

    return { scheme, motif, finish, scene }
  }
  for (let i = 0; i < combinations; i++) {
    const { finish, motif, scene, scheme } = at(i)
    scores[i] = scheme.score + motif.score + finish.score + scene.score +
      forTheme * togetherness(scheme.part.themes, motif.part.themes, finish.part.themes, scene.part.themes) +
      forClean * cleanness(scheme.part, finish.part)
  }
  // Without a limit, the best pattern would be all there is to choose from.
  const taken = new Map<number, number>()
  const best = Array.from(scores.keys()).sort((a, b) => (scores[b] ?? 0) - (scores[a] ?? 0)).filter((i) => {
    const motif = Math.floor(i / (byScene.length * byFinish.length)) % byMotif.length
    const uses = taken.get(motif) ?? 0
    taken.set(motif, uses + 1)

    return uses < perMotif
  })

  return pickApart(
    best.map((i) => {
      const { finish, motif, scene, scheme } = at(i)

      return {
        scheme: scheme.part,
        motif: motif.part,
        finish: finish.part,
        scene: scene.part,
        marks: {
          ...scheme.marks,
          ...motif.marks,
          ...finish.marks,
          ...scene.marks,
          theme: togetherness(scheme.part.themes, motif.part.themes, finish.part.themes, scene.part.themes),
          clean: cleanness(scheme.part, finish.part),
          // Lets two NFTs that are nearly the same come out differently.
          chance: [scheme, motif, finish, scene].reduce((sum, { marks }) => sum + (marks["chance"] ?? 0), 0)
        },
        score: scores[i] ?? 0
      }
    }),
    count
  )
}

const proof = { w: 96, h: 144 } as const

/** The `count` best designs for an NFT, the best first. What the site set in `site` stays as it is. @internal */
export const design = (nft: OwnedNft, artwork: Artwork, site: Appearance, count: number): ReadonlyArray<Designed> => {
  const id = idOf(nft)
  const art = readArt(artwork)
  const chance = randomFrom(`${id}/eyes`)()
  const { context } = makeCanvas(proof.w, proof.h, { willReadFrequently: true })

  return draft({ art, artwork, id, site }, Math.max(5, count * 2)).map((recipe) => {
    const appearance = compose(recipe, art, chance)
    printPack(context, dress(nft, artwork, resolve(site, appearance)))
    const { data } = context.getImageData(0, 0, proof.w, proof.h)
    const marks = { ...recipe.marks, ...markPrint(data, art) }

    return {
      appearance: inStyle(site.style, appearance, recipe),
      marks,
      score: total(marks, site.taste ?? {})
    }
  }).sort((a, b) => b.score - a.score).slice(0, count)
}
