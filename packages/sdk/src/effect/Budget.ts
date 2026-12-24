/**
 * An amount of a token that an agent may spend each day, with the client read from the `Awakened` service and failures in
 * the error channel. Import `@awakened-fun/sdk/effect/Budget`.
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as Root from "../Budget.ts"
import * as asking from "../internal/budget/request.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A budget a holder gave; see `Budget.Grant` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Grant = Root.Grant

/**
 * Types of `Budget.isSupported`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace isSupported {
  /**
   * What `Budget.isSupported` fails with; see `Budget.isSupported.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.isSupported.ErrorType
}

/**
 * Checks whether the client's wallet can give a budget on a chain; see `Budget.isSupported` in the Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const isSupported = (
  options: Root.isSupported.Parameters = {}
): Effect.Effect<boolean, isSupported.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => asking.isSupported(awakened, options))

/**
 * Types of `Budget.request`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace request {
  /**
   * What `Budget.request` fails with; see `Budget.request.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.request.ErrorType
}

/**
 * Asks the holder to let an agent spend an amount of a token each period; see `Budget.request` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const request = (options: Root.request.Parameters): Effect.Effect<Root.Grant, request.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => asking.request(awakened, options))

/**
 * Types of `Budget.spend`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace spend {
  /**
   * What planning `Budget.spend` fails with; see `Budget.spend.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.spend.ErrorType
}

/**
 * Sends tokens from a budget; see `Budget.spend` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const spend: (options: Root.spend.Options) => Write.Write<void, spend.ErrorType> = Root.spend
