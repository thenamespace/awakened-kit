import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as Schema from "effect/Schema"
import * as Str from "effect/String"
import { isAddressEqual } from "viem"

import type * as AdapterScan from "../../AdapterScan.ts"
import * as Deployments from "../../Deployments.ts"
import type * as Indexer from "../../Indexer.ts"
import * as IndexerError from "../../IndexerError.ts"
import { make as makeAdapter } from "./adapter.ts"
import { get, type HttpConfig } from "./http.ts"

const id = "adapterscan"
const publicUrl = "https://adapterscan.com/api"

// Adapterscan names chains instead of numbering them.
const chains: Readonly<Record<number, string>> = { 1: "mainnet", 8453: "base", 4663: "robinhood" }

const AgentId = Schema.String.check(Schema.isPattern(/^\d{1,78}$/u))
const Identities = Schema.Struct({ items: Schema.Array(Schema.Struct({ agentIds: Schema.Array(AgentId) })) })
const decode = Schema.decodeUnknownResult(Identities)

const agentIdsOf = (page: typeof Identities.Type): ReadonlyArray<bigint> =>
  Arr.flatMap(page.items, (item) => Arr.map(item.agentIds, BigInt))

const unsupported = (detail: string) =>
  new IndexerError.IndexerError({ reason: new IndexerError.IndexerUnsupported({ indexer: id, detail }) })

/** @internal */
export const make = (options: AdapterScan.Options): Indexer.Indexer => {
  const config: HttpConfig = {
    id,
    baseUrl: Str.replace(/\/+$/u, "")(options.url ?? publicUrl),
    headers: options.headers ?? {},
    // Called late, so a `fetch` patched after this still counts.
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    timeout: options.timeout ?? 15_000,
    retryCount: options.retryCount ?? 2
  }

  return makeAdapter({
    id,
    key: `${id}:${options.url ?? "default"}`,
    getAgents: Effect.fnUntraced(function*({ nft }, { chainId, deployment }) {
      const chain = chains[chainId]
      if (chain === undefined) return yield* unsupported(`it does not index chain ${chainId}`)

      // The public server reads one adapter per chain: for another one, its agent IDs mean nothing.
      const indexed = Deployments.get({ chainId })?.contracts.adapter
      if (
        options.url === undefined && indexed !== undefined && !isAddressEqual(indexed, deployment.contracts.adapter)
      ) {
        return yield* unsupported(`it indexes the adapter at ${indexed}, not ${deployment.contracts.adapter}`)
      }

      // The newest agent first: an agent indexed between the two requests is then in the second one's answer.
      const newest = yield* get(
        config,
        { route: "/identities", query: { chain, registration: "registered", limit: "1" } },
        decode
      )
      const rows = yield* get(
        config,
        { route: "/identities", query: { chain, bound: nft.address, tokenId: `${nft.tokenId}` } },
        decode
      )

      return {
        agentIds: agentIdsOf(rows),
        newestAgentId: Arr.match(agentIdsOf(newest), { onEmpty: () => null, onNonEmpty: Arr.max(Order.BigInt) })
      }
    })
  })
}
