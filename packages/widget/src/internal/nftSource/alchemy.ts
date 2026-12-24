import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import type { Address } from "viem"

import type * as NftSource from "../../NftSource.ts"
import * as NftSourceError from "../../NftSourceError.ts"
import type * as OwnedNft from "../../OwnedNft.ts"
import { pageOf } from "./groups.ts"
import { send } from "./request.ts"
import { make } from "./source.ts"
import { Text, traitsOf } from "./strangers.ts"

const id = "alchemy"

const networks: ReadonlyMap<number, string> = new Map([
  [1, "eth-mainnet"],
  [8453, "base-mainnet"],
  [4663, "robinhood-mainnet"],
  [11_155_111, "eth-sepolia"]
])

// The most contracts Alchemy takes in one request.
const maxContracts = 45

const Nft = Schema.Struct({
  contract: Schema.Struct({
    address: Schema.String,
    name: Text,
    symbol: Text,
    openSeaMetadata: Schema.optional(Schema.NullOr(Schema.Struct({ imageUrl: Text }))),
    // The docs say text, and the API answers a boolean. Some plans get `null`.
    isSpam: Schema.optional(Schema.Unknown)
  }),
  tokenId: Schema.String,
  tokenType: Text,
  balance: Text,
  name: Text,
  description: Text,
  tokenUri: Text,
  image: Schema.Struct({ cachedUrl: Text, thumbnailUrl: Text, pngUrl: Text, originalUrl: Text, contentType: Text }),
  raw: Schema.Struct({ metadata: Schema.optional(Schema.Unknown) }),
  collection: Schema.optional(Schema.NullOr(Schema.Struct({ name: Text })))
})

const decode = Schema.decodeUnknownResult(
  Schema.Struct({ ownedNfts: Schema.Array(Nft), pageKey: Schema.optional(Schema.NullOr(Schema.String)) })
)

const standards: Readonly<Record<string, OwnedNft.OwnedNft["standard"]>> = { ERC721: "erc721", ERC1155: "erc1155" }

const toOwnedNft = (chainId: number, nft: typeof Nft["Type"]): OwnedNft.Encoded => {
  const { balance, collection, contract, image, raw } = nft

  return {
    chainId,
    address: contract.address,
    tokenId: nft.tokenId,
    standard: standards[nft.tokenType ?? ""] ?? null,
    amount: balance ?? undefined,
    name: nft.name,
    description: nft.description,
    image: {
      // Other websites may read more of these than of `cachedUrl`, and the pack is drawn from it.
      url: image.pngUrl ?? image.cachedUrl,
      thumbnailUrl: image.thumbnailUrl,
      originalUrl: image.originalUrl,
      contentType: image.contentType
    },
    traits: traitsOf((raw.metadata as { readonly attributes?: unknown } | null | undefined)?.attributes),
    collection: {
      name: collection?.name ?? contract.name,
      symbol: contract.symbol,
      imageUrl: contract.openSeaMetadata?.imageUrl
    },
    tokenUri: nft.tokenUri,
    isSpam: contract.isSpam === undefined || contract.isSpam === null ? null : `${contract.isSpam}` === "true"
  }
}

/** @internal */
export const alchemy = ({ apiKey, url }: NftSource.NftSource.Provider): NftSource.NftSource =>
  make({
    id,
    chains: [...networks.keys()],
    list: Effect.fnUntraced(function*({ chainId, collections, cursor, owner }) {
      const network = networks.get(chainId)
      if (network === undefined) {
        return yield* new NftSourceError.NftSourceError({ code: "CHAIN_NOT_SUPPORTED", source: id, chainId })
      }
      const base = url === undefined
        ? `https://${network}.g.alchemy.com/nft/v3/${encodeURIComponent(apiKey)}`
        : `${url.replace(/\/+$/u, "")}/${network}`
      const load = Effect.fnUntraced(function*(contracts: ReadonlyArray<Address>, pageKey: string | undefined) {
        const query = new URLSearchParams({ owner, withMetadata: "true", pageSize: "100" })
        for (const address of contracts) query.append("contractAddresses[]", address)
        if (pageKey !== undefined) query.set("pageKey", pageKey)
        const answer = yield* send({ source: id, chainId, url: `${base}/getNFTsForOwner?${query}`, apiKey }, decode)

        return { items: Arr.map(answer.ownedNfts, (nft) => toOwnedNft(chainId, nft)), cursor: answer.pageKey }
      })
      const groups = collections === undefined ? [] : Arr.chunksOf(collections, maxContracts)

      return yield* pageOf(Arr.isReadonlyArrayNonEmpty(groups) ? groups : [[]], cursor, load)
    })
  })
