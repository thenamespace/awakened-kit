/**
 * An identity that is only claimed, with the client read from the `Awakened` service and failures in the error channel.
 * Import `@awakened/sdk/effect/Claim`.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import type * as AwakenedError from "../AwakenedError.ts"
import * as Root from "../Claim.ts"
import * as reads from "../internal/claim/get.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A claimed identity; see `Claim.Claim` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Claim = Root.Claim

/**
 * What `Claim.make` returns; see `Claim.Claimed` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Claimed = Root.Claimed

/**
 * Claims an identity for the NFT; see `Claim.make` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const make: (options: Root.make.Options) => Write.Write<Root.Claimed, AwakenedError.AwakenedError> = Root.make

/**
 * Asks the client's indexer for the NFT's claim; see `Claim.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<Root.Claim | null, AwakenedError.AwakenedError, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
