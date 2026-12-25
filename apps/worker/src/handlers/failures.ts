import type * as ChainError from "@awakened-fun/sdk/ChainError"
import type * as ConfigError from "@awakened-fun/sdk/ConfigError"
import type * as IndexerError from "@awakened-fun/sdk/IndexerError"
import type * as InputError from "@awakened-fun/sdk/InputError"
import * as Effect from "effect/Effect"
import * as HttpApiError from "effect/http-api/HttpApiError"

import { UpstreamFailed } from "../api/problems.ts"

type ReadError = ChainError.ChainError | ConfigError.ConfigError | IndexerError.IndexerError | InputError.InputError

/** The SDK's failures of a read, for `Effect.catchTag` with `problemOf`. */
export const readErrors = ["ChainError", "ConfigError", "IndexerError", "InputError"] as const

const badCursor = new HttpApiError.BadRequestProblem({ detail: "`cursor` is not one that this endpoint gave." })

const upstreamFailed = (service: UpstreamFailed["service"], code: string) =>
  // Only the code: the rest can name a URL with a key in it.
  Effect.andThen(Effect.logWarning(`${service} failed`, code), Effect.fail(new UpstreamFailed({ service })))

/** What a failed read of the SDK is to a visitor. */
export const problemOf = (
  error: ReadError
): Effect.Effect<never, HttpApiError.BadRequestProblem | UpstreamFailed> => {
  switch (error._tag) {
    case "InputError":
      return Effect.fail(new HttpApiError.BadRequestProblem({ detail: error.shortMessage }))
    case "IndexerError":
      return error.code === "INDEXER_REQUEST_REJECTED"
        ? Effect.fail(badCursor)
        : upstreamFailed("adapterscan", error.code)
    case "ChainError":
      return upstreamFailed("chain", error.code)
    // The client is ours, so a wrong setting is a bug.
    case "ConfigError":
      return Effect.die(error.code)
  }
}
