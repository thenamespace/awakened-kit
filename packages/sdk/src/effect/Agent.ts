/**
 * Everything about an NFT's agent in one call, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type * as Result from "effect/Result"

import type * as Root from "../Agent.ts"
import * as internal from "../internal/agent/get.ts"
import { Awakened } from "./Awakened.ts"

/**
 * An NFT and its agent; see `Agent.Agent` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Agent = Root.Agent

/**
 * Types of `Agent.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Agent.get` fails with; see `Agent.get.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads an NFT and its agent; see `Agent.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.Agent, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.get(awakened, options))

/**
 * Reads a list of NFTs and their agents, in the list's order; see `Agent.getMany` in the Promise API.
 *
 * **Details**
 *
 * Each NFT has a `Result` of its own, so the call never fails and one NFT never hides the others.
 *
 * **Example** (Telling the agents from the errors)
 *
 * ```ts
 * import { Agent } from "@awakened/sdk/effect"
 * import { Array, Effect } from "effect"
 *
 * const program = Effect.gen(function*() {
 *   const [agents, errors] = Array.separate(yield* Agent.getMany({ nfts }))
 *
 *   return { agents, errors }
 * })
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getMany = (
  options: Root.getMany.Parameters
): Effect.Effect<ReadonlyArray<Result.Result<Root.Agent, get.ErrorType>>, never, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.getMany(awakened, options))
