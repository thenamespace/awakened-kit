/**
 * What is printed all over a pack: a built-in pattern, a picture that repeats, or a drawing of your own.
 *
 * **Details**
 *
 * A pattern is drawn from a seed. With the token's own seed every NFT gets its own print, and always the same one.
 *
 * @stability unstable
 * @since 0.1.0
 */

/**
 * The built-in patterns by family.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const families = {
  classic: ["rays", "stripes", "dots", "checks", "grid", "zigzag", "plaid", "argyle", "houndstooth"],
  print: ["halftone", "burst", "speed", "riso", "newsprint", "guilloche"],
  organic: ["waves", "blobs", "marble", "contours", "smoke", "camo", "leaves"],
  geometric: ["triangles", "hexagons", "terrazzo", "mosaic", "memphis", "cubes", "scales", "truchet"],
  digital: ["pixels", "glitch", "circuit", "scanlines", "ascii", "matrix"],
  space: ["stars", "nebula", "aurora", "orbits", "constellation"],
  artwork: ["art-tiles", "art-blur", "art-crop", "art-pixels", "art-halftone", "art-outline"],
  text: ["names", "numbers", "logos"]
} as const

/**
 * A family of built-in patterns.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Family = keyof typeof families

/**
 * The name of a built-in pattern.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Name = typeof families[Family][number]

/**
 * The names of all built-in patterns.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const names: ReadonlyArray<Name> = Object.values(families).flat()

/**
 * What a drawing of your own gets.
 *
 * **Details**
 *
 * The origin is the middle of the eyes. A pack is 252 by 378, and the canvas is already scaled and turned as the site asked.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Brush {
  readonly context: CanvasRenderingContext2D
  /** Draw from `-reach` to `reach` both ways to cover everything, whatever the angle and the scale. */
  readonly reach: number
  /** How close things are: 1 is as designed, 2 twice as close. */
  readonly density: number
  /** At least one. Take them with `color`, which starts again at the end. */
  readonly colors: ReadonlyArray<string>
  readonly color: (index: number) => string
  /** The next number from 0 to 1. The same NFT gets the same ones every time. */
  readonly random: () => number
  /** The NFT's picture, square. */
  readonly picture: HTMLCanvasElement
  /** Whoever is in the picture, without the background, when they could be lifted out of it. */
  readonly figure: HTMLCanvasElement | null
  /** The site's logo, when it has one. */
  readonly logo: HTMLImageElement | null
  readonly title: string
  /** The token ID with a `#` before it, shortened when it is long. */
  readonly number: string
}

/**
 * Settings that every pattern has.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Options {
  /**
   * How large the shapes are.
   *
   * @default 1
   */
  readonly scale?: number | undefined
  /**
   * In degrees.
   *
   * @default 0
   */
  readonly angle?: number | undefined
  /**
   * How close together they are.
   *
   * @default 1
   */
  readonly density?: number | undefined
  /**
   * From 0 to 1.
   *
   * @default 1
   */
  readonly strength?: number | undefined
  /**
   * `tone` is a lighter and a darker shade of the pack. `accents` are the other colours of the NFT.
   *
   * @default "tone"
   */
  readonly colors?: "tone" | "accents" | ReadonlyArray<string> | undefined
  /**
   * `token` gives each NFT its own, `collection` gives a collection one. Any other text is a seed itself.
   *
   * @default "token"
   */
  readonly seed?: string | undefined
  /**
   * How much the seed changes the angle and the scale, from 0 to 1.
   *
   * @default 0
   */
  readonly vary?: number | undefined
}

/**
 * A built-in pattern. With several names, the seed picks one of them for each NFT.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface BuiltIn extends Options {
  readonly type: Name | "any" | ReadonlyArray<Name>
}

/**
 * A picture that repeats. Its server has to let other websites read it (CORS).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Image extends Options {
  readonly type: "image"
  readonly url: string
}

/**
 * A drawing of your own.
 *
 * **Example** (One big circle in a random place)
 *
 * ```ts import.meta.vitest
 * import type { Pattern } from "@awakened-fun/widget"
 *
 * const circle: Pattern.Custom = {
 *   type: "custom",
 *   draw: ({ color, context, random }) => {
 *     context.fillStyle = color(0)
 *     context.beginPath()
 *     context.arc(random() * 80 - 40, random() * 80 - 40, 60, 0, Math.PI * 2)
 *     context.fill()
 *   }
 * }
 *
 * circle.type // => "custom"
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Custom extends Options {
  readonly type: "custom"
  readonly draw: (brush: Brush) => void
}

/**
 * One layer of print.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Pattern = BuiltIn | Image | Custom
