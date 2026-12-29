/**
 * What a visitor can do with an NFT that is awake: post it on X, or copy, save and send its picture.
 *
 * **Details**
 *
 * Texts are templates, written like Handlebars. `{{name}}` fills a value in, `{{#if name}}…{{else}}…{{/if}}` asks whether there is one, and
 * `{{#unless name}}…{{/unless}}` is the other way round. A value that is not known is left empty. The values:
 *
 * | Value            | What it is                                                     |
 * | ---------------- | -------------------------------------------------------------- |
 * | `title`          | The name it was given, or the NFT's own                        |
 * | `name`           | The name it was given, such as `Momo`                          |
 * | `address`        | Its full name, such as `momo.example.eth`                      |
 * | `nft`            | The NFT's own name, such as `Bored Ape Yacht Club #8817`       |
 * | `collection`     | The name of its collection                                     |
 * | `id`             | Its token ID                                                   |
 * | `agent`          | Its number as an agent                                         |
 * | `wallet`         | The address of its own wallet                                  |
 * | `chain`          | The name of its chain                                          |
 * | `agentUrl`       | Where its agent can be looked up                               |
 * | `nftUrl`         | Where the NFT can be looked up                                 |
 * | `page`           | The address of the page the widget is on, without its query    |
 *
 * **Example** (What a post says)
 *
 * ```ts import.meta.vitest
 * import type { Share } from "@awakened-fun/widget"
 *
 * const share: Share.Share = {
 *   post: "{{#if name}}Meet {{name}}, my {{collection}}.{{else}}My {{nft}} just woke up.{{/if}}",
 *   link: "https://example.com/agents/{{agent}}",
 *   via: "example",
 *   hashtags: ["awakened"]
 * }
 *
 * share.via // => "example"
 * ```
 *
 * @stability unstable
 * @since 0.1.0
 */

/**
 * The ways to share.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const ways = ["x", "copy", "save", "link", "more"] as const

/**
 * A way to share: a post on X, the picture copied or saved, the link copied, or whatever apps the visitor's own device has for it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Way = typeof ways[number]

/**
 * The shapes of the picture.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const shapes = ["wide", "square", "tall"] as const

/**
 * The shape of the picture: 1600 by 900 for a post, 1200 by 1200, or 1080 by 1920 for a story.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Shape = typeof shapes[number]

/**
 * What can be behind the NFT in the picture.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const backgrounds = ["print", "light"] as const

/**
 * What is behind the NFT in the picture: the pack's colours and pattern, or the look's light in the dark. For ice the light is its lake.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Background = typeof backgrounds[number]

/**
 * The picture that is shared. Its texts are templates, and `null` leaves one out.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Picture {
  /**
   * How wide and high it is.
   *
   * @default "wide"
   */
  readonly shape?: Shape | undefined
  /**
   * What is behind the NFT. For ice the default is `light`.
   *
   * @default "print"
   */
  readonly background?: Background | undefined
  /** A picture of yours behind the card instead. */
  readonly image?: string | null | undefined
  /**
   * The large text.
   *
   * @default "{{title}} is awake."
   */
  readonly title?: string | null | undefined
  /**
   * The line under it.
   *
   * @default "{{address}}"
   */
  readonly text?: string | null | undefined
  /**
   * The small line at the bottom.
   *
   * @default "{{#if agent}}Agent #{{agent}}{{#if chain}} on {{chain}}{{/if}}{{/if}}"
   */
  readonly footer?: string | null | undefined
}

/**
 * How an NFT that is awake can be shared.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Share {
  /**
   * Leaves the button out when `false`.
   *
   * @default true
   */
  readonly isOn?: boolean | undefined
  /** Which ways there are, and their order. `more` shows only on devices that have it. By default all of them. */
  readonly ways?: ReadonlyArray<Way> | undefined
  /** What a post says, as a template. With several, each NFT has one of them, so not everybody posts the same. */
  readonly post?: string | ReadonlyArray<string> | undefined
  /**
   * The link in the post, as a template, or `null` for none. X shows a preview of that page.
   *
   * @default "{{page}}"
   */
  readonly link?: string | null | undefined
  /** An account on X that the post names, with or without its `@`. */
  readonly via?: string | null | undefined
  /** With or without their `#`. */
  readonly hashtags?: ReadonlyArray<string> | undefined
  readonly picture?: Picture | undefined
}
