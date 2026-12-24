/**
 * What a pack is made of, and how it takes the light.
 *
 * @stability unstable
 * @since 0.1.0
 */

/**
 * The names of all materials.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const names = [
  "foil",
  "chrome",
  "holographic",
  "pearl",
  "brushed",
  "glitter",
  "gloss",
  "satin",
  "matte",
  "paper",
  "velvet",
  "glow"
] as const

/**
 * The name of a material.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Name = typeof names[number]

/**
 * A material and its settings.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Material {
  /**
   * What the pack is made of.
   *
   * @default "foil"
   */
  readonly type?: Name | undefined
  /** From 0, dull, to 1, a mirror. By default the material's own. */
  readonly shine?: number | null | undefined
  /**
   * How deep the folds are. 1 is as designed.
   *
   * @default 1
   */
  readonly wrinkles?: number | undefined
  /**
   * How far the pattern stands out of the pack, from -1, pressed in, to 1.
   *
   * @default 0
   */
  readonly emboss?: number | undefined
  /**
   * What the material is on. Around it the pack is matte, as with a foil stamp on paper.
   *
   * @default "all"
   */
  readonly on?: "all" | "pattern" | "print" | undefined
  /** A picture the size of the pack. It shines where the picture is white. */
  readonly shineMap?: string | null | undefined
  /** A picture the size of the pack. It stands out where the picture is white. */
  readonly embossMap?: string | null | undefined
}
