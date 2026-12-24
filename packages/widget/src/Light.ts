/**
 * The awakening's effect: the light around the card, what flies out of it, and how long it takes.
 *
 * @stability unstable
 * @since 0.1.0
 */

/**
 * What the light looks like.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const fields = ["rays", "rings", "glow", "aurora", "smoke", "lightning", "stars", "none"] as const

/**
 * The shape of the light.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Field = typeof fields[number]

/**
 * What the light is made of.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const screens = ["dots", "pixels", "lines", "crosses", "smooth"] as const

/**
 * The points the light is made of. `smooth` has none.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Screen = typeof screens[number]

/**
 * What flies out of the card.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const particles = [
  "foil",
  "confetti",
  "petals",
  "pixels",
  "sparks",
  "stars",
  "hearts",
  "bubbles",
  "snow",
  "embers",
  "none"
] as const

/**
 * The bits that fly out of the card.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Particles = typeof particles[number]

/**
 * The effect of an awakening.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Light {
  /**
   * The shape of the light behind the card.
   *
   * @default "rays"
   */
  readonly field?: Field | undefined
  /**
   * What the light is printed with.
   *
   * @default "dots"
   */
  readonly screen?: Screen | undefined
  /**
   * How bright it is, from 0 to 2.
   *
   * @default 1
   */
  readonly strength?: number | undefined
  /** The two colours of the light. By default the pack's colour and its light. */
  readonly colors?: readonly [string, string] | null | undefined
  /**
   * What flies out when it wakes.
   *
   * @default "foil"
   */
  readonly particles?: Particles | undefined
  /** Pictures that fly out instead. */
  readonly particleImage?: string | null | undefined
  /**
   * How many there are. 1 is as designed.
   *
   * @default 1
   */
  readonly amount?: number | undefined
  /**
   * How fast it plays: 2 takes half as long.
   *
   * @default 1
   */
  readonly speed?: number | undefined
}
