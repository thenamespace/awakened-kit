/**
 * Another account that manages the agent for the holder, with the client read from the `Awakened` service and failures in
 * the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as Root from "../Delegate.ts"
import * as internal from "../internal/delegate/delegate.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A delegate of an NFT's agent; see `Delegate.Selection` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Selection = Root.Selection

/**
 * What the functions of `Delegate` fail with; see `Delegate.ErrorType` in the Promise API.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export type ErrorType = Root.ErrorType

/**
 * Lets an account manage the agent; see `Delegate.allow` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const allow: (options: Root.Selection) => Write.Write<void, ErrorType> = Root.allow

/**
 * Takes the permission of `Delegate.allow` back; see `Delegate.remove` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const remove: (options: Root.Selection) => Write.Write<void, ErrorType> = Root.remove

/**
 * Whether an account is a delegate of the NFT's current holder; see `Delegate.isAllowed` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const isAllowed = (
  options: Root.Selection
): Effect.Effect<boolean, ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => internal.isAllowed(awakened, options))
