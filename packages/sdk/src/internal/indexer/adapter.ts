import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import { type Hash, isAddress, isHash as isViemHash, isHex } from "viem"

import type * as Indexer from "../../Indexer.ts"
import * as IndexerError from "../../IndexerError.ts"
import type * as Nft from "../../Nft.ts"
import { isAwakenedError } from "../errors/awakenedError.ts"
import { make as makeNft } from "../nft/nft.ts"
import * as internal from "./indexer.ts"

// Adapter methods are looked up by name, so their query and answer types are erased here and restored by `make`.
type Erased = (query: unknown, context: Indexer.Indexer.Context) => Effect.Effect<unknown, Indexer.Indexer.AdapterError>

const isIndexedAgents = (u: unknown): u is Indexer.IndexedAgents =>
  Predicate.hasProperty(u, "agentIds") && Arr.isArray(u.agentIds) && Arr.every(u.agentIds, Predicate.isBigInt)
  && Predicate.hasProperty(u, "newestAgentId") && (u.newestAgentId === null || Predicate.isBigInt(u.newestAgentId))
  && (!Predicate.hasProperty(u, "newestAgentBlock") || u.newestAgentBlock === undefined
    || Predicate.isBigInt(u.newestAgentBlock))

const isIndexedClaim = (u: unknown): u is Indexer.IndexedClaim =>
  Predicate.hasProperty(u, "ubid") && isHex(u.ubid) && Predicate.hasProperty(u, "fileUrl")
  && Predicate.isString(u.fileUrl)

const isHash = (u: unknown): u is Hash => Predicate.isString(u) && isViemHash(u)

const isText = (u: unknown): u is string | null => u === null || Predicate.isString(u)

const isProfile = (u: unknown): u is Indexer.Profile =>
  Predicate.hasProperty(u, "name") && isText(u.name) && Predicate.hasProperty(u, "description")
  && isText(u.description) && Predicate.hasProperty(u, "image") && isText(u.image)

const isNft = (u: unknown): u is Nft.Nft =>
  Predicate.hasProperty(u, "chainId") && Predicate.isNumber(u.chainId) && Predicate.hasProperty(u, "address")
  && Predicate.isString(u.address) && Predicate.hasProperty(u, "tokenId") && Predicate.isBigInt(u.tokenId)
  && Result.isSuccess(makeNft({ chainId: u.chainId, address: u.address, tokenId: u.tokenId }))

const isIndexedAgent = (u: unknown): u is Indexer.IndexedAgent =>
  Predicate.hasProperty(u, "nft") && isNft(u.nft) && Predicate.hasProperty(u, "agentId")
  && Predicate.isBigInt(u.agentId) && Predicate.hasProperty(u, "profile")
  && (u.profile === null || isProfile(u.profile))

const isIndexedPage = (u: unknown): u is Indexer.IndexedPage =>
  Predicate.hasProperty(u, "items") && Arr.isArray(u.items) && Arr.every(u.items, isIndexedAgent)
  && Predicate.hasProperty(u, "cursor") && isText(u.cursor)

const isIndexedReview = (u: unknown): u is Indexer.IndexedReview =>
  Predicate.hasProperty(u, "id") && isHash(u.id) && Predicate.hasProperty(u, "author")
  && Predicate.isString(u.author) && isAddress(u.author, { strict: false }) && Predicate.hasProperty(u, "type")
  && Predicate.isNumber(u.type) && Predicate.hasProperty(u, "data") && isHex(u.data)
  && Predicate.hasProperty(u, "blockNumber") && Predicate.isBigInt(u.blockNumber)
  && Predicate.hasProperty(u, "logIndex") && Predicate.isNumber(u.logIndex)
  && Predicate.hasProperty(u, "transactionHash") && isHash(u.transactionHash) && Predicate.hasProperty(u, "date")
  && Predicate.isDate(u.date) && Predicate.hasProperty(u, "isRevoked") && Predicate.isBoolean(u.isRevoked)

const isIndexedReviews = (u: unknown): u is Indexer.IndexedReviews =>
  Predicate.hasProperty(u, "items") && Arr.isArray(u.items) && Arr.every(u.items, isIndexedReview)
  && Predicate.hasProperty(u, "cursor") && isText(u.cursor)

const checks: Readonly<Record<Indexer.Indexer.Method, (answer: unknown) => boolean>> = {
  getAgents: isIndexedAgents,
  getClaim: (answer) => answer === null || isIndexedClaim(answer),
  getReviews: isIndexedReviews,
  search: isIndexedPage
}

const build = (
  adapter: { readonly id: string; readonly key?: string | undefined },
  wrap: (method: Indexer.Indexer.Method, run: Function) => Erased
): Indexer.Indexer => {
  const methods: Record<string, Erased> = {}
  for (const method of internal.methods) {
    const run: unknown = (adapter as Record<string, unknown>)[method]
    if (!Predicate.isFunction(run)) continue

    const wrapped = wrap(method, run)
    methods[method] = (query, context) =>
      Effect.flatMap(wrapped(query, context), (answer) =>
        // An app's adapter may be plain JavaScript, and a missing field must not read as "no agent".
        checks[method](answer)
          ? Effect.succeed(answer)
          : Effect.fail(
            new IndexerError.IndexerError({
              reason: new IndexerError.IndexerResponseInvalid({ indexer: adapter.id, route: method })
            })
          ))
  }

  return internal.make({ id: adapter.id, key: adapter.key ?? adapter.id, methods })
}

/** @internal */
export const make = (adapter: Indexer.Indexer.Adapter): Indexer.Indexer =>
  build(adapter, (_, run) => (query, context) => run.call(adapter, query, context))

/** @internal */
export const fromPromise = (adapter: Indexer.Indexer.PromiseAdapter): Indexer.Indexer =>
  build(adapter, (method, run) => (query, context) =>
    Effect.tryPromise({
      try: (signal) => run.call(adapter, query, { ...context, signal }),
      // An error an adapter may have says how the failure counts; anything else is the adapter failing.
      catch: (cause): Indexer.Indexer.AdapterError =>
        isAwakenedError(cause) && (cause._tag === "IndexerError" || cause._tag === "ConfigError") ?
          cause :
          new IndexerError.IndexerError({
            reason: new IndexerError.IndexerUnavailable({
              indexer: adapter.id,
              route: method,
              detail: "the adapter rejected",
              cause
            })
          })
    }))
