import type { Appearance, OwnedNft } from "@awakened-fun/widget"

import { idOf } from "../nfts/idOf.ts"

/** A look while it is made. The settings of a style stay when somebody tries another one. */
export interface Look extends Omit<Appearance.CardAppearance, "style"> {
  readonly style?: Appearance.Style | undefined
  readonly egg?: Appearance.Egg | undefined
  readonly ice?: Appearance.Ice | undefined
}

/** What the widget takes: only the settings of the style that is chosen. */
export const forStyle = (
  { card, egg, ice, material, pattern, print, style = "card", ...look }: Look
): Appearance.Appearance => {
  if (style === "card") return { ...look, card, material, pattern, print }
  const { brand, font, letters, logo, weight } = print ?? {}
  const words = { brand, font, letters, logo, weight }

  return style === "egg"
    ? { ...look, style, egg, material, pattern, print: words }
    : { ...look, style, ice, print: words }
}

/** Every look somebody made here. */
export interface Looks {
  /** For the site, and for each NFT without a look of its own. */
  readonly site: Look
  readonly own: Readonly<Record<string, Look>>
}

/** Whose look: one NFT's by its id, or `null` for the site's. */
export type Whose = string | null

/** The button, the texts and how to share are the site's, so an NFT cannot have its own. */
const forNfts = ({ button: _, share: __, words: ___, ...look }: Look): Look => look

export const lookOf = ({ own, site }: Looks, whose: Whose): Look => {
  const look = whose === null ? undefined : own[whose]

  return look === undefined ? site : { ...look, button: site.button, share: site.share, words: site.words }
}

/** The first change of an NFT's look makes it its own. */
export const changeLook = (looks: Looks, whose: Whose, over: Look): Looks => {
  if (whose === null) return { ...looks, site: { ...looks.site, ...over } }
  const { button = looks.site.button, share = looks.site.share, words = looks.site.words } = over
  const site = { ...looks.site, button, share, words }
  const part = forNfts(over)
  if (Object.keys(part).length === 0) return { ...looks, site }

  return { site, own: { ...looks.own, [whose]: { ...forNfts(lookOf(looks, whose)), ...part } } }
}

export const replaceLook = (looks: Looks, whose: Whose, look: Look): Looks =>
  whose === null
    ? { ...looks, site: look }
    : {
      site: {
        ...looks.site,
        ...look.button && { button: look.button },
        ...look.share && { share: look.share },
        ...look.words && { words: look.words }
      },
      own: { ...looks.own, [whose]: forNfts(look) }
    }

export const forgetLook = (looks: Looks, whose: string): Looks => {
  const { [whose]: _, ...own } = looks.own

  return { ...looks, own }
}

/** What the widget takes: one look, or a function when some NFTs have their own. */
export const appearanceOf = (
  looks: Looks
): Appearance.Appearance | ((nft: OwnedNft.OwnedNft | null) => Appearance.Appearance) =>
  Object.keys(looks.own).length === 0
    ? forStyle(looks.site)
    : (nft) => forStyle(lookOf(looks, nft === null ? null : idOf(nft)))
