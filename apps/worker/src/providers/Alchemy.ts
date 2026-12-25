import type * as Nft from "@awakened-fun/sdk/Nft"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Predicate from "effect/Predicate"
import * as Redacted from "effect/Redacted"
import * as Schema from "effect/Schema"
import type { Address } from "viem"

import { Address as AddressText, TokenId } from "../api/params.ts"
import type { Chain } from "../chains.ts"
import { lookOf, type Shown } from "../look/Look.ts"
import { idOf, type Token } from "../token.ts"
import { ask } from "./ask.ts"

/** Where a chain is read. */
export const rpcUrl = (key: Redacted.Redacted, { alchemy }: Chain): string =>
  `https://${alchemy}.g.alchemy.com/v2/${Redacted.value(key)}`

const Unsure = Schema.optional(Schema.Unknown)

const NftAnswer = Schema.Struct({
  contract: Schema.Struct({
    address: AddressText,
    name: Schema.optional(Schema.NullOr(Schema.String)),
    isSpam: Unsure
  }),
  tokenId: TokenId,
  tokenType: Schema.optional(Schema.NullOr(Schema.String)),
  balance: Unsure,
  tokenUri: Schema.optional(Schema.NullOr(Schema.String)),
  name: Unsure,
  description: Unsure,
  image: Schema.optional(
    Schema.NullOr(Schema.Struct({ cachedUrl: Unsure, pngUrl: Unsure, thumbnailUrl: Unsure, originalUrl: Unsure }))
  ),
  raw: Schema.optional(Schema.NullOr(Schema.Struct({ metadata: Unsure })))
})
const decodeNft = Schema.decodeUnknownOption(NftAnswer)

const shownOf = (chainId: number, nft: typeof NftAnswer["Type"]): Shown => {
  const tokenUri = nft.tokenUri ?? null
  const metadata = nft.raw?.metadata

  return {
    id: idOf({ chainId, address: nft.contract.address, tokenId: nft.tokenId }),
    tokenUri,
    look: lookOf({
      tokenUri,
      name: nft.name,
      description: nft.description,
      images: [nft.image?.cachedUrl, nft.image?.pngUrl],
      originalImage: nft.image?.originalUrl,
      thumbnail: nft.image?.thumbnailUrl,
      attributes: Predicate.hasProperty(metadata, "attributes") ? metadata.attributes : undefined
    })
  }
}

/** How NFTs of one chain look to Alchemy, 100 at most. */
export const readNfts = Effect.fn("Alchemy.readNfts")(function*(
  key: Redacted.Redacted,
  { alchemy, chainId }: Chain,
  tokens: ReadonlyArray<Token>
) {
  const { nfts } = yield* ask(
    "alchemy",
    HttpClientRequest.post(
      `https://${alchemy}.g.alchemy.com/nft/v3/${Redacted.value(key)}/getNFTMetadataBatch`
    ).pipe(HttpClientRequest.bodyJsonUnsafe({
      tokens: Arr.map(tokens, ({ address, tokenId }) => ({ contractAddress: address, tokenId: `${tokenId}` }))
    })),
    Schema.Struct({ nfts: Schema.Array(Schema.Unknown) })
  )

  return Arr.map(Arr.getSomes(Arr.map(nfts, (nft) => decodeNft(nft))), (nft) => shownOf(chainId, nft))
})

const standards: Readonly<Record<string, Nft.Standard>> = { ERC721: "erc721", ERC1155: "erc1155" }

/** One page of the NFTs a wallet holds on a chain, without what Alchemy takes for spam. */
export const readOwned = Effect.fn("Alchemy.readOwned")(function*(
  key: Redacted.Redacted,
  { alchemy, chainId }: Chain,
  owner: Address,
  // The only contracts to look in, or `undefined` for all.
  collections: ReadonlyArray<Address> | undefined,
  cursor: string | undefined
) {
  const { ownedNfts, pageKey } = yield* ask(
    "alchemy",
    HttpClientRequest.get(`https://${alchemy}.g.alchemy.com/nft/v3/${Redacted.value(key)}/getNFTsForOwner`, {
      urlParams: { owner, withMetadata: true, pageSize: 100, pageKey: cursor, "contractAddresses[]": collections }
    }),
    Schema.Struct({
      ownedNfts: Schema.Array(Schema.Unknown),
      pageKey: Schema.optional(Schema.NullOr(Schema.String))
    })
  )
  const nfts = Arr.filter(
    Arr.getSomes(Arr.map(ownedNfts, (nft) => decodeNft(nft))),
    // The docs say text, and the API answers a boolean.
    ({ contract }) => `${contract.isSpam}` !== "true"
  )

  return {
    items: Arr.map(nfts, (nft) => ({
      chainId,
      address: nft.contract.address,
      tokenId: nft.tokenId,
      standard: standards[nft.tokenType ?? ""] ?? null,
      amount: `${nft.balance ?? 1}`,
      collection: nft.contract.name ?? null,
      shown: shownOf(chainId, nft)
    })),
    cursor: pageKey ?? null
  }
})

const Tokens = Schema.Struct({
  data: Schema.Struct({
    tokens: Schema.Array(
      Schema.Struct({
        tokenAddress: Schema.NullOr(Schema.String),
        tokenBalance: Schema.String,
        tokenMetadata: Schema.optional(
          Schema.NullOr(
            Schema.Struct({
              name: Schema.optional(Schema.NullOr(Schema.String)),
              symbol: Schema.optional(Schema.NullOr(Schema.String)),
              decimals: Schema.optional(Schema.NullOr(Schema.Int)),
              logo: Schema.optional(Schema.NullOr(Schema.String))
            })
          )
        ),
        tokenPrices: Schema.optional(
          Schema.NullOr(Schema.Array(Schema.Struct({ currency: Schema.String, value: Schema.String })))
        )
      })
    ),
    pageKey: Schema.optional(Schema.NullOr(Schema.String))
  })
})

/** One page of the tokens an address holds on a chain, the coin included. */
export const readTokens = Effect.fn("Alchemy.readTokens")(function*(
  key: Redacted.Redacted,
  { alchemy }: Chain,
  address: Address,
  cursor: string | undefined
) {
  const { data } = yield* ask(
    "alchemy",
    HttpClientRequest.post(`https://api.g.alchemy.com/data/v1/${Redacted.value(key)}/assets/tokens/by-address`).pipe(
      HttpClientRequest.bodyJsonUnsafe({
        addresses: [{ address, networks: [alchemy] }],
        withMetadata: true,
        withPrices: true,
        includeNativeTokens: true,
        pageKey: cursor
      })
    ),
    Tokens
  )

  return { tokens: data.tokens, cursor: data.pageKey ?? null }
})
