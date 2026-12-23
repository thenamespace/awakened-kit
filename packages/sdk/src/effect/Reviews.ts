/**
 * Stars, ratings and comments about an agent, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as reads from "../internal/reviews/read.ts"
import * as Root from "../Reviews.ts"
import type * as Write from "../Write.ts"
import { Awakened } from "./Awakened.ts"

/**
 * How somebody who rates an agent belongs to it; see `Reviews.Relation` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Relation = Root.Relation

/**
 * How many a summary left out, by why; see `Reviews.LeftOut` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type LeftOut = Root.LeftOut

/**
 * What every review has; see `Reviews.Base` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Base = Root.Base

/**
 * A star; see `Reviews.Star` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Star = Root.Star

/**
 * What an author thinks of the agent; see `Reviews.Rating` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Rating = Root.Rating

/**
 * A comment without a rating; see `Reviews.Comment` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Comment = Root.Comment

/**
 * A rating of one transaction with the agent; see `Reviews.TransactionRating` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type TransactionRating = Root.TransactionRating

/**
 * A review of an agent; see `Reviews.Review` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Review = Root.Review

/**
 * What `Reviews.list` found; see `Reviews.Listed` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Listed = Root.Listed

/**
 * Ratings together; see `Reviews.Score` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Score = Root.Score

/**
 * The reviews of an agent, counted; see `Reviews.Summary` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Summary = Root.Summary

/**
 * What writing a review returns; see `Reviews.Reviewed` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reviewed = Root.Reviewed

/**
 * Types of `Reviews.star`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace star {
  /**
   * What `Reviews.star` fails with; see `Reviews.star.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.star.ErrorType
}

/**
 * Gives an agent a star; see `Reviews.star` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const star: (options: Root.star.Options) => Write.Write<Reviewed, star.ErrorType> = Root.star

/**
 * Takes a star back; see `Reviews.unstar` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const unstar: (options: Root.star.Options) => Write.Write<Reviewed, star.ErrorType> = Root.unstar

/**
 * Types of `Reviews.rate`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace rate {
  /**
   * What `Reviews.rate` fails with; see `Reviews.rate.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.rate.ErrorType
}

/**
 * Rates an agent; see `Reviews.rate` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const rate: (options: Root.rate.Options) => Write.Write<Reviewed, rate.ErrorType> = Root.rate

/**
 * Types of `Reviews.comment`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace comment {
  /**
   * What `Reviews.comment` fails with; see `Reviews.comment.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.comment.ErrorType
}

/**
 * Writes a comment; see `Reviews.comment` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const comment: (options: Root.comment.Options) => Write.Write<Reviewed, comment.ErrorType> = Root.comment

/**
 * Types of `Reviews.rateTransaction`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace rateTransaction {
  /**
   * What `Reviews.rateTransaction` fails with; see `Reviews.rateTransaction.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.rateTransaction.ErrorType
}

/**
 * Rates one transaction with an agent; see `Reviews.rateTransaction` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const rateTransaction: (
  options: Root.rateTransaction.Options
) => Write.Write<Reviewed, rateTransaction.ErrorType> = Root.rateTransaction

/**
 * Types of `Reviews.revoke`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace revoke {
  /**
   * What `Reviews.revoke` fails with; see `Reviews.revoke.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.revoke.ErrorType
}

/**
 * Takes a review of your own back; see `Reviews.revoke` in the Promise API.
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const revoke: (options: Root.revoke.Options) => Write.Write<void, revoke.ErrorType> = Root.revoke

/**
 * Types of `Reviews.list`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Reviews.list` fails with; see `Reviews.list.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.list.ErrorType
}

/**
 * Lists the reviews of an agent that count; see `Reviews.list` in the Promise API.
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
 * Types of `Reviews.getSummary`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getSummary {
  /**
   * What `Reviews.getSummary` fails with; see `Reviews.getSummary.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getSummary.ErrorType
}

/**
 * Counts the reviews of an agent; see `Reviews.getSummary` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getSummary = (
  options: Root.getSummary.Parameters
): Effect.Effect<Summary, getSummary.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.getSummary(awakened, options))
