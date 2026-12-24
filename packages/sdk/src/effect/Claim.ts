/**
 * An identity that is only claimed, with the client read from the `Awakened` service and failures in the error channel.
 * Import `@awakened-fun/sdk/effect/Claim`.
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as Root from "../Claim.ts"
import * as reads from "../internal/claim/get.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A claimed identity; see `Claim.Claim` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Claim = Root.Claim

/**
 * What `Claim.make` returns; see `Claim.Claimed` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Claimed = Root.Claimed

/**
 * Types of `Claim.make`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace make {
  /**
   * What `Claim.make` fails with; see `Claim.make.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.make.ErrorType
}

/**
 * Claims an identity for the NFT; see `Claim.make` in the Promise API.
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const make: (options: Root.make.Options) => Write.Write<Root.Claimed, make.ErrorType> = Root.make

/**
 * Types of `Claim.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Claim.get` fails with; see `Claim.get.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Asks the client's indexer for the NFT's claim; see `Claim.get` in the Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.Claim | null, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
