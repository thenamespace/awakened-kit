/** What a path and a query may say. */
import * as Schema from "effect/Schema"
import * as Transformation from "effect/SchemaTransformation"
import { type Address as Checksummed, getAddress, isAddress, maxUint256 } from "viem"

import { chainIds } from "../chains.ts"

export const Address = Schema.String.check(
  Schema.makeFilter((text) => isAddress(text, { strict: false }), { expected: "an address, 0x and 40 hex digits" })
).pipe(
  Schema.decodeTo(
    Schema.String.pipe(Schema.refine((text): text is Checksummed => isAddress(text))),
    Transformation.transform({ decode: (text): string => getAddress(text), encode: (address) => address })
  )
)

export const ChainId = Schema.Literals(chainIds)

export const TokenId = Schema.String.check(
  Schema.makeFilter((text) => /^\d{1,78}$/u.test(text) && BigInt(text) <= maxUint256, {
    expected: "a token ID in decimal digits"
  })
).pipe(Schema.decodeTo(Schema.BigInt, Transformation.transform({ decode: BigInt, encode: String })))

export const Token = { chainId: ChainId, contract: Address, tokenId: TokenId }

/** Where each chain goes on. Chains are named once: each is a request to a provider, and anybody can write a cursor. */
export const ChainsCursor = Schema.fromJsonString(
  Schema.Array(Schema.Tuple([Schema.Literals(chainIds), Schema.NullOr(Schema.String)])).check(
    Schema.makeFilter(
      (positions) => positions.length > 0 && new Set(positions.map(([chainId]) => chainId)).size === positions.length,
      {
        expected: "each chain once"
      }
    )
  )
)

// The most contracts Alchemy takes in one request.
const maxCollections = 45

/** Contracts with their chains, as in `1:0x…,8453:0x…`. */
export const Collections = Schema.String.pipe(
  Schema.decodeTo(
    Schema.Array(Schema.Array(Schema.String)),
    Transformation.transform({
      decode: (text): ReadonlyArray<ReadonlyArray<string>> => text.split(",").map((part) => part.split(":")),
      encode: (parts: ReadonlyArray<ReadonlyArray<string>>) => parts.map((part) => part.join(":")).join(",")
    })
  ),
  Schema.decodeTo(
    Schema.Array(Schema.Tuple([Schema.FiniteFromString.pipe(Schema.decodeTo(ChainId)), Address])).check(
      Schema.isMaxLength(maxCollections)
    )
  )
)

/** Which picture, as the answers' links say it. */
export const Version = Schema.String.check(Schema.isPattern(/^[a-z0-9]{1,8}-[a-z0-9]{1,8}$/u))
export const Size = Schema.Literals(["256", "720"])
