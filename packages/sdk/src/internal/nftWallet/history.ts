import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import { type Address, type Log, numberToHex } from "viem"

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

const maxDuration = 30_000

// Many RPCs do not know the past of a contract. Not knowing means to read on.
const didExist = ({ client }: Reader, address: Address, block: bigint) =>
  Effect.tryPromise(() =>
    client.request({ method: "eth_getCode", params: [address, numberToHex(block)] }, { retryCount: 0 })
  ).pipe(Effect.match({ onFailure: () => true, onSuccess: (code) => code !== "0x" }))

/**
 * The logs of `query` since `fromBlock`, the newest blocks first: when the RPC refuses the whole history, what was read is
 * what matters most. An RPC may refuse a wide range, or work on it until it gives up. Both mean "ask for less".
 * It stops after `maxRequests`, or after half a minute, and at the block that created `wallet`, before which it has no
 * history.
 *
 * @internal
 */
export const readHistory = Effect.fnUntraced(function*(
  reader: Reader,
  query: LogQuery,
  fromBlock: bigint,
  { maxRequests = 100, wallet }: { readonly maxRequests?: number | undefined; readonly wallet?: Address | undefined } =
    {}
): Effect.fn.Return<{ readonly logs: ReadonlyArray<Log>; readonly isComplete: boolean }, ReadError> {
  const one = BigInt(1)
  const until = (yield* Clock.currentTimeMillis) + maxDuration
  const newest = reader.blockNumber ?? (yield* latestBlock(reader))
  const logs: Array<Log> = []
  let to = newest
  let span = to - fromBlock + one
  for (let sent = 0; sent < maxRequests && to >= fromBlock; sent++) {
    const from = to - span + one > fromBlock ? to - span + one : fromBlock
    const [chunk, isOlder] = yield* Effect.all([
      Effect.result(scanLogs(makeScanner(reader, 1, 0), [query], { fromBlock: from, toBlock: to })),
      wallet === undefined || from === fromBlock ? Effect.succeed(true) : didExist(reader, wallet, from - one)
    ], { concurrency: "unbounded" })
    if (Result.isSuccess(chunk)) {
      logs.push(...chunk.success)
      to = (isOlder ? from : fromBlock) - one
    } else if (span > one) {
      span = (span + BigInt(9)) / BigInt(10)
    } else if (to === newest) {
      return yield* chunk.failure
    } else break
    if ((yield* Clock.currentTimeMillis) > until) break
  }

  return { logs: inChainOrder(logs), isComplete: to < fromBlock }
})
