/**
 * Skills that an NFT carries (ERC-8338), with the client read from the `Awakened` service and failures in the error channel.
 * Kept out of the barrel: import `@awakened-fun/sdk/effect/Skills`.
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as reads from "../internal/skills/read.ts"
import type * as Root from "../Skills.ts"
import { Awakened } from "./Awakened.ts"

/**
 * A skill, as its contract describes it; see `Skills.Skill` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Skill = Root.Skill

/**
 * A skill with its main document; see `Skills.Loaded` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Loaded = Root.Loaded

/**
 * The skills an agent has; see `Skills.Listed` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Listed = Root.Listed

/**
 * Types of `Skills.list`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Skills.list` fails with; see `Skills.list.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.list.ErrorType
}

/**
 * Lists the skills in the NFT's wallet and in its holder's, from the contracts you name; see `Skills.list` in the
 * Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const list = (options: Root.list.Parameters): Effect.Effect<Listed, list.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.list(awakened, options))

/**
 * Types of `Skills.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Skills.get` fails with; see `Skills.get.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads a skill and its main document, once the document is proven; see `Skills.get` in the
 * Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (options: Root.get.Parameters): Effect.Effect<Loaded, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.get(awakened, options))
