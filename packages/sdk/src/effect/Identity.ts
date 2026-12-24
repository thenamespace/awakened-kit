/**
 * The agent's onchain identity: an ERC-8004 agent, bound to the NFT by the ERC-8217 adapter, with the client read from
 * the `Awakened` service and failures in the error channel.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import type * as AgentFile from "../AgentFile.ts"
import * as Root from "../Identity.ts"
import * as reads from "../internal/identity/get.ts"
import * as registering from "../internal/identity/register.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * The identity of an NFT's agent; see `Identity.Identity` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Identity = Root.Identity

/**
 * What `Identity.register` returns; see `Identity.Registered` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Registered = Root.Registered

/**
 * Puts an agent's file on a server or IPFS; see `Identity.Upload` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Upload<out E = never> = (file: AgentFile.AgentFile) => Effect.Effect<string, E>

/**
 * Types of `Identity.register`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace register {
  /**
   * The agent's file, or where it is; see `Identity.register.File` in the Promise API.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type File<E = never> =
    | { readonly file: AgentFile.AgentFile; readonly upload?: Upload<E> | undefined; readonly fileUrl?: undefined }
    | { readonly fileUrl: string; readonly file?: undefined; readonly upload?: undefined }

  /**
   * Options for `Identity.register`; see `Identity.register.Options` in the Promise API.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type Options<E = never> = Root.register.Parameters & File<E>

  /**
   * What `Identity.register` fails with; see `Identity.register.ErrorType` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.register.ErrorType
}

/**
 * Gives an NFT an agent; see `Identity.register` in the Promise API. What `upload` fails with is an error of the write.
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const register: <E = never>(
  options: register.Options<E>
) => Write.Write<Root.Registered, E | register.ErrorType> = registering.register

/**
 * Types of `Identity.setFileUrl`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace setFileUrl {
  /**
   * What `Identity.setFileUrl` fails with; see `Identity.setFileUrl.ErrorType` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.setFileUrl.ErrorType
}

/**
 * Points the agent at another file; see `Identity.setFileUrl` in the Promise API.
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const setFileUrl: (
  options: Root.setFileUrl.Options
) => Write.Write<void, setFileUrl.ErrorType> = Root.setFileUrl

/**
 * Types of `Identity.get`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Identity.get` fails with; see `Identity.get.ErrorType` in the Promise API.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads the identity of an NFT's agent, or `null` when the NFT has none; see `Identity.get` in the Promise API.
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.Identity | null, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
