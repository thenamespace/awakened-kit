import * as OwnedNft from "@awakened-fun/widget/OwnedNft"
import * as Arr from "effect/Array"
import * as Predicate from "effect/Predicate"

import type { Display } from "../api/models.ts"

/** What a provider says of an NFT. Whoever made the NFT wrote most of it, so nothing has a type yet. */
export interface Claims {
  readonly tokenUri: string | null
  readonly name: unknown
  readonly description: unknown
  /** The links to the picture, the best first. */
  readonly images: ReadonlyArray<unknown>
  readonly thumbnail: unknown
  readonly attributes: unknown
}

/** How a provider shows one NFT, and the link it read that from. */
export interface Shown {
  readonly id: string
  readonly tokenUri: string | null
  readonly display: Display | null
}

const textOf = (u: unknown): string | null => Predicate.isString(u) && u.trim() !== "" ? u.trim() : null

const pictureOf = (u: unknown): string | null => {
  const link = textOf(u)

  return link !== null && /^(?:https:\/\/|data:image\/)/iu.test(link) ? link : null
}

const traitOf = (u: unknown): Display["traits"] => {
  if (!Predicate.hasProperty(u, "value")) return []
  const { value } = u
  const isValue = Predicate.isString(value) || Predicate.isBoolean(value) ||
    (Predicate.isNumber(value) && Number.isFinite(value))

  return isValue ? [{ name: Predicate.hasProperty(u, "trait_type") ? textOf(u.trait_type) : null, value }] : []
}

/** What a page can show of an NFT, or `null` when there is neither a name nor a picture. */
export const displayOf = ({ attributes, description, images, name, thumbnail, tokenUri }: Claims): Display | null => {
  const image = images.map(pictureOf).find(Predicate.isNotNull) ?? null
  const title = textOf(name)
  if (title === null && image === null) return null
  // The NFT's own link says "hidden" where a provider's copy of the picture has a name of its own.
  const originalUrl = textOf(images.at(-1))

  return {
    name: title,
    description: textOf(description),
    image,
    thumbnail: pictureOf(thumbnail),
    traits: Arr.isArray(attributes) ? Arr.flatMap(attributes, traitOf) : [],
    isUnrevealed: OwnedNft.isUnrevealed({ name: title, tokenUri, image: { url: image, originalUrl } })
  }
}

/** What a page can show of an NFT the widget read. */
export const displayOfNft = (
  { description, image, name, tokenUri, traits }: OwnedNft.OwnedNft
): Display | null =>
  displayOf({
    tokenUri,
    name,
    description,
    images: [image.url, image.originalUrl],
    thumbnail: image.thumbnailUrl,
    attributes: Arr.map(traits, (trait) => ({ trait_type: trait.name, value: trait.value }))
  })
