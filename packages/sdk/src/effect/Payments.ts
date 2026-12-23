/**
 * Where an agent gets paid, with the client read from the `Awakened` service and failures in the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type { Address } from "viem"

import type * as AwakenedError from "../AwakenedError.ts"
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
 * Sets where the agent gets paid; see `Payments.set` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: Root.set.Options) => Write.Write<Receiver, AwakenedError.AwakenedError> = Root.set

/**
 * Removes the agent's payment address; see `Payments.clear` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const clear: (options: Root.clear.Options) => Write.Write<void, AwakenedError.AwakenedError> = Root.clear

/**
 * Reads where the agent gets paid, or `null`; see `Payments.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Address | null, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
