/**
 * How risky a provider says an agent is (ERC-8126), with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability experimental
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as reads from "../internal/risk/score.ts"
import type * as Root from "../Risk.ts"
import { Awakened } from "./Awakened.ts"

/**
 * What a provider says about an agent; see `Risk.Score` in the Promise API.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Score = Root.Score

/**
 * Types of `Risk.getScore`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace getScore {
  /**
   * What `Risk.getScore` fails with; see `Risk.getScore.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getScore.ErrorType
}

/**
 * Reads the newest risk score of an agent, or `null` when the provider has none; see `Risk.getScore` in the Promise API.
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const getScore = (
  options: Root.getScore.Parameters
): Effect.Effect<Score | null, getScore.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.getScore(awakened, options))
