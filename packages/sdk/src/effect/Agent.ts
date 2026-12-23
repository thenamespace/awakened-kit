/**
 * An NFT's agent as a whole, its checks, and the search for others, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type * as Result from "effect/Result"
import * as Stream from "effect/Stream"

import type * as Root from "../Agent.ts"
import * as finding from "../internal/agent/find.ts"
import * as internal from "../internal/agent/get.ts"
import { verify as verifyAgent } from "../internal/verification/verify.ts"
import type * as Verification from "../Verification.ts"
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
 * import { Agent } from "@awakened-fun/sdk/effect"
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

/**
 * An agent `Agent.find` found; see `Agent.Found` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Found = Root.Found

/**
 * A page of agents; see `Agent.Page` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Page = Root.Page

/**
 * Types of `Agent.find`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace find {
  /**
   * What `Agent.find` fails with; see `Agent.find.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.find.ErrorType
}

/**
 * Finds agents by who holds them, by collection, by words, or by ID; see `Agent.find` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const find = (options: Root.find.Parameters): Effect.Effect<Root.Page, find.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => finding.find(awakened, options))

/**
 * Every agent `Agent.find` finds, as a stream; see `Agent.findAll` in the Promise API.
 *
 * **Example** (Taking the first ten agents of a collection)
 *
 * ```ts
 * import { Agent } from "@awakened-fun/sdk/effect"
 * import { Stream } from "effect"
 *
 * const program = Agent.findAll({ collection }).pipe(Stream.take(10), Stream.runCollect)
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const findAll = (options: Root.find.Parameters): Stream.Stream<Root.Found, find.ErrorType, Awakened> =>
  Stream.unwrap(Effect.map(Awakened, (awakened) => finding.findAll(awakened, options)))

/**
 * Types of `Agent.verify`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace verify {
  /**
   * What `Agent.verify` fails with; see `Agent.verify.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.verify.ErrorType
}

/**
 * Checks that the parts of an NFT's agent belong together; see `Agent.verify` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const verify = (
  options: Root.verify.Parameters
): Effect.Effect<Verification.Verification | null, verify.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => verifyAgent(awakened, options))
