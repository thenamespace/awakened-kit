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

const id = "opensea"

const chainNames: ReadonlyMap<number, string> = new Map([[1, "ethereum"], [8453, "base"], [4663, "robinhood"]])

const Nft = Schema.Struct({
  identifier: Schema.String,
  contract: Schema.String,
  collection: Text,
  token_standard: Text,
  name: Text,
  description: Text,
  image_url: Text,
  display_image_url: Text,
  original_image_url: Text,
  metadata_url: Text,
  quantity_string: Text,
  traits: Schema.optional(Schema.Unknown)
})

const decodePage = Schema.decodeUnknownResult(
  Schema.Struct({ nfts: Schema.Array(Nft), next: Schema.optional(Schema.NullOr(Schema.String)) })
)

const Contract = Schema.Struct({ collection: Schema.String, name: Text })
const decodeContract = Schema.decodeUnknownResult(Contract)

const standards: Readonly<Record<string, OwnedNft.OwnedNft["standard"]>> = { erc721: "erc721", erc1155: "erc1155" }

/** @internal */
export const openSea = (
  { apiKey, url = "https://api.opensea.io" }: NftSource.NftSource.Provider
): NftSource.NftSource => {
  // OpenSea filters by its own name for a collection, which does not change while a page is open.
  const known = new Map<string, typeof Contract["Type"]>()

  return make({
    id,
    chains: [...chainNames.keys()],
    list: Effect.fnUntraced(function*({ chainId, collections, cursor, owner }) {
      const chain = chainNames.get(chainId)
      if (chain === undefined) {
        return yield* new NftSourceError.NftSourceError({ code: "CHAIN_NOT_SUPPORTED", source: id, chainId })
      }
      const request = {
        source: id,
        chainId,
        apiKey,
        headers: apiKey === undefined ? undefined : { "x-api-key": apiKey }
      }
      const base = `${url.replace(/\/+$/u, "")}/api/v2/chain/${chain}`
      const contractOf = Effect.fnUntraced(function*(address: Address) {
        const key = `${chainId}:${address}`
        const contract = known.get(key)
          ?? (yield* send({ ...request, url: `${base}/contract/${address}` }, decodeContract))
        known.set(key, contract)

        return contract
      })
      const load = Effect.fnUntraced(function*(address: Address | undefined, next: string | undefined) {
        const contract = address === undefined ? undefined : yield* contractOf(address)
        const query = new URLSearchParams({ limit: "100" })
        if (contract !== undefined) query.set("collection", contract.collection)
        if (next !== undefined) query.set("next", next)
        const answer = yield* send({ ...request, url: `${base}/account/${owner}/nfts?${query}` }, decodePage)

        return {
          items: Arr.map(answer.nfts, (nft): OwnedNft.Encoded => ({
            chainId,
            address: nft.contract,
            tokenId: nft.identifier,
            standard: standards[nft.token_standard ?? ""] ?? null,
            amount: nft.quantity_string ?? undefined,
            name: nft.name,
            description: nft.description,
            image: {
              url: nft.image_url,
              thumbnailUrl: nft.display_image_url,
              originalUrl: nft.original_image_url
            },
            traits: traitsOf(nft.traits),
            // Without a lookup there is only OpenSea's short name, such as `boredapeyachtclub`.
            collection: { name: contract?.name ?? nft.collection },
            tokenUri: nft.metadata_url
          })),
          cursor: answer.next
        }
      })

      return yield* pageOf(
        collections !== undefined && Arr.isReadonlyArrayNonEmpty(collections) ? collections : [undefined],
        cursor,
        load
      )
    })
  })
}
