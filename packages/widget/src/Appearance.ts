/**
 * How the widget looks: one plain object, from a single preset to every detail.
 *
 * **Details**
 *
 * - Everything is optional. What you leave out comes from the preset, and then from the default look.
 * - All of it but `pattern.draw` is plain data, so it can be JSON.
 * - Pictures need a server that lets other websites read them (CORS), because they are drawn in 3D.
 *
 * **Example** (From a preset to details)
 *
 * ```ts import.meta.vitest
 * import type { Appearance } from "@awakened-fun/widget"
 *
 * const appearance: Appearance.Appearance = {
 *   preset: "holo",
 *   colors: { foil: "#7c3aed" },
 *   pattern: { type: ["waves", "dots"], scale: 1.4 },
 *   print: { brand: "My site" }
 * }
 *
 * appearance.preset // => "holo"
 * ```
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as Colors from "./Colors.ts"
import type * as Design from "./Design.ts"
import type * as Light from "./Light.ts"
import type * as Material from "./Material.ts"
import type * as Pattern from "./Pattern.ts"
import type * as Preset from "./Preset.ts"
import type * as Share from "./Share.ts"
import type * as Sound from "./Sound.ts"
import type * as Words from "./Words.ts"

/**
 * A sticker on the pack.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Sticker {
  /** A picture, or leave it out for a badge with `text`. */
  readonly image?: string | undefined
  readonly text?: string | undefined
  /**
   * Of a badge.
   *
   * @default "burst"
   */
  readonly shape?: "burst" | "circle" | "pill" | "square" | undefined
  /** Its middle, from 0 on the left to 1 on the right. */
  readonly x: number
  /** Its middle, from 0 at the top to 1 at the bottom. */
  readonly y: number
  /**
   * Its width, as a part of the pack's.
   *
   * @default 0.3
   */
  readonly size?: number | undefined
  /**
   * In degrees.
   *
   * @default 0
   */
  readonly angle?: number | undefined
  /**
   * Of a badge.
   *
   * @default "#ffd400"
   */
  readonly color?: string | undefined
  /**
   * Of the badge's text.
   *
   * @default "#0d0d0f"
   */
  readonly ink?: string | undefined
}

/**
 * The band that is pulled to open the pack.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Strip {
  /**
   * What it says.
   *
   * @default "Pull to open"
   */
  readonly text?: string | undefined
  /** By default white, or black on a white pack. */
  readonly color?: string | null | undefined
  readonly ink?: string | null | undefined
}

/**
 * What is printed on the pack.
 *
 * **Details**
 *
 * In `title`, `subtitle` and `edition`, `{nft}` is the NFT's name, `{collection}` its collection and `{id}` its number.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Print {
  /** Text at the top, or `null` for none. */
  readonly brand?: string | null | undefined
  /** A picture at the top instead of `brand`. */
  readonly logo?: string | null | undefined
  /**
   * The large text, or `null` for none.
   *
   * @default "{nft}"
   */
  readonly title?: string | null | undefined
  /**
   * The small text under it, or `null` for none.
   *
   * @default "{collection}"
   */
  readonly subtitle?: string | null | undefined
  /** Small text at the top right. */
  readonly edition?: string | null | undefined
  /**
   * Where the texts start.
   *
   * @default "left"
   */
  readonly align?: "left" | "center" | undefined
  /** A CSS `font-family` that the page has loaded. By default the widget's own. */
  readonly font?: string | null | undefined
  /**
   * How thick the title is.
   *
   * @default 700
   */
  readonly weight?: number | undefined
  /**
   * Prints the title in capitals or in small letters.
   *
   * @default "none"
   */
  readonly letters?: "none" | "upper" | "lower" | undefined
  /**
   * What is behind the texts. By default a plate, only where the pattern would make a text hard to read.
   */
  readonly label?: "none" | "plate" | "band" | null | undefined
  /**
   * Prints a barcode of the token number.
   *
   * @default false
   */
  readonly barcode?: boolean | undefined
  readonly stickers?: ReadonlyArray<Sticker> | undefined
  readonly strip?: Strip | undefined
  /**
   * How the ends of the pack are cut.
   *
   * @default "zigzag"
   */
  readonly edge?: "zigzag" | "straight" | "wave" | undefined
  /** A picture over the whole front instead of colours and patterns. 2 wide by 3 high, at best 768 by 1152. */
  readonly wrap?: string | null | undefined
}

/**
 * The sleeping eyes on the pack and on the card. They open when it wakes.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Eyes {
  /**
   * `bare` has no band, `image` shows a picture of yours, and `none` leaves them out.
   *
   * @default "visor"
   */
  readonly style?: "visor" | "goggles" | "pixel" | "bare" | "image" | "none" | undefined
  /** The colour of the band. */
  readonly band?: string | undefined
  /** The colour of the shut eyes. By default white, or the ink where there is no band and the pack is light. */
  readonly eye?: string | null | undefined
  /**
   * How large they are.
   *
   * @default 1
   */
  readonly size?: number | undefined
  /** For `image`: asleep. */
  readonly image?: string | null | undefined
  /** For `image`: awake. By default the same picture. */
  readonly awakeImage?: string | null | undefined
}

/**
 * The names of the eyes.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const eyeStyles = ["visor", "goggles", "pixel", "bare", "image", "none"] as const

/**
 * The card inside the pack.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Card {
  /**
   * `plate` has the name under the picture, `frame` puts a border around it too, and `full` prints the name on the picture.
   *
   * @default "plate"
   */
  readonly layout?: "plate" | "frame" | "full" | undefined
  /**
   * What shines on it when it moves.
   *
   * @default "rainbow"
   */
  readonly holo?: "rainbow" | "cosmos" | "stripes" | "cracked" | "sparkle" | "none" | undefined
  /**
   * From 0 to 2.
   *
   * @default 1
   */
  readonly holoStrength?: number | undefined
  /**
   * How round the corners are, from 0 to 1.
   *
   * @default 0.4
   */
  readonly corners?: number | undefined
  /** The colour of the edge, or `null` for a thin line of light. */
  readonly border?: string | null | undefined
  /** The colour of the plate, or `null` for the pack's. */
  readonly paper?: string | null | undefined
  /** The colour of the text on the plate. */
  readonly ink?: string | null | undefined
  /** Prints the pack's pattern on the back too. */
  readonly pattern?: boolean | undefined
  /** A picture for the back. 63 wide by 88 high. */
  readonly back?: string | null | undefined
  /**
   * Lifts whoever is in the picture out of the card.
   *
   * @default true
   */
  readonly isLifted?: boolean | undefined
  /**
   * What the back says once it is awake. Each line links to where it can be looked up: ENS, 8004scan, the chain's explorer and OpenSea.
   *
   * @default ["name", "agent", "wallet", "nft"]
   */
  readonly facts?: ReadonlyArray<Fact> | undefined
}

/**
 * A line on the back of the card: its name, its number as an agent, its own wallet, or the NFT it is.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Fact = "name" | "agent" | "wallet" | "nft"

/**
 * The layouts of the card.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const cardLayouts = ["plate", "frame", "full"] as const

/**
 * The holographic finishes of the card.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const holos = ["rainbow", "cosmos", "stripes", "cracked", "sparkle", "none"] as const

/**
 * The button on the page.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Button {
  /**
   * `bar` has a pack and two lines, `pill` one line, and `icon` only the pack.
   *
   * @default "bar"
   */
  readonly style?: "bar" | "pill" | "icon" | undefined
  /**
   * `inline` leaves it where the element is in the page.
   *
   * @default "bottom"
   */
  readonly position?: "bottom" | "bottom-left" | "bottom-right" | "inline" | undefined
  /**
   * `pack` takes the colour of the pack.
   *
   * @default "dark"
   */
  readonly theme?: "dark" | "light" | "pack" | undefined
}

/**
 * What is around the pack while the widget is open.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Page {
  /**
   * How far the page is dimmed, from 0 to 1.
   *
   * @default 0.8
   */
  readonly dim?: number | undefined
  /** The colour it dims to. It has to be dark, because the text on it is white. */
  readonly color?: string | undefined
  /** A picture behind the pack. */
  readonly image?: string | null | undefined
  /**
   * Blurs the page, in pixels.
   *
   * @default 0
   */
  readonly blur?: number | undefined
  /** The CSS `font-family` of the texts, or `null` for the widget's own. */
  readonly font?: string | null | undefined
}

/**
 * The egg, and what is left of it once somebody woke up in it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Egg {
  /** A picture over the whole shell instead of colours and patterns. 25 wide by 28 high, with the front in the middle. */
  readonly wrap?: string | null | undefined
  /**
   * The colour of the shell on the inside, and where it breaks.
   *
   * @default "#efe4d2"
   */
  readonly inside?: string | undefined
  /**
   * The colour of the labels with the name and the facts.
   *
   * @default "#fffaf0"
   */
  readonly paper?: string | undefined
  /** The colour of the text on them. By default dark, or white on a dark label. */
  readonly ink?: string | null | undefined
  /**
   * Cuts whoever is in the picture out of it. Otherwise the whole picture is in the egg, in an oval frame.
   *
   * @default true
   */
  readonly isLifted?: boolean | undefined
  /**
   * What the back says once it is awake. Each line links to where it can be looked up: ENS, 8004scan, the chain's explorer and OpenSea.
   *
   * @default ["name", "agent", "wallet", "nft"]
   */
  readonly facts?: ReadonlyArray<Fact> | undefined
}

/**
 * The block of ice, and the slab that is left of it once somebody woke up in it. The whole picture is in it, so it suits every NFT.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Ice {
  /**
   * What the ice is like. `tinted` has the NFT's own colour.
   *
   * @default "clear"
   */
  readonly type?: "clear" | "cloudy" | "tinted" | "black" | undefined
  /**
   * `block` comes from a mould, and `chunk` was chopped off.
   *
   * @default "block"
   */
  readonly shape?: "block" | "chunk" | undefined
  /**
   * How thick the frost on it is, from 0 to 1.
   *
   * @default 0.6
   */
  readonly frost?: number | undefined
  /**
   * What grew in the frost: feathers, stars, or nothing.
   *
   * @default "ferns"
   */
  readonly crystals?: "ferns" | "stars" | "plain" | undefined
  /**
   * What the back says once it is awake. Each line links to where it can be looked up: ENS, 8004scan, the chain's explorer and OpenSea.
   *
   * @default ["name", "agent", "wallet", "nft"]
   */
  readonly facts?: ReadonlyArray<Fact> | undefined
}

/**
 * What the ice can be like.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const iceTypes = ["clear", "cloudy", "tinted", "black"] as const

/**
 * The shapes of the ice.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const iceShapes = ["block", "chunk"] as const

/**
 * What can grow in the frost.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const crystals = ["ferns", "stars", "plain"] as const

/**
 * The styles: what an NFT wakes up in. `card` is a pack that is torn open, with a card inside. `egg` is an egg that is cracked with a few
 * taps, and whoever is in it hatches. `ice` is a block of ice: the frost on it is rubbed off, and it breaks.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const styles = ["card", "egg", "ice"] as const

/**
 * What an NFT wakes up in.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Style = typeof styles[number]

/**
 * The settings that every style has.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Shared {
  /**
   * The look it starts from. `auto` designs one for each NFT from its picture: see `Design`.
   *
   * @default "classic"
   */
  readonly preset?: Preset.Name | "auto" | undefined
  /** What `auto` likes, learned with `Design.learn`. */
  readonly taste?: Design.Taste | undefined
  /**
   * A picture of whoever is in the NFT, with nothing behind them: a PNG or WebP that is clear around them, framed like the NFT's own picture.
   * The widget cuts most characters out itself, so this is for those it cannot. Make `appearance` a function to give each NFT its own.
   */
  readonly cutout?: string | null | undefined
  readonly colors?: Colors.Colors | undefined
  readonly eyes?: Eyes | undefined
  readonly light?: Light.Light | undefined
  readonly button?: Button | undefined
  readonly page?: Page | undefined
  readonly sound?: Sound.Sound | undefined
  readonly share?: Share.Share | undefined
  readonly words?: Partial<Words.Words> | undefined
}

/**
 * The settings of what is printed: the pack and the egg.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Printed extends Shared {
  /** One pattern, several on top of each other, or `null` for none. */
  readonly pattern?: Pattern.Pattern | ReadonlyArray<Pattern.Pattern> | null | undefined
  readonly material?: Material.Name | Material.Material | undefined
}

/**
 * The settings of the pack and its card.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface CardAppearance extends Printed {
  /**
   * What the NFT wakes up in.
   *
   * @default "card"
   */
  readonly style?: "card" | undefined
  readonly print?: Print | undefined
  readonly card?: Card | undefined
}

/**
 * The settings of the egg.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface EggAppearance extends Printed {
  /** What the NFT wakes up in. */
  readonly style: "egg"
  /** The font of the labels, and the brand on a picture that is shared. */
  readonly print?: Pick<Print, "brand" | "font" | "letters" | "logo" | "weight"> | undefined
  readonly egg?: Egg | undefined
}

/**
 * The settings of the block of ice.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface IceAppearance extends Shared {
  /** What the NFT wakes up in. */
  readonly style: "ice"
  /** The font of what is written in the frost, and the brand on a picture that is shared. */
  readonly print?: Pick<Print, "brand" | "font" | "letters" | "logo" | "weight"> | undefined
  readonly ice?: Ice | undefined
}

/**
 * How the widget looks and sounds. Its `style` says which settings there are besides the shared ones.
 *
 * **Example** (An egg)
 *
 * ```ts import.meta.vitest
 * import type { Appearance } from "@awakened-fun/widget"
 *
 * const appearance: Appearance.Appearance = {
 *   style: "egg",
 *   pattern: { type: "dots" },
 *   egg: { inside: "#ffe9f0" }
 * }
 *
 * appearance.style // => "egg"
 * ```
 *
 * **Example** (A block of ice)
 *
 * ```ts import.meta.vitest
 * import type { Appearance } from "@awakened-fun/widget"
 *
 * const appearance: Appearance.Appearance = {
 *   style: "ice",
 *   ice: { type: "tinted", shape: "chunk", crystals: "stars" }
 * }
 *
 * appearance.style // => "ice"
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Appearance = CardAppearance | EggAppearance | IceAppearance
