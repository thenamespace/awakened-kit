import * as Effect from "effect/Effect"
import { getBlock, getBlockNumber } from "viem/actions"

import { fromRead, type ReadError } from "../errors/fromViem.ts"
import { blockOf, type Reader } from "./reader.ts"

/**
 * The chain's latest block number, never cached: a watch polls it.
 *
 * @internal
 */
export const latestBlock = (reader: Reader): Effect.Effect<bigint, ReadError> =>
  Effect.tryPromise({
    try: () => getBlockNumber(reader.client, { cacheTime: 0 }),
    catch: (cause) => fromRead(cause, { ...reader.context, functionName: "eth_blockNumber" })
  })

/**
 * The number of the block a read runs at now, to run others at the same one.
 *
 * @internal
 */
export const currentBlock = (reader: Reader): Effect.Effect<bigint, ReadError> =>
  Effect.tryPromise({
    try: () => getBlock(reader.client, blockOf(reader)),
    catch: (cause) => fromRead(cause, { ...reader.context, functionName: "eth_getBlockByNumber" })
  }).pipe(
    // Some nodes give a pending block no number.
    Effect.flatMap(({ number }) => number === null ? latestBlock(reader) : Effect.succeed(number))
  )
