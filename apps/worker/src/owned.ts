import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import type { Address } from "viem"

import { ChainsCursor, type Collections } from "./api/params.ts"
import { UpstreamFailed } from "./api/problems.ts"
import { type Chain, chainIds, chainOf } from "./chains.ts"
import { readLooks } from "./look/Looks.ts"
import { displays } from "./look/toDisplay.ts"
import * as Alchemy from "./providers/Alchemy.ts"
import * as OpenSea from "./providers/OpenSea.ts"
import { Settings } from "./Settings.ts"
import { encodeToken } from "./token.ts"

type Position = typeof ChainsCursor["Type"][number]

/** Which of a wallet's NFTs to list. */
export interface Selection {
  readonly chainId?: Chain["chainId"] | undefined
  readonly collections?: typeof Collections["Type"] | undefined
  readonly cursor?: typeof ChainsCursor["Type"] | undefined
}

type Owned = Effect.Success<ReturnType<typeof Alchemy.readOwned>>["items"][number]

const encodeCursor = Schema.encodeSync(ChainsCursor)

/** The chains a selection still has something on, and where each goes on. */
export const positionsOf = ({ chainId, collections, cursor }: Selection): ReadonlyArray<Position> =>
  Arr.filter(
    cursor ?? Arr.map(chainIds, (id): Position => [id, null]),
    ([id]) => (chainId ?? id) === id && (collections?.some(([collectionChain]) => collectionChain === id) ?? true)
  )

/** One page of the NFTs a wallet holds, on each chain at the same time. It fails when no chain answers. */
export const readOwned = Effect.fn("readOwned")(function*(owner: Address, selection: Selection) {
  const { alchemyKey } = yield* Settings
  const { collections } = selection
  const pages = yield* Effect.forEach(positionsOf(selection), ([chainId, cursor]) => {
    const contracts = collections?.filter(([id]) => id === chainId).map(([, address]) => address)

    return Effect.map(
      Effect.result(Alchemy.readOwned(alchemyKey, chainOf(chainId), owner, contracts, cursor ?? undefined)),
      (page) => ({ chainId, cursor, page })
    )
  }, { concurrency: "unbounded" })
  const failed = Arr.filter(pages, ({ page }) => Result.isFailure(page))
  if (failed.length > 0 && failed.length === pages.length) return yield* new UpstreamFailed({ service: "alchemy" })

  const next = Arr.flatMap(pages, ({ chainId, cursor, page }): ReadonlyArray<Position> => {
    if (Result.isFailure(page)) return [[chainId, cursor]]

    return page.success.cursor === null ? [] : [[chainId, page.success.cursor]]
  })

  return {
    items: Arr.flatMap(pages, ({ page }) => Result.isSuccess(page) ? page.success.items : []),
    cursor: next.length === 0 ? null : encodeCursor(next),
    failedChains: Arr.map(failed, ({ chainId }) => chainId)
  }
})

/** The NFTs as an answer lists them, with how they look now. */
export const encodeOwned = Effect.fnUntraced(function*(items: ReadonlyArray<Owned>) {
  const displayOf = yield* displays
  const looks = yield* readLooks(items, { given: Arr.map(items, ({ shown }) => shown) })

  return Arr.map(items, (nft) => ({
    nft: encodeToken(nft),
    standard: nft.standard,
    display: displayOf(looks, nft),
    openSeaUrl: OpenSea.pageOf(nft),
    amount: nft.amount,
    collection: nft.collection
  }))
})
