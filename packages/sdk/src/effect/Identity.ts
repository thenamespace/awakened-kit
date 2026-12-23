/**
 * The agent's onchain identity: an ERC-8004 agent, bound to the NFT by the ERC-8217 adapter, with the client read from
 * the `Awakened` service and failures in the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import type * as AwakenedError from "../AwakenedError.ts"
import * as Root from "../Identity.ts"
import * as reads from "../internal/identity/get.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * The identity of an NFT's agent; see `Identity.Identity` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Identity = Root.Identity

/**
 * What `Identity.register` returns; see `Identity.Registered` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Registered = Root.Registered

/**
 * Gives an NFT an agent; see `Identity.register` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const register: (
  options: Root.register.Options
) => Write.Write<Root.Registered, AwakenedError.AwakenedError> = Root.register

/**
 * Points the agent at another file; see `Identity.setFileUrl` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const setFileUrl: (
  options: Root.setFileUrl.Options
) => Write.Write<void, AwakenedError.AwakenedError> = Root.setFileUrl

/**
 * Reads the identity of an NFT's agent, or `null` when the NFT has none; see `Identity.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.Identity | null, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
