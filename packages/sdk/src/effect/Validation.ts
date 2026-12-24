/**
 * Checks of an agent by somebody else, in an ERC-8004 validation registry, with the client read from the `Awakened`
 * service and failures in the error channel.
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as reads from "../internal/validation/read.ts"
import * as Root from "../Validation.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A request for a check, and the answer when there is one; see `Validation.Validation` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Validation = Root.Validation

/**
 * The answers about an agent, counted; see `Validation.Summary` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Summary = Root.Summary

/**
 * Types of `Validation.list`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Validation.list` fails with; see `Validation.list.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.list.ErrorType
}

/**
 * Lists the checks of an agent, open and answered, the oldest first; see `Validation.list` in the Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const list = (
  options: Root.list.Parameters
): Effect.Effect<ReadonlyArray<Validation>, list.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.list(awakened, options))

/**
 * Types of `Validation.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Validation.get` fails with; see `Validation.get.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads one check, or `null` when nobody asked for it; see `Validation.get` in the Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Validation | null, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))

/**
 * Types of `Validation.getSummary`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace getSummary {
  /**
   * What `Validation.getSummary` fails with; see `Validation.getSummary.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getSummary.ErrorType
}

/**
 * Counts the answers about an agent; see `Validation.getSummary` in the Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const getSummary = (
  options: Root.getSummary.Parameters
): Effect.Effect<Summary, getSummary.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.getSummary(awakened, options))

/**
 * Types of `Validation.respond`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace respond {
  /**
   * What `Validation.respond` fails with; see `Validation.respond.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.respond.ErrorType
}

/**
 * Answers a request as its validator; see `Validation.respond` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const respond: (options: Root.respond.Options) => Write.Write<void, respond.ErrorType> = Root.respond
