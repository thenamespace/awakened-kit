import * as OwnedNft from "@awakened-fun/widget/OwnedNft"
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"

import { Trait } from "../api/models.ts"
import { isReadable, pathOf, toOriginal } from "../pictures/links.ts"

/** How an NFT looks, as it is kept. The links are where the picture is, not where a page gets it. */
export const Look = Schema.Struct({
  name: Schema.NullOr(Schema.String),
  description: Schema.NullOr(Schema.String),
  /** The links to the picture, the best first. */
  pictures: Schema.Array(Schema.String),
  /** A small copy that a website can read. */
  thumbnail: Schema.NullOr(Schema.String),
  /** The link the NFT itself names. */
  originalImage: Schema.NullOr(Schema.String),
  /** `null` when the metadata is in the link itself: it would only be long. */
  tokenUri: Schema.NullOr(Schema.String),
  traits: Schema.Array(Trait),
  isUnrevealed: Schema.Boolean
})
export type Look = typeof Look["Type"]

/** What a provider says of an NFT. Whoever made the NFT wrote most of it, so nothing has a type yet. */
export interface Claims {
  readonly tokenUri: string | null
  readonly name: unknown
  readonly description: unknown
  /** The provider's own links to the picture, the best first. */
  readonly images: ReadonlyArray<unknown>
  /** The link the NFT names. */
  readonly originalImage: unknown
  readonly thumbnail: unknown
  readonly attributes: unknown
}

/** How a provider shows one NFT, and the link it read that from. */
export interface Shown {
  readonly id: string
  readonly tokenUri: string | null
  readonly look: Look | null
}

const textOf = (u: unknown): string | null => Predicate.isString(u) && u.trim() !== "" ? u.trim() : null

// A gateway's link and the NFT's own lead to one file, so it is tried once, through our gateway.
const pictureOf = (u: unknown): string | null => {
  const link = textOf(u)
  if (link === null) return null

  return /^data:image\//iu.test(link) ? link : toOriginal(link)
}

const traitOf = (u: unknown): Look["traits"] => {
  if (!Predicate.hasProperty(u, "value")) return []
  const { value } = u
  const isValue = Predicate.isString(value) || Predicate.isBoolean(value)
    || (Predicate.isNumber(value) && Number.isFinite(value))

  return isValue ? [{ name: Predicate.hasProperty(u, "trait_type") ? textOf(u.trait_type) : null, value }] : []
}

/** How an NFT looks, or `null` when there is neither a name nor a picture. */
export const lookOf = (
  { attributes, description, images, name, originalImage, thumbnail, tokenUri }: Claims
): Look | null => {
  const pictures = Arr.dedupe(Arr.filter(Arr.map([...images, originalImage], pictureOf), Predicate.isNotNull))
  const title = textOf(name)
  if (title === null && pictures.length === 0) return null
  const small = pictureOf(thumbnail)
  const original = textOf(originalImage)

  return {
    name: title,
    description: textOf(description),
    pictures,
    thumbnail: small !== null && isReadable(small) ? small : null,
    originalImage: original === null ? null : toOriginal(original),
    tokenUri: tokenUri === null || tokenUri.startsWith("data:") ? null : tokenUri,
    traits: Arr.isArray(attributes) ? Arr.flatMap(attributes, traitOf) : [],
    // The NFT's own link says "hidden" where a provider's copy of the picture has a name of its own.
    isUnrevealed: OwnedNft.isUnrevealed({
      name: title,
      tokenUri,
      image: { url: pictures[0] ?? null, originalUrl: original }
    })
  }
}

/** How an NFT looks that the widget read from its contract. */
export const lookOfNft = ({ description, image, name, tokenUri, traits }: OwnedNft.OwnedNft): Look | null =>
  lookOf({
    tokenUri,
    name,
    description,
    images: [image.url],
    originalImage: image.originalUrl,
    thumbnail: image.thumbnailUrl,
    attributes: Arr.map(traits, (trait) => ({ trait_type: trait.name, value: trait.value }))
  })

/** Whether both links lead to the same file. */
export const isSameFile = (a: string, b: string): boolean =>
  a === b || (pathOf(a) !== undefined && pathOf(a) === pathOf(b))
