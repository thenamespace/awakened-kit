import * as Arr from "effect/Array"
import * as Cause from "effect/Cause"
import * as Data from "effect/Data"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Request from "effect/Request"
import * as RequestResolver from "effect/RequestResolver"
import { type Abi, type Address, BaseError, type BlockTag, type Hex, RawContractError } from "viem"
import { multicall } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"

/**
 * A read that failed, with viem's error as it came: `readContract` translates it, and its callers that tolerate
 * reverts look at it first.
 *
 * @internal
 */
export class ReadFailure extends Data.TaggedError("ReadFailure")<{ readonly cause: unknown }> {}

/**
 * One contract read waiting to be batched.
 *
 * @internal
 */
export class ContractRead extends Request.Class<
  {
    readonly address: Address
    readonly abi: Abi
    readonly functionName: string
    readonly args: ReadonlyArray<unknown>
    /** The encoded call, to size chunks. */
    readonly callData: Hex
    readonly blockNumber: bigint | undefined
    /** Used when `blockNumber` is undefined. */
    readonly blockTag: BlockTag
  },
  unknown,
  ReadFailure
> {}

// Chunks of at most `batchSize` calldata bytes; a larger read goes alone.
const chunk = <E extends { readonly request: ContractRead }>(
  entries: ReadonlyArray<E>,
  batchSize: number
): Array<Array<E>> => {
  const chunks: Array<Array<E>> = []
  let current: Array<E> = []
  let size = 0
  for (const entry of entries) {
    const callSize = (entry.request.callData.length - 2) / 2
    if (current.length > 0 && size + callSize > batchSize) {
      chunks.push(current)
      current = []
      size = 0
    }
    current.push(entry)
    size += callSize
  }
  if (current.length > 0) chunks.push(current)

  return chunks
}

type Answer = Exit.Exit<unknown, ReadFailure>

// Whether a call may only have failed because another one of its multicall left it no gas: contracts older than ERC-165, such
// as CryptoPunks, burn all they get for a function they do not have. A contract that refuses on purpose mostly says why.
const isStarved = (cause: unknown): boolean => {
  if (!(cause instanceof BaseError)) return false
  const revert = cause.walk((error) => error instanceof RawContractError)
  if (revert instanceof RawContractError) return revert.data === undefined || revert.data === "0x"

  // Some nodes fail the whole request instead.
  return isExhausted(cause)
}

/**
 * Whether a node gave up on a call: it took all the gas or time the node has for one, or answered with too much. A contract
 * can do that on purpose.
 *
 * @internal
 */
export const isExhausted = (cause: unknown): boolean =>
  cause instanceof BaseError && !/rate.?limit|too many requests/iu.test(cause.message)
  && /out ?of ?gas|gas (?:required|limit|uint)|execution (?:aborted|timeout|timed)|too large|max(?:imum)? .*size/iu
    .test(
      cause.message
    )

const ask = (
  client: Awakened.ViemClient,
  requests: ReadonlyArray<ContractRead>
): Effect.Effect<ReadonlyArray<Answer>> => {
  const [first] = requests
  const block = first?.blockNumber === undefined
    ? { blockTag: first?.blockTag ?? "latest" }
    : { blockNumber: first.blockNumber }

  return Effect.tryPromise({
    try: () =>
      multicall(client, {
        contracts: Arr.map(requests, ({ abi, address, args, functionName }) => ({ address, abi, functionName, args })),
        allowFailure: true,
        batchSize: 0,
        ...block
      }),
    catch: (cause) => new ReadFailure({ cause })
  }).pipe(
    Effect.match({
      onFailure: (failure) => Arr.map(requests, () => Exit.fail(failure)),
      onSuccess: Arr.map((result) =>
        result.status === "success"
          ? Exit.succeed(result.result)
          : Exit.fail(new ReadFailure({ cause: result.error }))
      )
    })
  )
}

/**
 * The multicall batcher of one chain's client. Effect collects requests per resolver value, including the requests
 * of separate Promise calls made in the same tick, so each client keeps one per chain.
 *
 * **Details**
 *
 * A read that may have failed because of another one in its multicall is asked again alone, so what is batched together never
 * changes an answer.
 *
 * @internal
 */
export const makeResolver = (
  client: Awakened.ViemClient,
  options: { readonly batchSize: number; readonly wait: number }
): RequestResolver.RequestResolver<ContractRead> => {
  const resolver = RequestResolver.makeGrouped<ContractRead, string>({
    key: ({ request }) =>
      request.blockNumber === undefined ? `tag:${request.blockTag}` : `number:${request.blockNumber}`,
    resolver: Effect.fnUntraced(function*(entries) {
      yield* Effect.forEach(
        chunk(entries, options.batchSize),
        Effect.fnUntraced(function*(group) {
          const answers = yield* ask(client, Arr.map(group, ({ request }) => request))
          yield* Effect.forEach(group, (entry, index) => {
            const answer = answers[index] ?? Exit.fail(new ReadFailure({ cause: undefined }))
            const failure = Exit.isFailure(answer) ? Cause.squash(answer.cause) : undefined
            if (group.length === 1 || !(failure instanceof ReadFailure) || !isStarved(failure.cause)) {
              return Effect.sync(() => entry.completeUnsafe(answer))
            }

            return Effect.map(ask(client, [entry.request]), ([alone = answer]) => entry.completeUnsafe(alone))
          }, { concurrency: 10, discard: true })
        }),
        { concurrency: "unbounded", discard: true }
      )
    })
  })

  return options.wait > 0 ? RequestResolver.setDelay(resolver, options.wait) : resolver
}
