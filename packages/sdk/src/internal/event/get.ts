import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as Event from "../../Event.ts"
import * as InputError from "../../InputError.ts"
import { latestBlock } from "../rpc/block.ts"
import { makeScanner } from "./scan.ts"
import { openSource, readEvents, scopeOf } from "./sources.ts"

/**
 * The most `eth_getLogs` requests one read sends unless the caller says otherwise.
 *
 * @internal
 */
export const defaultMaxRequests = 500

/** @internal */
export const get = Effect.fn("Event.get")(function*(
  awakened: Awakened.Awakened,
  options: Event.get.Parameters
): Effect.fn.Return<ReadonlyArray<Event.Event>, Event.get.ErrorType> {
  const context = { operation: "Event.get" }
  const invalid = (argument: string, input: unknown, detail: string) =>
    new InputError.InputError({ reason: new InputError.InvalidArgument({ argument, input, detail }), ...context })

  const { fromBlock, maxRequests = defaultMaxRequests } = options
  if (!Number.isSafeInteger(maxRequests) || maxRequests < 1) {
    return yield* invalid("maxRequests", maxRequests, "it is a positive whole number of requests")
  }
  if (fromBlock < BigInt(0)) return yield* invalid("fromBlock", fromBlock, "block numbers start at 0")

  const scope = yield* scopeOf(awakened, options, context)
  const toBlock = options.toBlock ?? (yield* latestBlock(scope.reader))
  if (fromBlock > toBlock) return yield* invalid("fromBlock", fromBlock, `it is after \`toBlock\` (${toBlock})`)

  const source = yield* openSource(scope, options.types)

  return yield* readEvents(source, makeScanner(scope.reader, maxRequests), { fromBlock, toBlock })
})
