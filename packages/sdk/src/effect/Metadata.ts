/**
 * Values stored on the agent itself, with the client read from the `Awakened` service and failures in the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import type * as AwakenedError from "../AwakenedError.ts"
import * as reads from "../internal/metadata/get.ts"
import * as Root from "../Metadata.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * Stores values on the agent; see `Metadata.set` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: Root.set.Options) => Write.Write<void, AwakenedError.AwakenedError> = Root.set

/**
 * Reads a value stored on the agent, or `null`; see `Metadata.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Uint8Array | null, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
