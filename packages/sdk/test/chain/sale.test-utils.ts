import type * as EffectSale from "@awakened-fun/sdk/effect/Sale"
import type * as Sale from "@awakened-fun/sdk/Sale"
import { Effect } from "effect"

import { nft as ape, openSeaConduit } from "../devnet/agentContracts.ts"
import { spender } from "./clients.test-utils.ts"

/**
 * The ape the tests sell.
 *
 * @internal
 */
export const nft = { chainId: 1, ...ape } as const

/**
 * An order book of an app's own: it keeps what is published, and gives the cheapest order of an NFT. It takes 2.5% for
 * `spender` and moves NFTs through OpenSea's conduit.
 *
 * @internal
 */
export const makeOrders = () => {
  const published: Array<Sale.SignedListing> = []
  const orders: EffectSale.Orders = {
    getTerms: () =>
      Effect.succeed({ fees: [{ recipient: spender, basisPoints: 250 }], conduitKey: openSeaConduit.key }),
    publish: (listing) => Effect.sync(() => void published.push(listing)),
    find: ({ tokenId }) =>
      Effect.sync(() => {
        const [best] = published
          .filter(({ listing }) => listing.nft.tokenId === tokenId)
          .sort((a, b) => Number(a.listing.price - b.listing.price))

        return best?.listing.order ?? null
      }),
    getSignature: ({ listing }) =>
      Effect.sync(() => ({
        signature: published.find((kept) => kept.listing.hash === listing.hash)?.signature ?? "0x"
      }))
  }

  return { orders, published }
}
