import * as Agent from "@awakened-fun/sdk/effect/Agent"
import { Awakened } from "@awakened-fun/sdk/effect/Awakened"
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as HttpApiBuilder from "effect/http-api/HttpApiBuilder"
import * as Stream from "effect/Stream"

import { Api } from "../api/Api.ts"
import { NotAvailable } from "../api/problems.ts"
import { chainIds } from "../chains.ts"
import { makeClient } from "../client.ts"
import { readLooks } from "../look/Looks.ts"
import { displays } from "../look/toDisplay.ts"
import { encodeOwned, positionsOf, readOwned } from "../owned.ts"
import * as OpenSea from "../providers/OpenSea.ts"
import { Settings } from "../Settings.ts"
import { encodeToken, idOf } from "../token.ts"
import { problemOf, readErrors } from "./failures.ts"

const pageSize = 30

// Enough for every wallet but a vault's, whose oldest agents would be listed as asleep.
const maxAwake = 1000

export const layer = HttpApiBuilder.group(Api, "wallets", (handlers) =>
  handlers.handleAll({
    portfolio: Effect.fn(function*({ params, query }) {
      const { cursor, items } = yield* Agent.find({
        holder: params.address,
        chains: query.chainId === undefined ? chainIds : [query.chainId],
        limit: query.limit ?? pageSize,
        cursor: query.cursor
      }).pipe(Effect.catchTag(readErrors, problemOf))
      const displayOf = yield* displays
      const looks = yield* readLooks(Arr.map(items, ({ nft, standard }) => ({ ...nft, standard })))

      return {
        items: Arr.map(items, ({ agentId, holder, nft, profile, standard, ubid }) => ({
          nft: encodeToken(nft),
          standard,
          display: displayOf(looks, nft),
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

    nfts: Effect.fn(function*({ params, query }) {
      const { cursor, failedChains, items } = yield* readOwned(params.address, query)

      return { items: yield* encodeOwned(items), cursor, failedChains }
    }, Effect.provideServiceEffect(Awakened, makeClient)),

    sleeping: Effect.fn(function*({ params, query }) {
      const chains = Arr.map(positionsOf(query), ([chainId]) => chainId)
      if (chains.length === 0) return { items: [], cursor: null, failedChains: [] }

      const [{ cursor, failedChains, items }, awake] = yield* Effect.all([
        readOwned(params.address, query),
        Agent.findAll({ holder: params.address, chains, limit: 100 }).pipe(
          Stream.take(maxAwake),
          Stream.runCollect,
          Effect.catchTag(readErrors, problemOf)
        )
      ], { concurrency: "unbounded" })
      const ids = new Set(Arr.map(awake, ({ nft }) => idOf(nft)))

      return { items: yield* encodeOwned(Arr.filter(items, (nft) => !ids.has(idOf(nft)))), cursor, failedChains }
    }, Effect.provideServiceEffect(Awakened, makeClient))
  }))
