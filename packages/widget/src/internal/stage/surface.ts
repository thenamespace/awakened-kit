/** The materials: how a printed sheet takes the light. */
import type * as Material from "../../Material.ts"
import { flat, type Paint } from "../gpu/mesh.ts"
import { plainTexture, type Texture } from "../gpu/texture.ts"
import { number, triple } from "../gpu/uniforms.ts"
import { toLight } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { surfaceShader } from "./surfaceShader.ts"

interface Kind {
  readonly metal: number
  readonly rough: number
  /** Clear lacquer on top, and how rough that is. */
  readonly coat: number
  readonly coatRough: number
  /** Light through the ink, so the colour holds where the sheet reflects dark. */
  readonly glow: number
  /** How deep the folds look. */
  readonly folds: number
  readonly holo?: number
  readonly glitter?: number
  readonly iridescence?: number
  readonly anisotropy?: number
}

const kinds: Readonly<Record<Material.Name, Kind>> = {
  foil: { metal: 0.75, rough: 0.3, coat: 0.6, coatRough: 0.2, glow: 0.3, folds: 0.42 },
  chrome: { metal: 1, rough: 0.07, coat: 1, coatRough: 0.03, glow: 0.12, folds: 0.4 },
  holographic: { metal: 0.85, rough: 0.24, coat: 0.7, coatRough: 0.12, glow: 0.22, folds: 0.42, holo: 1 },
  pearl: { metal: 0.25, rough: 0.36, coat: 1, coatRough: 0.12, glow: 0.24, folds: 0.36, iridescence: 0.7 },
  brushed: { metal: 0.95, rough: 0.4, coat: 0.15, coatRough: 0.4, glow: 0.2, folds: 0.3, anisotropy: 0.95 },
  glitter: { metal: 0.7, rough: 0.42, coat: 0.5, coatRough: 0.2, glow: 0.3, folds: 0.38, glitter: 1 },
  gloss: { metal: 0, rough: 0.34, coat: 1, coatRough: 0.03, glow: 0.24, folds: 0.4 },
  satin: { metal: 0.35, rough: 0.52, coat: 0.25, coatRough: 0.45, glow: 0.26, folds: 0.36 },
  matte: { metal: 0, rough: 0.86, coat: 0, coatRough: 1, glow: 0.2, folds: 0.34 },
  paper: { metal: 0, rough: 1, coat: 0, coatRough: 1, glow: 0.18, folds: 0.24 },
  glow: { metal: 0.25, rough: 0.4, coat: 0.6, coatRough: 0.2, glow: 0.95, folds: 0.36 }
}

/** What a plain sheet is: ink on board, without lacquer. @internal */
export interface Sheet {
  /** Its own colour, or what the print on it is tinted with. */
  readonly tint?: string
  readonly metal: number
  readonly rough: number
  readonly coat?: number
  readonly glow?: number
}

const uniformsOf = ({ coat = 0, glow = 0, metal, rough, tint = "#ffffff" }: Sheet) => ({
  uTint: triple(...toLight(tint)),
  uMetal: number(metal),
  uRough: number(rough),
  uCoat: number(coat),
  uCoatRough: number(0),
  uFolds: number(),
  uIsMasked: number(),
  uFilm: number(),
  uBrushed: number(),
  uHolo: number(),
  uGlitter: number(),
  uGlow: number(glow),
  uLevel: number(1)
})

/** The print, what is pressed out of the sheet, and where it shines. @internal */
export interface Layers {
  readonly uPrint?: Texture
  readonly uRelief?: Texture
  readonly uMask?: Texture
}

const white = plainTexture(255, 255, 255, 255)
/** A sheet with nothing pressed out of it. */
const level = plainTexture(128, 128, 255, 255)

/** @internal */
export const createSurface = (sheet: Sheet, layers: Layers = {}) => {
  const uniforms = uniformsOf(sheet)
  let glow = sheet.glow ?? 0

  return {
    uniforms,
    /** The same sheet from behind has a paint of its own, with the same numbers. */
    paint: (side: NonNullable<Paint["side"]> = "front"): Paint => ({
      name: "surface",
      code: flat + surfaceShader,
      uniforms,
      textures: {
        uPrint: layers.uPrint ?? white,
        uRelief: layers.uRelief ?? level,
        uMask: layers.uMask ?? white
      },
      blend: "over",
      side
    }),
    /** `metalness` scales how metallic the kind is, for the card's back, which is printed board. */
    set: (
      { appearance: { material: { shine: polish, type } } }: Look,
      { isFolded = false, isMasked = false, metalness = 1 }: {
        readonly isFolded?: boolean
        readonly isMasked?: boolean
        readonly metalness?: number
      } = {}
    ): void => {
      const kind = kinds[type] ?? kinds.foil
      glow = kind.glow
      const rough = polish === null ? kind.rough : 0.95 - 0.92 * polish
      uniforms.uMetal.value = kind.metal * metalness
      uniforms.uRough.value = rough
      uniforms.uCoat.value = kind.coat
      uniforms.uCoatRough.value = polish === null ? kind.coatRough : Math.min(kind.coatRough, rough)
      uniforms.uFolds.value = isFolded ? kind.folds : 0
      uniforms.uIsMasked.value = isMasked ? 1 : 0
      uniforms.uFilm.value = kind.iridescence ?? 0
      uniforms.uBrushed.value = kind.anisotropy ?? 0
      uniforms.uHolo.value = kind.holo ?? 0
      uniforms.uGlitter.value = kind.glitter ?? 0
      uniforms.uGlow.value = glow
    },
    /** Light through the ink: 1 in the studio, 0 in the dark. */
    setLight: (level: number): void => {
      uniforms.uGlow.value = glow * level
      uniforms.uLevel.value = level
    }
  }
}
