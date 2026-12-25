import * as Agent from "@awakened-fun/sdk/effect/Agent"
import { Awakened } from "@awakened-fun/sdk/effect/Awakened"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as Stream from "effect/Stream"

import { Api } from "../api/Api.ts"
import { ChainsCursor } from "../api/params.ts"
import { NotAvailable, UpstreamFailed } from "../api/problems.ts"
import { type Chain, chainIds, chainOf } from "../chains.ts"
import { makeClient } from "../client.ts"
import { readDisplays } from "../display/Displays.ts"
import * as Alchemy from "../providers/Alchemy.ts"
import * as OpenSea from "../providers/OpenSea.ts"
import { Settings } from "../Settings.ts"
import { encodeToken, idOf } from "../token.ts"
import { problemOf, readErrors } from "./failures.ts"

const pageSize = 30

// Enough for every wallet but a vault's, whose oldest agents would be listed as asleep.
const maxAwake = 1000

const encodeCursor = Schema.encodeSync(ChainsCursor)

const chainsOf = (chainId: Chain["chainId"] | undefined): ReadonlyArray<Chain["chainId"]> =>
  chainId === undefined ? chainIds : [chainId]

export const layer = HttpApiBuilder.group(Api, "wallets", (handlers) =>
  handlers.handleAll({
    portfolio: Effect.fn(function*({ params, query }) {
      const { cursor, items } = yield* Agent.find({
        holder: params.address,
        chains: chainsOf(query.chainId),
        limit: query.limit ?? pageSize,
        cursor: query.cursor
      }).pipe(Effect.catchTag(readErrors, problemOf))
      const displays = yield* readDisplays(Arr.map(items, ({ nft, standard }) => ({ ...nft, standard })))

      return {
        items: Arr.map(items, ({ agentId, holder, nft, profile, standard, ubid }) => ({
          nft: encodeToken(nft),
          standard,
          display: displays.get(idOf(nft)) ?? null,
          openSeaUrl: OpenSea.pageOf(nft),
          holder,
          agentId: `${agentId}`,
          ubid,
          profile
        })),
        cursor
      }
    }, Effect.provideServiceEffect(Awakened, makeClient)),

    value: Effect.fn(function*({ params }) {
      const { openSeaKey } = yield* Settings
      if (openSeaKey === null) return yield* new NotAvailable({})

      return yield* OpenSea.readWorth(openSeaKey, params.address)
    }),

    sleeping: Effect.fn(function*({ params, query }) {
      const { alchemyKey } = yield* Settings
      const positions: typeof ChainsCursor["Type"] = query.cursor ??
        Arr.map(chainsOf(query.chainId), (chainId) => [chainId, null])
      const [pages, awake] = yield* Effect.all([
        Effect.forEach(positions, ([chainId, cursor]) =>
          Effect.result(Alchemy.readOwned(alchemyKey, chainOf(chainId), params.address, cursor ?? undefined)).pipe(
            Effect.map((page) => ({ chainId, cursor, page }))
          ), { concurrency: "unbounded" }),
        Agent.findAll({
          holder: params.address,
          chains: Arr.map(positions, ([chainId]) =>
            chainId),
          limit: 100
        }).pipe(
          Stream.take(maxAwake),
          Stream.runCollect,
          Effect.catchTag(readErrors, problemOf)
        )
      ], { concurrency: "unbounded" })
      const failed = Arr.filter(pages, ({ page }) =>
        Result.isFailure(page))
      if (failed.length > 0 && failed.length === pages.length) {
        return yield* new UpstreamFailed({ service: "alchemy" })
      }

      const ids = new Set(Arr.map(awake, ({ nft }) =>
        idOf(nft)))
      const asleep = Arr.filter(
        Arr.flatMap(pages, ({ page }) => Result.isSuccess(page) ? page.success.items : []),
        (nft) => !ids.has(idOf(nft))
      )
      const displays = yield* readDisplays(asleep, Arr.map(asleep, ({ shown }) => shown))
      const next = Arr.flatMap(pages, ({ chainId, cursor, page }): typeof positions => {
        if (Result.isFailure(page)) return [[chainId, cursor]]

        return page.success.cursor === null ? [] : [[chainId, page.success.cursor]]
      })

      return {
        items: Arr.map(asleep, (nft) => ({
          nft: encodeToken(nft),
          standard: nft.standard,
          display: displays.get(idOf(nft)) ?? null,
          openSeaUrl: OpenSea.pageOf(nft),
          collection: nft.collection
        })),
        cursor: next.length === 0 ? null : encodeCursor(next),
        failedChains: Arr.map(failed, ({ chainId }) => chainId)
      }
    }, Effect.provideServiceEffect(Awakened, makeClient))
  }))
