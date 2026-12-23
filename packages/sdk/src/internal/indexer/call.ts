import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import type * as Indexer from "../../Indexer.ts"
import * as IndexerError from "../../IndexerError.ts"
import { deploymentOf } from "../awakened/awakened.ts"
import { type Implementation, implementationsOf } from "./indexer.ts"

/**
 * Asks the client's indexer one query about `chainId`. Its `IndexerError`s carry the read's context.
 *
 * @internal
 */
export const callIndexer = Effect.fnUntraced(function*<M extends Indexer.Indexer.Method>(
  awakened: Awakened.Awakened,
  method: M,
  query: Indexer.Indexer.Queries[M],
  chainId: number,
  context: AwakenedError.Context
): Effect.fn.Return<Indexer.Indexer.Answers[M], Indexer.getAgents.ErrorType> {
  const { indexer } = awakened.config
  const where = { ...context, chainId }
  if (indexer === undefined) {
    return yield* new ConfigError.ConfigError({ reason: new ConfigError.IndexerNotConfigured({}), ...where })
  }

  const run = implementationsOf(indexer)?.[method] as Implementation<M> | undefined
  if (run === undefined) {
    return yield* new IndexerError.IndexerError({
      reason: new IndexerError.IndexerUnsupported({ indexer: indexer.id, detail: `it does not serve ${method}` }),
      ...where
    })
  }

  const deployment = yield* Effect.fromResult(deploymentOf(awakened, chainId))

  return yield* run(query, { chainId, deployment }).pipe(
    Effect.mapError((error) =>
      error._tag === "IndexerError" && error.operation === undefined
        ? new IndexerError.IndexerError({ reason: error.reason, ...where })
        : error
    )
  )
}, (query, _, method) => Effect.withSpan(query, `Indexer.${method}`))
