import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type { BlockTag } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as ConfigError from "../../ConfigError.ts"
import { clientOf } from "../awakened/awakened.ts"

/**
 * Where one read runs: the client and chain, the block, and the context its errors carry.
 *
 * @internal
 */
export interface Reader {
  readonly awakened: Awakened.Awakened
  readonly chainId: number
  readonly client: Awakened.ViemClient
  readonly blockNumber: bigint | undefined
  /** The tag to read at when `blockNumber` is undefined. */
  readonly blockTag: BlockTag
  readonly context: AwakenedError.Context
}

/**
 * The reader of one call on the client's main chain.
 *
 * @internal
 */
export const make = (
  awakened: Awakened.Awakened,
  options: Awakened.Awakened.BlockOptions,
  context: AwakenedError.Context
): Result.Result<Reader, ConfigError.ConfigError> => {
  const chainId = awakened.chain.id

  return Result.map(clientOf(awakened, chainId), (client) => ({
    awakened,
    chainId,
    client,
    blockNumber: options.blockNumber,
    blockTag: options.blockTag ?? awakened.config.blockTag,
    context: { ...context, chainId }
  }))
}

/**
 * The same read on another chain, at its latest block: block numbers and tags of one chain mean nothing on another.
 *
 * @internal
 */
export const on = (reader: Reader, chainId: number): Result.Result<Reader, ConfigError.ConfigError> =>
  Result.map(
    clientOf(reader.awakened, chainId),
    (client) => ({
      ...reader,
      chainId,
      client,
      blockNumber: undefined,
      blockTag: "latest",
      context: { ...reader.context, chainId }
    })
  )

/**
 * Reads on a chain that may have none of the agent contracts.
 *
 * @internal
 */
export const readerOn = (
  awakened: Awakened.Awakened,
  chainId: number,
  context: AwakenedError.Context
): Effect.Effect<Reader, ConfigError.ConfigError> =>
  Effect.fromResult(
    Result.flatMap(make(awakened, {}, context), (main) =>
      chainId === main.chainId ? Result.succeed(main) : on(main, chainId))
  )

/**
 * The block of a read, as viem takes it.
 *
 * @internal
 */
export const blockOf = (
  reader: Reader
): { readonly blockNumber: bigint } | { readonly blockTag: BlockTag } =>
  reader.blockNumber === undefined ? { blockTag: reader.blockTag } : { blockNumber: reader.blockNumber }
