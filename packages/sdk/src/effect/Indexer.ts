/**
 * Where the SDK looks up which agents an NFT has, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as Root from "../Indexer.ts"
import { callIndexer } from "../internal/indexer/call.ts"
import { Awakened } from "./Awakened.ts"

/**
 * An attestation about an NFT's agent; see `Indexer.IndexedReview` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type IndexedReview = Root.IndexedReview

/**
 * A page of the attestations about an agent; see `Indexer.IndexedReviews` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type IndexedReviews = Root.IndexedReviews

/**
 * Whose reviews to get; see `Indexer.ReviewsQuery` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type ReviewsQuery = Root.ReviewsQuery

/**
 * An indexer the client looks agents up with; see `Indexer.Indexer` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Indexer = Root.Indexer

/**
 * The agents an indexer has seen for one NFT; see `Indexer.IndexedAgents` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type IndexedAgents = Root.IndexedAgents

/**
 * An identity somebody claimed without registering it; see `Indexer.IndexedClaim` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type IndexedClaim = Root.IndexedClaim

/**
 * What an indexer shows for an agent; see `Indexer.Profile` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Profile = Root.Profile

/**
 * An agent an indexer found; see `Indexer.IndexedAgent` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type IndexedAgent = Root.IndexedAgent

/**
 * A page of the agents an indexer found; see `Indexer.IndexedPage` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type IndexedPage = Root.IndexedPage

/**
 * What to search for; see `Indexer.SearchQuery` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type SearchQuery = Root.SearchQuery

/**
 * Checks whether a value is an indexer.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isIndexer: (u: unknown) => u is Root.Indexer = Root.isIndexer

/**
 * Makes an indexer from Effect functions; see `Indexer.make` in the Promise API.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const make: (adapter: Root.Indexer.Adapter) => Root.Indexer = Root.make

/**
 * Makes an indexer from Promise functions; see `Indexer.fromPromise` in the Promise API.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const fromPromise: (adapter: Root.Indexer.PromiseAdapter) => Root.Indexer = Root.fromPromise

/**
 * Types of `Indexer.getAgents`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getAgents {
  /**
   * What `Indexer.getAgents` fails with; see `Indexer.getAgents.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.getAgents.ErrorType
}

/**
 * Asks the client's indexer which agents an NFT has; see `Indexer.getAgents` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getAgents = (
  options: Root.getAgents.Parameters
): Effect.Effect<Root.IndexedAgents, getAgents.ErrorType, Awakened> =>
  Effect.flatMap(
    Awakened,
    (awakened) => callIndexer(awakened, "getAgents", options, options.nft.chainId, { operation: "Indexer.getAgents" })
  )
