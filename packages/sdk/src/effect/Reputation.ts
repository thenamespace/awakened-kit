/**
 * Feedback about an agent in ERC-8004's reputation registry, with the client read from the `Awakened` service and
 * failures in the error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as reads from "../internal/reputation/read.ts"
import * as Root from "../Reputation.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * Feedback somebody gave an agent, and did not revoke; see `Reputation.Feedback` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Feedback = Root.Feedback

/**
 * What `Reputation.list` found; see `Reputation.Listed` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Listed = Root.Listed

/**
 * The feedback about an agent, counted; see `Reputation.Summary` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Summary = Root.Summary

/**
 * What `Reputation.give` returns; see `Reputation.Given` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Given = Root.Given

/**
 * Types of `Reputation.give`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace give {
  /**
   * What `Reputation.give` fails with; see `Reputation.give.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.give.ErrorType
}

/**
 * Gives feedback about an agent; see `Reputation.give` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const give: (options: Root.give.Options) => Write.Write<Given, give.ErrorType> = Root.give

/**
 * Types of `Reputation.revoke`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace revoke {
  /**
   * What `Reputation.revoke` fails with; see `Reputation.revoke.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.revoke.ErrorType
}

/**
 * Takes feedback of your own back; see `Reputation.revoke` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const revoke: (options: Root.revoke.Options) => Write.Write<void, revoke.ErrorType> = Root.revoke

/**
 * Types of `Reputation.respond`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace respond {
  /**
   * What `Reputation.respond` fails with; see `Reputation.respond.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.respond.ErrorType
}

/**
 * Answers feedback, such as with a refund or an explanation; see `Reputation.respond` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const respond: (options: Root.respond.Options) => Write.Write<void, respond.ErrorType> = Root.respond

/**
 * Types of `Reputation.list`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Reputation.list` fails with; see `Reputation.list.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.list.ErrorType
}

/**
 * Lists the feedback about an agent, by author, and how each author belongs to it; see `Reputation.list` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const list = (
  options: Root.list.Parameters
): Effect.Effect<Listed, list.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.list(awakened, options))

/**
 * Types of `Reputation.getSummary`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getSummary {
  /**
   * What `Reputation.getSummary` fails with; see `Reputation.getSummary.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getSummary.ErrorType
}

/**
 * Counts the feedback about an agent, without that of somebody who belongs to it; see `Reputation.getSummary` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getSummary = (
  options: Root.getSummary.Parameters
): Effect.Effect<Summary, getSummary.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.getSummary(awakened, options))
