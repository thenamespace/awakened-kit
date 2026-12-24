import * as Effect from "effect/Effect"
import { encodeFunctionData, isAddressEqual } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as EffectSale from "../../effect/Sale.ts"
import type * as Sale from "../../Sale.ts"
import * as SaleError from "../../SaleError.ts"
import type * as Write from "../../Write.ts"
import { nftContext } from "../nft/reader.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"
import { checkListing, toListing } from "./order.ts"
import { notActive, readStatus, seaportAbi, seaportOf } from "./seaport.ts"

/** @internal */
export const getListing = Effect.fn("Sale.getListing")(function*<E>(
  awakened: Awakened.Awakened,
  options: { readonly nft: Sale.getListing.Parameters["nft"]; readonly orders: EffectSale.Orders<E> }
): Effect.fn.Return<Sale.Listing | null, E | Sale.getListing.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Sale.getListing" })
  const { nft, reader } = context
  const order = yield* options.orders.find(nft)
  if (order === null) return null

  const listing = yield* Effect.fromResult(toListing(nft, order, reader.context))

  return (yield* readStatus(context, listing)) === undefined ? listing : null
})

// What the seller can still take back. An order that is over needs no cancelling.
const isOver: ReadonlyArray<Sale.InactiveStatus | undefined> = ["cancelled", "sold", "expired"]

/** @internal */
export const cancel = (options: Sale.cancel.Options): Write.Write<void, Sale.cancel.ErrorType> => {
  const operation = "Sale.cancel"

  return makeWrite<void, Sale.cancel.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const context = yield* nftContext(awakened, options.listing.nft, { operation, account })
      const { nft, reader } = context
      const listing = yield* Effect.fromResult(checkListing({ ...options.listing, nft }, reader.context))
      const { order, seller } = listing
      const from = yield* sender(nft.chainId)
      if (from !== undefined && !isAddressEqual(from, seller)) {
        return yield* new SaleError.SaleError({
          reason: new SaleError.NotSeller({ seller, sender: from }),
          ...reader.context,
          account: from
        })
      }
      const status = yield* readStatus(context, listing)
      if (status !== undefined && isOver.includes(status)) return yield* notActive(context, listing, status)

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "cancelListing",
          description: `Cancel the listing of ${nft.address} #${nft.tokenId}`,
          calls: [{
            to: yield* seaportOf(context),
            data: encodeFunctionData({ abi: seaportAbi, functionName: "cancel", args: [[order]] }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
}
