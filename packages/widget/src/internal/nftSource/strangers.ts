import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import * as Schema from "effect/Schema"
import * as Transformation from "effect/SchemaTransformation"

import type * as OwnedNft from "../../OwnedNft.ts"

// Metadata is written by whoever made the NFT, and a provider passes it on. One NFT with a number for a name must not hide the
// others, so what has the wrong type reads as missing here.

/** @internal */
export const Text = Schema.Unknown.pipe(
  Schema.decodeTo(
    Schema.NullOr(Schema.String),
    Transformation.transform({ decode: (u) => Predicate.isString(u) ? u : null, encode: (text): unknown => text })
  ),
  Schema.withDecodingDefault(Effect.succeed(null))
)

const traitOf = (u: unknown): ReadonlyArray<typeof OwnedNft.Trait["Encoded"]> => {
  if (!Predicate.hasProperty(u, "value")) return []
  const { value } = u
  if (!Predicate.isString(value) && !Predicate.isBoolean(value) && !Number.isFinite(value)) return []
  const name = Predicate.hasProperty(u, "trait_type") && Predicate.isString(u.trait_type) ? u.trait_type : null

  return [{ name, value: value as string | number | boolean }]
}

/**
 * The traits in an NFT's `attributes`, without what is no trait.
 *
 * @internal
 */
export const traitsOf = (attributes: unknown): ReadonlyArray<typeof OwnedNft.Trait["Encoded"]> =>
  Arr.isArray(attributes) ? Arr.flatMap(attributes, traitOf) : []
