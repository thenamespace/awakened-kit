import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as HttpClientRequest from "effect/http/HttpClientRequest"
import * as Redacted from "effect/Redacted"
import * as Schema from "effect/Schema"
import type { Address } from "viem"

import type { Chain } from "../chains.ts"
import { chainOf } from "../chains.ts"
import { lookOf, type Shown } from "../look/Look.ts"
import { idOf, type Token } from "../token.ts"
import { ask } from "./ask.ts"

const url = "https://api.opensea.io/api/v2"

// The most NFTs one request may name.
const maxNfts = 30

const withKey = (key: Redacted.Redacted) => HttpClientRequest.setHeader("x-api-key", Redacted.value(key))

const Nft = Schema.Struct({
  identifier: Schema.String,
  contract: Schema.String,
  name: Schema.optional(Schema.Unknown),
  description: Schema.optional(Schema.Unknown),
  image_url: Schema.optional(Schema.Unknown),
  display_image_url: Schema.optional(Schema.Unknown),
  original_image_url: Schema.optional(Schema.Unknown),
  metadata_url: Schema.optional(Schema.NullOr(Schema.String)),
  traits: Schema.optional(Schema.Unknown)
})
const decodeNft = Schema.decodeUnknownOption(Nft)
const Batch = Schema.Struct({ nfts: Schema.Array(Schema.Unknown) })

/** How NFTs of one chain look to OpenSea. One it does not know is missing. */
export const readNfts = Effect.fn("OpenSea.readNfts")(function*(
  key: Redacted.Redacted,
  { chainId, openSea }: Chain,
  tokens: ReadonlyArray<Token>
) {
  const answers = yield* Effect.forEach(
    Arr.chunksOf(tokens, maxNfts),
    (chunk) =>
      ask(
        "opensea",
        HttpClientRequest.post(`${url}/nfts/batch`).pipe(
          withKey(key),
          HttpClientRequest.bodyJsonUnsafe({
            identifiers: Arr.map(chunk, ({ address, tokenId }) => ({
              chain: openSea,
              contract_address: address,
              token_id: `${tokenId}`
            }))
          })
        ),
        Batch
      ),
    { concurrency: "unbounded" }
  )

  return Arr.map(
    Arr.getSomes(Arr.map(Arr.flatMap(answers, ({ nfts }) => nfts), (nft) => decodeNft(nft))),
    (nft): Shown => {
      const tokenUri = nft.metadata_url ?? null

      return {
        id: idOf({ chainId, address: nft.contract, tokenId: nft.identifier }),
        tokenUri,
        look: lookOf({
          tokenUri,
          name: nft.name,
          description: nft.description,
          images: [nft.image_url],
          originalImage: nft.original_image_url,
          thumbnail: nft.display_image_url,
          attributes: nft.traits
        })
      }
    }
  )
})

const Worth = Schema.Struct({
  total_value_usd: Schema.FiniteFromString,
  nft_value_usd: Schema.FiniteFromString,
  token_value_usd: Schema.FiniteFromString
})

/** What everything in a wallet is worth, in US dollars. */
export const readWorth = Effect.fn("OpenSea.readWorth")(function*(key: Redacted.Redacted, address: Address) {
  const worth = yield* ask(
    "opensea",
    HttpClientRequest.get(`${url}/account/${address}/portfolio`).pipe(withKey(key)),
    Worth
  )

  return { total: worth.total_value_usd, nfts: worth.nft_value_usd, tokens: worth.token_value_usd }
})

/** The NFT's page on OpenSea. */
export const pageOf = ({ address, chainId, tokenId }: Token): string =>
  `https://opensea.io/item/${chainOf(chainId)?.openSea ?? "ethereum"}/${address}/${tokenId}`
