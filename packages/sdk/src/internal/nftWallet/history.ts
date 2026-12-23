import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type { Log } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as InputError from "../../InputError.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { inChainOrder, type LogQuery, makeScanner, scanLogs } from "../event/scan.ts"
import { latestBlock } from "../rpc/block.ts"
import type { Reader } from "../rpc/reader.ts"

/** @internal */
export const requireBlock = (
  fromBlock: bigint,
  context: AwakenedError.Context
): Effect.Effect<void, InputError.InputError> =>
  fromBlock >= BigInt(0) ? Effect.void : Effect.fail(
    new InputError.InputError({
      reason: new InputError.InvalidArgument({
        argument: "fromBlock",
        input: fromBlock,
        detail: "block numbers start at 0"
      }),
      ...context
    })
  )

/**
 * When a read of the history stops, whether it is at the end or not.
 *
 * @internal
 */
export interface Limits {
  /** Milliseconds, checked between requests. */
  readonly maxDuration: number
  readonly maxRequests: number
}

/**
 * The logs of `query` since `fromBlock`, the newest blocks first: when the RPC refuses the whole history, what was read is
 * what matters most. An RPC may refuse a wide range, or work on it until it gives up. Both mean "ask for less".
 *
 * @internal
 */
export const readHistory = Effect.fnUntraced(function*(
  reader: Reader,
  query: LogQuery,
  fromBlock: bigint,
  { maxDuration, maxRequests }: Limits = { maxDuration: 30_000, maxRequests: 100 }
): Effect.fn.Return<{ readonly logs: ReadonlyArray<Log>; readonly isComplete: boolean }, ReadError> {
  const one = BigInt(1)
  const start = yield* Clock.currentTimeMillis
  const newest = yield* latestBlock(reader)
  const logs: Array<Log> = []
  let to = newest
  let span = to - fromBlock + one
  for (let sent = 0; sent < maxRequests && to >= fromBlock; sent++) {
    const from = to - span + one > fromBlock ? to - span + one : fromBlock
    const chunk = yield* Effect.result(
      scanLogs(makeScanner(reader, 1, 0), [query], { fromBlock: from, toBlock: to })
    )
    if (Result.isSuccess(chunk)) {
      logs.push(...chunk.success)
      to = from - one
      if ((yield* Clock.currentTimeMillis) - start > maxDuration) break
    } else if (span > one) {
      span = (span + BigInt(9)) / BigInt(10)
    } else if (to === newest) {
      return yield* chunk.failure
    } else break
  }

  return { logs: inChainOrder(logs), isComplete: to < fromBlock }
})
