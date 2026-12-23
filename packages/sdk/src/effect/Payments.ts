/**
 * Where an agent gets paid, with the client read from the `Awakened` service and failures in the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type { Address } from "viem"

import * as reads from "../internal/payments/get.ts"
import * as Root from "../Payments.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * What a payment address signs; see `Payments.TypedData` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type TypedData = Root.TypedData

/**
 * Signs for a payment address; see `Payments.Signer` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Signer = Root.Signer

/**
 * What `Payments.set` returns; see `Payments.Receiver` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Receiver = Root.Receiver

/**
 * Types of `Payments.set`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace set {
  /**
   * What `Payments.set` fails with; see `Payments.set.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.set.ErrorType
}

/**
 * Sets where the agent gets paid; see `Payments.set` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: Root.set.Options) => Write.Write<Receiver, set.ErrorType> = Root.set

/**
 * Types of `Payments.clear`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace clear {
  /**
   * What `Payments.clear` fails with; see `Payments.clear.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.clear.ErrorType
}

/**
 * Removes the agent's payment address; see `Payments.clear` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const clear: (options: Root.clear.Options) => Write.Write<void, clear.ErrorType> = Root.clear

/**
 * Types of `Payments.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Payments.get` fails with; see `Payments.get.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads where the agent gets paid, or `null`; see `Payments.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Address | null, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
