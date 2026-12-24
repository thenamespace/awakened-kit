import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Order from "effect/Order"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import * as Str from "effect/String"
import {
  type Address,
  getAddress,
  type Hex,
  isAddress,
  isAddressEqual,
  isHash,
  isHex,
  keccak256,
  stringToBytes
} from "viem"

import type * as AdapterScan from "../../AdapterScan.ts"
import * as Deployments from "../../Deployments.ts"
import type * as Indexer from "../../Indexer.ts"
import * as IndexerError from "../../IndexerError.ts"
import { redactUrl } from "../errors/redact.ts"
import { make as makeAdapter } from "./adapter.ts"
import { get, type HttpConfig } from "./http.ts"

const id = "adapterscan"
// How long the newest agent it has read is remembered. An old one is safe: every agent after it is looked up on the chain.
const newestFor = "5 seconds"
const publicUrl = "https://adapterscan.com/api"
// A server of its own, which knows no other chain.
const sepoliaUrl = "https://testnet.adapterscan.com/api"

// Adapterscan names chains instead of numbering them.
const chains: Readonly<Record<number, string>> = {
  1: "mainnet",
  8453: "base",
  4663: "robinhood",
  11_155_111: "sepolia"
}
const chainIds = new Map(Arr.map(Object.entries(chains), ([chainId, chain]) => [chain, Number(chainId)]))

// Token IDs are as long as agent IDs can be.
const AgentId = Schema.String.check(Schema.isPattern(/^\d{1,78}$/u))
const Identities = Schema.Struct({ items: Schema.Array(Schema.Struct({ agentIds: Schema.Array(AgentId) })) })
const decode = Schema.decodeUnknownResult(Identities)
const BlockNumber = Schema.String.check(Schema.isPattern(/^\d{1,20}$/u))
const Newest = Schema.Struct({
  items: Schema.Array(Schema.Struct({
    agentIds: Schema.Array(AgentId),
    // When its NFT was first seen: by a claim, that is before the agent was registered.
    created: Schema.optional(Schema.Struct({ blockNumber: BlockNumber }))
  }))
})
const decodeNewest = Schema.decodeUnknownResult(Newest)
const Hash = Schema.String.pipe(Schema.refine((text): text is Hex => isHash(text)))
const decodeClaims = Schema.decodeUnknownResult(
  Schema.Struct({
    items: Schema.Array(Schema.Struct({
      ubid: Hash,
      standard: Schema.Number,
      claimed: Schema.Boolean,
      agentURI: Schema.NullOr(Schema.String)
    }))
  })
)

const Account = Schema.String.pipe(Schema.refine((text): text is Address => isAddress(text, { strict: false })))
const Bytes = Schema.String.pipe(Schema.refine((text): text is Hex => isHex(text)))
const decodeAttestations = Schema.decodeUnknownResult(
  Schema.Struct({
    items: Schema.Array(Schema.Struct({
      attestationId: Hash,
      attester: Account,
      attestationType: Schema.Number,
      data: Bytes,
      order: Schema.Struct({
        blockNumber: BlockNumber,
        logIndex: Schema.Number,
        timestamp: Schema.Number
      }),
      transactionHash: Hash,
      revoked: Schema.Boolean
    })),
    total: Schema.Number
  })
)

const Text = Schema.optional(Schema.NullOr(Schema.String))
const decodePage = Schema.decodeUnknownResult(
  Schema.Struct({
    items: Schema.Array(
      Schema.Struct({
        chain: Schema.String,
        boundAddress: Schema.String,
        tokenId: AgentId,
        agentIds: Schema.Array(AgentId),
        card: Schema.optional(
          Schema.NullOr(Schema.Struct({ agentName: Text, name: Text, description: Text, image: Text }))
        )
      })
    ),
    total: Schema.Number
  })
)

const agentIdsOf = (page: typeof Identities.Type): ReadonlyArray<bigint> =>
  Arr.flatMap(page.items, (item) => Arr.map(item.agentIds, BigInt))

// Its own copies of pictures are paths on its server.
const imageOf = (image: string | null | undefined, baseUrl: string): string | null =>
  Predicate.isNullish(image)
    ? null
    : Result.getOrNull(Result.try(() => new URL(image, baseUrl).href))

const unsupported = (detail: string) =>
  new IndexerError.IndexerError({ reason: new IndexerError.IndexerUnsupported({ indexer: id, detail }) })

// It takes an offset it cannot read for 0, and pages would start again without end.
const offsetOf = (cursor: string | undefined) =>
  cursor === undefined || /^\d{1,9}$/u.test(cursor) ? Effect.succeed(Number(cursor ?? 0)) : Effect.fail(
    new IndexerError.IndexerError({
      reason: new IndexerError.IndexerRequestRejected({ indexer: id, detail: "`cursor` is not one of its own" })
    })
  )

const nextCursor = (offset: number, count: number, total: number): string | null =>
  count > 0 && offset + count < total ? `${offset + count}` : null

// The key ends up in caches and logs, and the URL of a private server can have a password in it.
const serverKey = (url: string): string => {
  const shown = redactUrl(url)

  return shown === url ? url : `${shown}#${keccak256(stringToBytes(url)).slice(2, 10)}`
}

/** @internal */
export const make = (options: AdapterScan.Options): Indexer.Indexer => {
  const request = {
    id,
    headers: options.headers ?? {},
    // Called late, so a `fetch` patched after this still counts.
    fetch: options.fetch ?? ((input, init) => globalThis.fetch(input, init)),
    timeout: options.timeout ?? 15_000,
    retryCount: options.retryCount ?? 2
  }
  const urlOf = ({ chainId }: Indexer.Indexer.Context) =>
    options.url ?? (chainId === Deployments.sepolia.chainId ? sepoliaUrl : publicUrl)

  // The chain's name there, once it is sure that the server reads the client's adapter.
  const chainOf = Effect.fnUntraced(function*({ chainId, deployment }: Indexer.Indexer.Context) {
    const chain = chains[chainId]
    if (chain === undefined) return yield* unsupported(`it does not index chain ${chainId}`)

    // The public server reads one adapter per chain: for another one, its agent IDs mean nothing.
    const indexed = Deployments.get({ chainId })?.contracts.adapter
    if (options.url === undefined && indexed !== undefined && !isAddressEqual(indexed, deployment.contracts.adapter)) {
      return yield* unsupported(`it indexes the adapter at ${indexed}, not ${deployment.contracts.adapter}`)
    }

    return chain
  })

  // The server that reads these chains, and their names there.
  const serverOf = Effect.fnUntraced(function*(contexts: ReadonlyArray<Indexer.Indexer.Context>) {
    const chain = Arr.join(yield* Effect.forEach(contexts, chainOf), ",")
    const [url = publicUrl, ...others] = Arr.dedupe(Arr.map(contexts, urlOf))
    if (others.length > 0) return yield* unsupported("its server for Sepolia has no other chain, so search them apart")
    const config: HttpConfig = { ...request, baseUrl: Str.replace(/\/+$/u, "")(url) }

    return { chain, config }
  })

  const newestAgents = new Map<string, Effect.Effect<typeof Newest.Type, IndexerError.IndexerError>>()
  // The newest agent the server has read on a chain, asked once by all lookups of a list of NFTs.
  const newestOf = Effect.fnUntraced(function*(config: HttpConfig, chain: string) {
    const existing = newestAgents.get(chain)
    if (existing !== undefined) return yield* existing

    const newest = yield* Effect.cachedWithTTL(
      get(config, { route: "/identities", query: { chain, registration: "registered", limit: "1" } }, decodeNewest),
      (exit) => Exit.isSuccess(exit) ? newestFor : 0
    )
    newestAgents.set(chain, newest)

    return yield* newest
  })

  return makeAdapter({
    id,
    key: `${id}:${options.url === undefined ? "default" : serverKey(options.url)}`,
    getAgents: Effect.fnUntraced(function*({ nft }, context) {
      const { chain, config } = yield* serverOf([context])
      // The newest agent first: an agent indexed between the two requests is then in the second one's answer.
      const newest = yield* newestOf(config, chain)
      const rows = yield* get(
        config,
        { route: "/identities", query: { chain, bound: nft.address, tokenId: `${nft.tokenId}` } },
        decode
      )

      const newestBlock = newest.items[0]?.created?.blockNumber

      return {
        agentIds: agentIdsOf(rows),
        ...(newestBlock === undefined ? {} : { newestAgentBlock: BigInt(newestBlock) }),
        newestAgentId: Arr.match(agentIdsOf(newest), { onEmpty: () => null, onNonEmpty: Arr.max(Order.BigInt) })
      }
    }),
    getClaim: Effect.fnUntraced(function*({ nft }, context) {
      const { chain, config } = yield* serverOf([context])
      const { items } = yield* get(
        config,
        {
          route: "/identities",
          query: { chain, bound: nft.address, tokenId: `${nft.tokenId}` }
        },
        decodeClaims
      )
      // The later standards are an account and a whole contract, which it lists as token 0.
      const row = items.find((item) => item.claimed && item.standard <= 4)

      return row === undefined ? null : { ubid: row.ubid, fileUrl: row.agentURI ?? "" }
    }),
    getReviews: Effect.fnUntraced(function*({ cursor, limit, ubid }, context) {
      const { chain, config } = yield* serverOf([context])
      const offset = yield* offsetOf(cursor)
      const { items, total } = yield* get(
        config,
        { route: "/attestations", query: { chain, ubid, limit: `${limit}`, offset: `${offset}` } },
        decodeAttestations
      )

      return {
        items: Arr.map(
          items,
          ({ attestationId, attestationType, attester, data, order, revoked, transactionHash }) => ({
            id: attestationId,
            author: getAddress(attester),
            type: attestationType,
            data,
            blockNumber: BigInt(order.blockNumber),
            logIndex: order.logIndex,
            transactionHash,
            date: new Date(order.timestamp * 1000),
            isRevoked: revoked
          })
        ),
        cursor: nextCursor(offset, items.length, total)
      }
    }),
    search: Effect.fnUntraced(function*({ collection, cursor, holder, limit, text, ...query }) {
      const { chain, config } = yield* serverOf(query.chains)
      const offset = yield* offsetOf(cursor)
      const { items, total } = yield* get(
        config,
        {
          route: "/identities",
          query: {
            chain,
            registration: "registered",
            limit: `${limit}`,
            offset: `${offset}`,
            ...(holder === undefined ? {} : { holder }),
            ...(collection === undefined ? {} : { bound: collection }),
            ...(text === undefined ? {} : { q: text })
          }
        },
        decodePage
      )
      return {
        items: Arr.flatMap(items, ({ agentIds, boundAddress, card, chain, tokenId }) => {
          const chainId = chainIds.get(chain)
          if (chainId === undefined || !Arr.isReadonlyArrayNonEmpty(agentIds) || !isAddress(boundAddress)) return []

          return [{
            nft: { chainId, address: getAddress(boundAddress), tokenId: BigInt(tokenId) },
            agentId: Arr.max(Arr.map(agentIds, BigInt), Order.BigInt),
            profile: Predicate.isNullish(card) ? null : {
              name: card.agentName ?? card.name ?? null,
              description: card.description ?? null,
              image: imageOf(card.image, config.baseUrl)
            }
          }]
        }),
        cursor: nextCursor(offset, items.length, total)
      }
    })
  })
}
