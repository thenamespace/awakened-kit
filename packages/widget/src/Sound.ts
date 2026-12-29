/**
 * The sounds of the widget. They play only after somebody pressed something, because browsers allow no sooner.
 *
 * @stability unstable
 * @since 0.1.0
 */

/**
 * The moments that have a sound.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const cues = [
  "tap",
  "grab",
  "tear",
  "rip",
  "slide",
  "drop",
  "crack",
  "shell",
  "knock",
  "shatter",
  "frost",
  "melt",
  "creak",
  "smash",
  "land",
  "build",
  "eyes",
  "turn",
  "reveal",
  "key",
  "stamp",
  "copy",
  "close",
  "cancel"
] as const

/**
 * A moment that has a sound.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Cue = typeof cues[number]

/**
 * The instruments a character can speak with.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const voices = ["bassoon", "oboe", "clarinet", "harp", "cello", "marimba", "xylophone", "viola"] as const

/**
 * The instrument a character speaks with.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Voice = typeof voices[number]

/**
 * What a visitor hears.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Sound {
  /**
   * Leaves out all sound when `false`.
   *
   * @default true
   */
  readonly isOn?: boolean | undefined
  /**
   * From 0 to 1.
   *
   * @default 1
   */
  readonly volume?: number | undefined
  /**
   * `token` gives each NFT an instrument that it keeps. `null` is a character that says nothing aloud.
   *
   * @default "token"
   */
  readonly voice?: Voice | "token" | null | undefined
  /** Sounds of your own, as links, and `null` for silence. */
  readonly cues?: Readonly<Partial<Record<Cue, string | null>>> | undefined
}
