/** What a design is made of. Each part says which pictures it suits, and which themes it belongs to. */
import type * as Colors from "../../Colors.ts"
import type * as Light from "../../Light.ts"
import type * as Material from "../../Material.ts"
import type * as Pattern from "../../Pattern.ts"
import type { Art } from "./art.ts"

/** Parts of one theme look as if somebody chose them together. @internal */
export const themes = ["classic", "pop", "soft", "night", "tech", "craft"] as const

/** @internal */
export type Theme = typeof themes[number]

/** @internal */
export interface Part {
  /** Names it for what is learned from choices. */
  readonly name: string
  readonly themes: ReadonlyArray<Theme>
  /** How much each quality of a picture speaks for it, or against it. */
  readonly suits: Partial<Record<keyof Art, number>>
}

/** @internal */
export interface Scheme extends Part {
  readonly colors: Colors.Colors
}

/** @internal */
export const schemes: ReadonlyArray<Scheme> = [
  { name: "natural", themes: ["classic", "craft"], suits: { vivid: 0.5, detail: 0.2 }, colors: {} },
  { name: "vivid", themes: ["pop", "tech"], suits: { vivid: 0.7, flat: 0.3, grey: -0.5 }, colors: { mood: "vivid" } },
  {
    name: "vivid-gradient",
    themes: ["pop", "night"],
    suits: { vivid: 0.9, grey: -0.6 },
    colors: { mood: "vivid", from: "nft-gradient" }
  },
  {
    name: "background",
    themes: ["classic", "craft", "soft"],
    suits: { figure: 0.6, flat: 0.3, grey: -0.6 },
    colors: { from: "nft-background" }
  },
  { name: "pastel", themes: ["soft"], suits: { light: 0.9, dark: -0.8 }, colors: { mood: "pastel" } },
  {
    name: "pastel-gradient",
    themes: ["soft", "pop"],
    suits: { light: 0.8, vivid: 0.2, dark: -0.8 },
    colors: { mood: "pastel", from: "nft-gradient" }
  },
  { name: "dark", themes: ["night", "tech", "classic"], suits: { dark: 1, light: -0.5 }, colors: { mood: "dark" } },
  {
    name: "dark-gradient",
    themes: ["night"],
    suits: { dark: 1, vivid: 0.4, light: -0.6 },
    colors: { mood: "dark", from: "nft-gradient" }
  },
  { name: "mono", themes: ["craft", "tech"], suits: { grey: 1.2, vivid: -1 }, colors: { mood: "mono" } }
]

/** @internal */
export interface Motif extends Part {
  /** How much there is to look at, from 0 to 1. */
  readonly busy: number
  readonly pattern: Pattern.Pattern | ReadonlyArray<Pattern.Pattern> | null
}

/** @internal */
export const motifs: ReadonlyArray<Motif> = [
  { name: "plain", themes: ["soft", "craft"], suits: { detail: 0.5, grey: 0.3 }, busy: 0, pattern: null },
  { name: "rays", themes: ["classic"], suits: { flat: 0.3, figure: 0.4 }, busy: 0.15, pattern: { type: "rays" } },
  {
    name: "sunburst",
    themes: ["pop", "classic"],
    suits: { flat: 0.6, vivid: 0.5, detail: -0.6 },
    busy: 0.65,
    pattern: { type: "rays", colors: "accents" }
  },
  {
    name: "bang",
    themes: ["pop"],
    suits: { flat: 0.35, vivid: 0.35, pixel: -0.4 },
    busy: 0.55,
    pattern: [{ type: "burst", colors: "accents" }, { type: "halftone", strength: 0.7 }]
  },
  {
    name: "halftone",
    themes: ["pop", "classic"],
    suits: { flat: 0.6 },
    busy: 0.35,
    pattern: { type: "halftone", colors: "accents", strength: 0.8 }
  },
  {
    name: "dots",
    themes: ["pop", "soft"],
    suits: { flat: 0.6, light: 0.4, pixel: -0.4 },
    busy: 0.45,
    pattern: { type: "dots", colors: "accents", angle: 24 }
  },
  {
    name: "stripes",
    themes: ["pop", "soft"],
    suits: { flat: 0.5, light: 0.2 },
    busy: 0.55,
    pattern: { type: "stripes", colors: "accents", angle: 28 }
  },
  {
    name: "waves",
    themes: ["pop", "craft"],
    suits: { flat: 0.4, warm: 0.4 },
    busy: 0.6,
    pattern: { type: "waves", colors: "accents", scale: 1.3 }
  },
  {
    name: "scales",
    themes: ["soft", "classic"],
    suits: { light: 0.4, flat: 0.2 },
    busy: 0.3,
    pattern: { type: "scales" }
  },
  {
    name: "seigaiha",
    themes: ["craft", "soft"],
    suits: { warm: 0.4, light: 0.2 },
    busy: 0.5,
    pattern: { type: "scales", colors: "accents", scale: 1.2 }
  },
  {
    name: "triangles",
    themes: ["night", "tech", "pop"],
    suits: { vivid: 0.4 },
    busy: 0.3,
    pattern: { type: "triangles", vary: 0.3 }
  },
  {
    name: "terrazzo",
    themes: ["soft", "craft"],
    suits: { flat: 0.4, light: 0.4 },
    busy: 0.45,
    pattern: { type: "terrazzo", colors: "accents" }
  },
  {
    name: "memphis",
    themes: ["pop", "soft"],
    suits: { flat: 0.7, vivid: 0.4, pixel: -0.4 },
    busy: 0.35,
    pattern: { type: "memphis", colors: "accents" }
  },
  {
    name: "pixels",
    themes: ["tech", "pop"],
    suits: { pixel: 2, flat: -0.4 },
    busy: 0.55,
    pattern: { type: "pixels", colors: "accents", strength: 0.8 }
  },
  {
    name: "checks",
    themes: ["tech", "pop"],
    suits: { pixel: 1.2, flat: -0.2 },
    busy: 0.55,
    pattern: { type: "checks", colors: "accents" }
  },
  {
    name: "cubes",
    themes: ["tech", "pop"],
    suits: { pixel: 1, detail: -0.5 },
    busy: 0.7,
    pattern: { type: "cubes", colors: "accents" }
  },
  {
    name: "circuit",
    themes: ["tech", "night"],
    suits: { pixel: 0.7, dark: 0.5 },
    busy: 0.2,
    pattern: { type: "circuit" }
  },
  {
    name: "hexagons",
    themes: ["tech"],
    suits: { dark: 0.3, grey: 0.2 },
    busy: 0.4,
    pattern: { type: "hexagons", colors: "accents", strength: 0.8 }
  },
  {
    name: "contours",
    themes: ["craft", "night"],
    suits: { detail: 0.5, grey: 0.3, dark: 0.2 },
    busy: 0.25,
    pattern: { type: "contours" }
  },
  {
    name: "marble",
    themes: ["craft", "classic"],
    suits: { grey: 0.7, detail: 0.3 },
    busy: 0.25,
    pattern: { type: "marble" }
  },
  {
    name: "guilloche",
    themes: ["classic", "craft"],
    suits: { grey: 0.4, dark: 0.4, detail: 0.2 },
    busy: 0.25,
    pattern: { type: "guilloche" }
  },
  {
    name: "aurora",
    themes: ["night", "soft"],
    suits: { dark: 0.4, vivid: 0.4, detail: 0.3 },
    busy: 0.3,
    pattern: { type: "aurora", colors: "accents", strength: 0.75 }
  },
  {
    name: "galaxy",
    themes: ["night"],
    suits: { dark: 1, vivid: 0.3, light: -0.8 },
    busy: 0.35,
    pattern: [{ type: "nebula", colors: "accents", strength: 0.6 }, { type: "stars", colors: ["#ffffff"] }]
  },
  {
    name: "constellation",
    themes: ["night", "tech"],
    suits: { dark: 0.7, light: -0.4 },
    busy: 0.2,
    pattern: { type: "constellation" }
  },
  {
    name: "leaves",
    themes: ["craft", "soft"],
    suits: { light: 0.2, warm: 0.2, detail: 0.1, pixel: -0.8 },
    busy: 0.45,
    pattern: { type: "leaves", colors: "accents", strength: 0.9 }
  },
  {
    name: "outline",
    themes: ["craft", "classic"],
    suits: { figure: 0.45, flat: 0.35, detail: -0.4, pixel: 0.2 },
    busy: 0.35,
    pattern: { type: "art-outline", strength: 1 }
  },
  {
    name: "blur",
    themes: ["night", "soft", "craft"],
    suits: { detail: 1, vivid: 0.4, flat: -0.6, figure: -0.4 },
    busy: 0.3,
    pattern: { type: "art-blur" }
  },
  {
    name: "wrap",
    themes: ["craft", "pop", "night"],
    suits: { detail: 1.2, figure: -1.4, pixel: -0.3 },
    busy: 0.7,
    pattern: { type: "art-crop" }
  }
]

/** @internal */
export interface Finish extends Part {
  readonly material: Material.Material
}

/** @internal */
export const finishes: ReadonlyArray<Finish> = [
  {
    name: "foil",
    themes: ["classic", "pop", "night"],
    suits: { figure: 0.35, vivid: 0.35 },
    material: { type: "foil" }
  },
  { name: "gloss", themes: ["pop"], suits: { flat: 0.6 }, material: { type: "gloss" } },
  {
    name: "holographic",
    themes: ["night", "pop"],
    suits: { vivid: 0.75, grey: 0.2, warm: -0.1 },
    material: { type: "holographic" }
  },
  { name: "pearl", themes: ["soft"], suits: { light: 0.7 }, material: { type: "pearl" } },
  { name: "satin", themes: ["soft", "tech"], suits: { pixel: 0.4, detail: 0.2 }, material: { type: "satin" } },
  { name: "matte", themes: ["craft", "tech"], suits: { detail: 0.5, dark: 0.2 }, material: { type: "matte" } },
  {
    name: "paper",
    themes: ["craft"],
    suits: { warm: 0.4, detail: 0.4, vivid: -0.3 },
    material: { type: "paper" }
  },
  { name: "chrome", themes: ["tech", "classic"], suits: { grey: 0.8, dark: 0.2 }, material: { type: "chrome" } },
  { name: "brushed", themes: ["tech", "classic"], suits: { grey: 0.6, dark: 0.3 }, material: { type: "brushed" } },
  {
    name: "glitter",
    themes: ["soft", "night", "pop"],
    suits: { vivid: 0.3, light: 0.3 },
    material: { type: "glitter" }
  },
  { name: "glow", themes: ["night", "tech"], suits: { dark: 0.6, vivid: 0.4 }, material: { type: "glow" } }
]

/** @internal */
export interface Scene extends Part {
  readonly light: Light.Light
  readonly holo: "rainbow" | "cosmos" | "stripes" | "cracked" | "sparkle" | "none"
}

/** @internal */
export const scenes: ReadonlyArray<Scene> = [
  {
    name: "rays",
    themes: ["classic", "pop"],
    suits: { flat: 0.3, figure: 0.2 },
    light: { field: "rays", particles: "foil" },
    holo: "rainbow"
  },
  {
    name: "party",
    themes: ["pop"],
    suits: { flat: 0.4, vivid: 0.4 },
    light: { field: "rays", screen: "lines", particles: "confetti", amount: 1.3 },
    holo: "stripes"
  },
  {
    name: "blocks",
    themes: ["tech", "pop"],
    suits: { pixel: 1.6 },
    light: { field: "rings", screen: "pixels", particles: "pixels", amount: 1.3 },
    holo: "none"
  },
  {
    name: "halo",
    themes: ["soft", "craft", "classic"],
    suits: { light: 0.4, detail: 0.3 },
    light: { field: "glow", screen: "smooth", particles: "sparks" },
    holo: "sparkle"
  },
  {
    name: "blossom",
    themes: ["soft"],
    suits: { light: 0.6, vivid: 0.1 },
    light: { field: "glow", particles: "petals", amount: 1.3 },
    holo: "rainbow"
  },
  {
    name: "bubbles",
    themes: ["soft", "pop"],
    suits: { light: 0.4, flat: 0.3 },
    light: { field: "rings", particles: "bubbles" },
    holo: "rainbow"
  },
  {
    name: "northern",
    themes: ["night", "pop"],
    suits: { vivid: 0.5, dark: 0.2 },
    light: { field: "aurora", particles: "sparks", amount: 1.2 },
    holo: "cracked"
  },
  {
    name: "stars",
    themes: ["night"],
    suits: { dark: 0.8, light: -0.5 },
    light: { field: "stars", particles: "stars", amount: 1.3 },
    holo: "cosmos"
  },
  {
    name: "storm",
    themes: ["tech", "night"],
    suits: { dark: 0.4, grey: 0.2, pixel: 0.2 },
    light: { field: "lightning", screen: "lines", particles: "sparks" },
    holo: "stripes"
  },
  {
    name: "smoke",
    themes: ["craft", "night"],
    suits: { grey: 0.4, detail: 0.5 },
    light: { field: "smoke", screen: "smooth", particles: "embers" },
    holo: "sparkle"
  }
]
