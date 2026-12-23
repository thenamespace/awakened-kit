import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import { isHex } from "viem"

import type * as Indexer from "../../Indexer.ts"
import * as IndexerError from "../../IndexerError.ts"
import { isAwakenedError } from "../errors/awakenedError.ts"
import * as internal from "./indexer.ts"

// Adapter methods are looked up by name, so their query and answer types are erased here and restored by `make`.
type Erased = (query: unknown, context: Indexer.Indexer.Context) => Effect.Effect<unknown, Indexer.Indexer.AdapterError>

const isIndexedAgents = (u: unknown): u is Indexer.IndexedAgents =>
  Predicate.hasProperty(u, "agentIds") && Arr.isArray(u.agentIds) && Arr.every(u.agentIds, Predicate.isBigInt)
  && Predicate.hasProperty(u, "newestAgentId") && (u.newestAgentId === null || Predicate.isBigInt(u.newestAgentId))

const isIndexedClaim = (u: unknown): u is Indexer.IndexedClaim =>
  Predicate.hasProperty(u, "ubid") && isHex(u.ubid) && Predicate.hasProperty(u, "fileUrl")
  && Predicate.isString(u.fileUrl)

const checks: Readonly<Record<Indexer.Indexer.Method, (answer: unknown) => boolean>> = {
  getAgents: isIndexedAgents,
  getClaim: (answer) => answer === null || isIndexedClaim(answer)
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
