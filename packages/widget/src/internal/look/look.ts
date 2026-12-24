import type { Appearance } from "../../Appearance.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import * as Pattern from "../../Pattern.ts"
import { type Artwork, readArtwork } from "./artwork.ts"
import { makePalette, type Palette } from "./palette.ts"
import { loadPicture } from "./pictures.ts"
import { randomFrom, seedOf } from "./random.ts"
import { resolve, type Resolved } from "./resolve.ts"

/** One layer of print with everything the seed decides decided. @internal */
export interface Layer {
  readonly pattern: Pattern.Pattern
  /** The built-in pattern to draw, or `null` for a picture or a drawing of the site's own. */
  readonly name: Pattern.Name | null
  readonly scale: number
  readonly angle: number
  readonly density: number
  readonly strength: number
  readonly colors: ReadonlyArray<string> | "tone"
  /** Starts again at the same numbers each time it is drawn. */
  readonly random: () => () => number
}

/** One NFT dressed in an appearance: all that is drawn from. @internal */
export interface Look {
  /** Names the token on every chain. */
  readonly id: string
  readonly title: string
  readonly collection: string
  /** `#2640`, or `#7260…4502` for a long one. */
  readonly number: string
  readonly appearance: Resolved
  readonly palette: Palette
  readonly artwork: Artwork
  readonly layers: ReadonlyArray<Layer>
  /** The pictures the appearance names. One that cannot be read is missing. */
  readonly pictures: ReadonlyMap<string, HTMLImageElement>
  /** Links the site gave that could not be read. */
  readonly unreadable: ReadonlyArray<string>
}

/** @internal */
export const idOf = ({ address, chainId, tokenId }: OwnedNft): string =>
  `${chainId}:${address.toLowerCase()}:${tokenId}`

/** @internal */
export const numberOf = ({ tokenId }: OwnedNft): string => {
  const digits = `${tokenId}`

  return digits.length > 9 ? `#${digits.slice(0, 4)}…${digits.slice(-4)}` : `#${digits}`
}

/** @internal */
export const titleOf = (nft: OwnedNft): string => nft.name ?? `${nft.collection.name ?? ""} ${numberOf(nft)}`.trim()

const picked = (type: Pattern.BuiltIn["type"], random: () => number): Pattern.Name => {
  if (typeof type === "string" && type !== "any") return type
  // Text over text cannot be read, and the picture's own patterns depend on the picture.
  const choices = type === "any"
    ? [...Pattern.families.classic, ...Pattern.families.organic, ...Pattern.families.geometric]
    : type

  return choices[Math.floor(random() * choices.length)] ?? "rays"
}

const layerOf = (nft: OwnedNft, palette: Palette) => (pattern: Pattern.Pattern, index: number): Layer => {
  const { seed = "token", vary = 0 } = pattern
  const source = seed === "token" ? idOf(nft) : seed === "collection" ? `${nft.chainId}:${nft.address}` : seed
  const random = randomFrom(`${source}/${index}/choice`)
  const name = pattern.type === "image" || pattern.type === "custom" ? null : picked(pattern.type, random)

  return {
    pattern,
    name,
    scale: (pattern.scale ?? 1) * 2 ** ((random() * 2 - 1) * 0.8 * vary),
    angle: (pattern.angle ?? 0) + (random() * 2 - 1) * 180 * vary,
    density: Math.min(4, Math.max(0.2, pattern.density ?? 1)),
    strength: pattern.strength ?? 1,
    colors: pattern.colors === undefined || pattern.colors === "tone"
      ? "tone"
      : pattern.colors === "accents"
      ? palette.accents
      : pattern.colors.length === 0
      ? "tone"
      : pattern.colors,
    random: () => randomFrom(`${source}/${index}/drawing`)
  }
}

const pictureLinks = ({ card, eyes, light, material, patterns, print }: Resolved): ReadonlyArray<string> =>
  [
    ...patterns.map((pattern) => pattern.type === "image" ? pattern.url : null),
    print.logo,
    print.wrap,
    ...print.stickers.map(({ image }) => image ?? null),
    eyes.style === "image" ? eyes.image : null,
    eyes.style === "image" ? eyes.awakeImage : null,
    card.back,
    material.shineMap,
    material.embossMap,
    light.particleImage
  ].filter((link) => link !== null).filter((link) => link !== "")

/**
 * Reads everything an NFT needs to be drawn in an appearance.
 *
 * @internal
 */
export const loadLook = async (nft: OwnedNft, appearance: Appearance): Promise<Look> => {
  const artwork = await artworkOf(nft)
  // Nothing of the designer loads for a site that chose a look itself.
  const designed = appearance.preset === "auto"
    ? (await import("../design/designer.ts")).design(nft, artwork, appearance, 1)[0]?.appearance
    : undefined
  const resolved = resolve(appearance, designed)
  const loaded = await Promise.all(
    pictureLinks(resolved).map((link) => loadPicture(link).then((image) => [link, image] as const))
  )

  return {
    ...dress(nft, artwork, resolved),
    pictures: new Map(loaded.filter((entry): entry is [string, HTMLImageElement] => entry[1] !== null)),
    unreadable: loaded.filter(([, image]) => image === null).map(([link]) => link)
  }
}

/** What is read from an NFT's picture. @internal */
export const artworkOf = (nft: OwnedNft): Promise<Artwork> => {
  const { originalUrl, thumbnailUrl, url } = nft.image
  const links = [url, thumbnailUrl, originalUrl].filter((link) => link !== null).filter((link) =>
    /^(?:https|data|blob):/iu.test(link)
  )

  return readArtwork(links, idOf(nft), numberOf(nft))
}

/** An NFT in an appearance, without the pictures that the appearance names. @internal */
export const dress = (nft: OwnedNft, artwork: Artwork, resolved: Resolved): Look => {
  const palette = makePalette(
    resolved.colors,
    artwork.colours,
    artwork.behind,
    nft.traits,
    randomFrom(`${idOf(nft)}/colours`),
    resolved.material.type === "holographic"
  )

  return {
    id: idOf(nft),
    title: titleOf(nft),
    collection: nft.collection.name ?? "",
    number: numberOf(nft),
    appearance: resolved,
    palette,
    artwork,
    layers: resolved.patterns.map(layerOf(nft, palette)),
    pictures: new Map(),
    unreadable: []
  }
}

/** The number that gives a token its voice. @internal */
export const voiceSeedOf = ({ id }: Look): number => seedOf(`${id}/voice`)
