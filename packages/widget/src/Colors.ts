/**
 * The colours of a pack: found in the NFT's picture, or chosen by the site.
 *
 * @stability unstable
 * @since 0.1.0
 */

/**
 * Where the colours come from when the site does not set them.
 *
 * **Details**
 *
 * - `nft`: the strongest colour in the picture.
 * - `nft-gradient`: from its strongest colour to the next one.
 * - `nft-background`: the colour behind whoever is in it.
 * - `seed`: a colour of the token's own, whatever the picture looks like.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type From = "nft" | "nft-gradient" | "nft-background" | "seed"

/**
 * How the colours are tuned.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Mood = "natural" | "vivid" | "pastel" | "dark" | "neon" | "mono"

/**
 * The colours of a pack and of the light around it. Any CSS colour works.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Colors {
  /**
   * Where the colour of the pack comes from.
   *
   * @default "nft"
   */
  readonly from?: From | undefined
  /**
   * Turns the colours that were found into others of the same hue.
   *
   * @default "natural"
   */
  readonly mood?: Mood | undefined
  /** The pack's own colour, or two for a gradient. It wins over `from`. */
  readonly foil?: string | readonly [string, string] | null | undefined
  /**
   * The direction of a gradient, in degrees. 0 runs down.
   *
   * @default 20
   */
  readonly angle?: number | undefined
  /** The colour of the text. By default dark or light, whichever reads better. */
  readonly ink?: string | null | undefined
  /** The colours of patterns that use more than one. By default they are found in the picture. */
  readonly accents?: ReadonlyArray<string> | null | undefined
  /** The light while it wakes. */
  readonly light?: string | null | undefined
  /** A colour for each value of a trait, such as gold foil for `Fur: Solid Gold`. It wins over `foil`. */
  readonly trait?: { readonly name: string; readonly foils: Readonly<Record<string, string>> } | null | undefined
}

/**
 * Every mood.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const moods: ReadonlyArray<Mood> = ["natural", "vivid", "pastel", "dark", "neon", "mono"]

/**
 * Every place the colours can come from.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const origins: ReadonlyArray<From> = ["nft", "nft-gradient", "nft-background", "seed"]
