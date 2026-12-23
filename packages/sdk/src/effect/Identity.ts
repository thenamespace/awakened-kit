/**
 * The agent's onchain identity: an ERC-8004 agent, bound to the NFT by the ERC-8217 adapter, with the client read from
 * the `Awakened` service and failures in the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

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
 * Types of `Identity.register`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace register {
  /**
   * What `Identity.register` fails with; see `Identity.register.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.register.ErrorType
}

/**
 * Gives an NFT an agent; see `Identity.register` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const register: (
  options: Root.register.Options
) => Write.Write<Root.Registered, register.ErrorType> = Root.register

/**
 * Types of `Identity.setFileUrl`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace setFileUrl {
  /**
   * What `Identity.setFileUrl` fails with; see `Identity.setFileUrl.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.setFileUrl.ErrorType
}

/**
 * Points the agent at another file; see `Identity.setFileUrl` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const setFileUrl: (
  options: Root.setFileUrl.Options
) => Write.Write<void, setFileUrl.ErrorType> = Root.setFileUrl

/**
 * Types of `Identity.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Identity.get` fails with; see `Identity.get.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads the identity of an NFT's agent, or `null` when the NFT has none; see `Identity.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.Identity | null, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
