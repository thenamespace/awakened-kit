import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import type { Address } from "viem"

import { reputationAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { firstBlock, latestBlock } from "../rpc/block.ts"
import { probeContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"

/**
 * What names one feedback.
 *
 * @internal
 */
export interface FeedbackKey {
  readonly agentId: bigint
  readonly author: Address
  readonly index: bigint
}

// Each takes about 20 requests, one after the other, and a public RPC limits how many it answers in a second.
const maxSearches = 20
const concurrency = 10

/**
 * The block each feedback was given in, or `undefined` when the RPC does not know, or when there are too many to ask.
 *
 * **Details**
 *
 * The registry has the block only in an event, and public RPCs take a minute or more to search all of them. An author's
 * count of feedback only grows, so this halves the range until it finds where the count got to `index`. It reads the state of
 * old blocks, which finding a past holder takes anyway.
 *
 * @internal
 */
export const blocksOf = Effect.fnUntraced(function*(
  reader: Reader,
  registry: Address,
  feedback: ReadonlyArray<FeedbackKey>
): Effect.fn.Return<ReadonlyArray<bigint | undefined>, ReadError> {
  if (feedback.length === 0) return []

  const newest = yield* latestBlock(reader)
  // `undefined` when the RPC does not have the block any more. Before the registry was deployed, nobody had given any.
  const countAt = (blockNumber: bigint, { agentId, author }: FeedbackKey) =>
    probeContract({ ...reader, blockNumber }, {
      address: registry,
      abi: reputationAbi,
      functionName: "getLastIndex",
      args: [agentId, author]
    }).pipe(Effect.map((count) => count ?? BigInt(0)), Effect.orElseSucceed(() => undefined))
  const search = Effect.fnUntraced(function*(key: FeedbackKey) {
    let from = firstBlock(reader, newest)
    let to = newest
    let isKnown = true
    while (from < to) {
      const middle = (from + to) / BigInt(2)
      const count = yield* countAt(middle, key)
      if (count !== undefined && count >= key.index) to = middle
      else {
        // An RPC drops its oldest blocks, so the search goes on in newer ones. It only counts when the block before the one
        // it ends at could be read.
        from = middle + BigInt(1)
        isKnown = count !== undefined
      }
    }

    return isKnown ? from : undefined
  })
  const found = yield* Effect.forEach(Arr.take(feedback, maxSearches), search, { concurrency })

  return Arr.map(feedback, (_, index) => found[index])
})
