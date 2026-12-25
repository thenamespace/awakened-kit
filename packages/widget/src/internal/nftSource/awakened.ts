import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"

import type * as NftSource from "../../NftSource.ts"
import type * as OwnedNft from "../../OwnedNft.ts"
import { pageOf } from "./groups.ts"
import { send } from "./request.ts"
import { make } from "./source.ts"

const id = "awakened"

// The most contracts the API takes in one request.
const maxContracts = 45

const Text = Schema.NullOr(Schema.String)

const Nft = Schema.Struct({
  nft: Schema.Struct({ chainId: Schema.Int, address: Schema.String, tokenId: Schema.String }),
  standard: Schema.NullOr(Schema.Literals(["erc721", "erc1155", "erc6909"])),
  amount: Schema.String,
  collection: Text,
  display: Schema.NullOr(Schema.Struct({
    name: Text,
    description: Text,
    image: Text,
    thumbnail: Text,
    originalImage: Text,
    tokenUri: Text,
    traits: Schema.Array(
      Schema.Struct({ name: Text, value: Schema.Union([Schema.String, Schema.Finite, Schema.Boolean]) })
    )
  }))
})

const decode = Schema.decodeUnknownResult(Schema.Struct({ items: Schema.Array(Nft), cursor: Text }))

const toOwnedNft = ({ amount, collection, display, nft, standard }: typeof Nft["Type"]): OwnedNft.Encoded => ({
  ...nft,
  standard,
  amount,
  name: display?.name,
  description: display?.description,
  image: { url: display?.image, thumbnailUrl: display?.thumbnail, originalUrl: display?.originalImage },
  traits: display?.traits,
  collection: { name: collection },
  tokenUri: display?.tokenUri
})

/** @internal */
export const awakened = ({ url }: { readonly url: string }): NftSource.NftSource =>
  make({
    id,
    chains: [1, 8453, 4663],
    list: ({ chainId, collections, cursor, owner }) => {
      const base = `${url.replace(/\/+$/u, "")}/v1/nfts/${owner}`
      const load = Effect.fnUntraced(function*(contracts: ReadonlyArray<string>, inner: string | undefined) {
        const query = new URLSearchParams({ chainId: `${chainId}` })
        if (contracts.length > 0) {
          query.set("collections", Arr.join(Arr.map(contracts, (address) => `${chainId}:${address}`), ","))
        }
        if (inner !== undefined) query.set("cursor", inner)
        const answer = yield* send({ source: id, chainId, url: `${base}?${query}`, apiKey: undefined }, decode)

        return { items: Arr.map(answer.items, toOwnedNft), cursor: answer.cursor }
      })
      const groups = collections === undefined ? [] : Arr.chunksOf(collections, maxContracts)

      return pageOf(Arr.isReadonlyArrayNonEmpty(groups) ? groups : [[]], cursor, load)
    }
  })
