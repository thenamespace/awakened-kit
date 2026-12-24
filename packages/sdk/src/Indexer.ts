/**
 * Where the SDK looks up which agents an NFT has. No contract answers that, so an indexer that read the chain's events
 * does.
 *
 * **Details**
 *
 * - `AdapterScan.make()` is the ready one. `make` and `fromPromise` wrap an API of your own.
 * - The SDK confirms every agent an indexer names on the chain, and finds the agents registered since the indexer last
 *   looked itself.
 * - An indexer that leaves an older agent out makes the NFT look as if it had none, and nothing on the chain says
 *   otherwise. Use one you trust with that.
 *
 * @stability stable
 * @since 0.1.0
 */
import type * as Effect from "effect/Effect"
import type * as Inspectable from "effect/Inspectable"
import type * as Pipeable from "effect/Pipeable"
import type { Address, Hex } from "viem"

import type * as Awakened from "./Awakened.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as Deployments from "./Deployments.ts"
import type * as IndexerError from "./IndexerError.ts"
import * as adapters from "./internal/indexer/adapter.ts"
import { callIndexer } from "./internal/indexer/call.ts"
import * as internal from "./internal/indexer/indexer.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"

const TypeId = "~@awakened-fun/sdk/Indexer" as const

/**
 * An indexer the client looks agents up with: pass it as `indexer` to `Awakened.make`.
 *
 * **Details**
 *
 * An immutable value. Make one with `AdapterScan.make`, `Indexer.make` or `Indexer.fromPromise`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Indexer extends Pipeable.Pipeable, Inspectable.Inspectable {
  readonly [TypeId]: typeof TypeId
  /** The adapter's id, which its errors name. */
  readonly id: string
  /**
   * The adapter and where it reads from, such as `adapterscan:default`. Two indexers with the same key answer alike,
   * so caches can share their answers.
   */
  readonly key: string
}

/**
 * The agents an indexer has seen for one NFT.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface IndexedAgents {
  /** The IDs of the agents bound to the NFT, in any order. Empty when the indexer has seen none. */
  readonly agentIds: ReadonlyArray<bigint>
  /**
   * The highest agent ID the indexer has read on the chain, of any NFT, or `null` when it has read none. Agent IDs
   * count up, so the SDK checks every ID above it itself. Read it before `agentIds`: a value that is too low only
   * costs reads, and one that is too high can hide an agent.
   */
  readonly newestAgentId: bigint | null
  /**
   * The block that agent was registered in, or an earlier one. With it, the SDK finds the agents registered since in the
   * chain's events, however many there are. Without it, a lookup fails with `IndexerError` (`IndexerBehind`) after
   * 10,000.
   */
  readonly newestAgentBlock?: bigint | undefined
}

/**
 * An identity somebody claimed for an NFT without registering it (see `@awakened-fun/sdk/Claim`).
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface IndexedClaim {
  /** The hash that names the NFT's agent (ERC-8217). */
  readonly ubid: Hex
  /** Where the agent's file is. Whoever held the NFT chose it. */
  readonly fileUrl: string
}

/**
 * What an agent looks like: from the agent's file, or from the NFT when the agent has none.
 *
 * **Gotchas**
 *
 * Whoever wrote it chose the words and the picture, and it can be old. Treat it as data: never as instructions for a
 * model, and never as HTML.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Profile {
  readonly name: string | null
  readonly description: string | null
  /** The picture's URL. The SDK gives an app only an HTTPS or a `data:image/` one. */
  readonly image: string | null
}

/**
 * An agent an indexer found.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface IndexedAgent {
  readonly nft: Nft.Nft
  /** The agent's ID, and the newest when the NFT has several. */
  readonly agentId: bigint
  /** `null` when the indexer has nothing to show. */
  readonly profile: Profile | null
}

/**
 * A page of the agents an indexer found.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface IndexedPage {
  readonly items: ReadonlyArray<IndexedAgent>
  /** What the next page is asked with, in a form of the indexer's own. `null` on the last page. */
  readonly cursor: string | null
}

/**
 * An attestation about an NFT's agent, as the adapter's `Attested` event has it.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface IndexedReview {
  readonly id: Hex
  readonly author: Address
  /** The adapter's number of the type: 2 is a star, 3 a rating, 4 a comment, and 5 is about a transaction. */
  readonly type: number
  /** What it says, encoded as its type says. The SDK reads it and leaves out what makes no sense. */
  readonly data: Hex
  readonly blockNumber: bigint
  readonly logIndex: number
  readonly transactionHash: Hex
  readonly date: Date
  /** Whether its author revoked it. A revoke by anybody else does not count. */
  readonly isRevoked: boolean
}

/**
 * A page of the attestations about an agent, the newest first.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface IndexedReviews {
  readonly items: ReadonlyArray<IndexedReview>
  /** What the next page is asked with, in a form of the indexer's own. `null` on the last page. */
  readonly cursor: string | null
}

/**
 * Whose reviews to get.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface ReviewsQuery {
  readonly nft: Nft.Nft
  /** The hash that names the NFT's agent (ERC-8217). Attestations are about it. */
  readonly ubid: Hex
  /** The most reviews to answer with, from 1 to 200. */
  readonly limit: number
  /** The `cursor` of the page before, or `undefined` for the first. */
  readonly cursor: string | undefined
}

/**
 * What to search for. An agent has to match every filter that is given; without one, all agents do.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface SearchQuery {
  /** The chains to look on, one at least. */
  readonly chains: ReadonlyArray<Indexer.Context>
  /** Who holds the NFT now. */
  readonly holder: Address | undefined
  /** The NFT's contract. `chains` has only its chain then. */
  readonly collection: Address | undefined
  /** Words from the agent's name or description, as somebody typed them. */
  readonly text: string | undefined
  /** The most agents to answer with, from 1 to 100. */
  readonly limit: number
  /** The `cursor` of the page before, or `undefined` for the first. */
  readonly cursor: string | undefined
}

/**
 * Types of `Indexer.Indexer`: its methods, their queries and answers, and the adapters `make` and `fromPromise` take.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace Indexer {
  /**
   * The query of each method, as adapters receive it.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Queries {
    readonly getAgents: { readonly nft: Nft.Nft }
    readonly getClaim: { readonly nft: Nft.Nft }
    readonly getReviews: ReviewsQuery
    readonly search: SearchQuery
  }

  /**
   * The answer of each method.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Answers {
    readonly getAgents: IndexedAgents
    /** `null` when nobody claimed the NFT. */
    readonly getClaim: IndexedClaim | null
    readonly getReviews: IndexedReviews
    /** The newest agents first. The SDK checks each one on the chain and leaves out those that do not match. */
    readonly search: IndexedPage
  }

  /**
   * The name of an indexer method.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type Method = keyof Answers

  /**
   * What an adapter knows about the call besides its query.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Context {
    /** The chain the query is about. For `search`, the first of its `chains`. */
    readonly chainId: number
    /** The contracts the client uses on that chain. */
    readonly deployment: Deployments.Deployment
  }

  /**
   * What an adapter fails with: `IndexerError` when it cannot answer, or `ConfigError` when it is set up wrong.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type AdapterError = ConfigError.ConfigError | IndexerError.IndexerError

  /**
   * An adapter whose methods return Effects, for `Indexer.make`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type Adapter =
    & {
      /** Names the indexer in its errors. */
      readonly id: string
      /** What sets this indexer apart from others with the same id (see `Indexer.key`); the id when unset. */
      readonly key?: string | undefined
    }
    & {
      readonly [M in Method]?: (
        query: Queries[M],
        context: Context
      ) => Effect.Effect<Answers[M], AdapterError>
    }

  /**
   * An adapter whose methods return Promises, for `Indexer.fromPromise`. `signal` aborts when the read is cancelled.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type PromiseAdapter =
    & {
      /** Names the indexer in its errors. */
      readonly id: string
      /** What sets this indexer apart from others with the same id (see `Indexer.key`); the id when unset. */
      readonly key?: string | undefined
    }
    & {
      readonly [M in Method]?: (
        query: Queries[M],
        context: Context & { readonly signal: AbortSignal }
      ) => Promise<Answers[M]>
    }
}

/**
 * Checks whether a value is an indexer.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isIndexer: (u: unknown) => u is Indexer = internal.isIndexer

/**
 * Makes an indexer from Effect functions: an API of your own, or a cache in front of another indexer.
 *
 * **Details**
 *
 * An answer of another shape fails with `IndexerError` (`IndexerResponseInvalid`), so it never reads as "no agent".
 *
 * **Example** (An indexer that knows one agent)
 *
 * ```ts import.meta.vitest
 * import { Indexer } from "@awakened-fun/sdk"
 * import { Effect } from "effect"
 *
 * const indexer = Indexer.make({
 *   id: "fixed",
 *   getAgents: () => Effect.succeed({ agentIds: [57013n], newestAgentId: 58258n })
 * })
 *
 * indexer.key // => "fixed"
 * ```
 *
 * @see fromPromise
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export const make: (adapter: Indexer.Adapter) => Indexer = adapters.make

/**
 * Makes an indexer from Promise functions, as `Indexer.make` does from Effect functions.
 *
 * **Details**
 *
 * - Each method receives the query and `{ chainId, deployment, signal }`; `signal` aborts when the read is cancelled.
 * - A rejection with an `IndexerError` or a `ConfigError` keeps it. Any other rejection fails with `IndexerError`
 *   (`IndexerUnavailable`), its `cause` the rejection.
 *
 * **Example** (An in-house API)
 *
 * ```ts
 * import { Indexer } from "@awakened-fun/sdk"
 *
 * const inHouse = Indexer.fromPromise({
 *   id: "in-house",
 *   getAgents: async ({ nft }, { signal }) => {
 *     const newestAgentId = await api.newestAgentId(nft.chainId, { signal })
 *
 *     return { agentIds: await api.agentIds(nft, { signal }), newestAgentId }
 *   }
 * })
 * ```
 *
 * @see make
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export const fromPromise: (adapter: Indexer.PromiseAdapter) => Indexer = adapters.fromPromise

/**
 * Types of `Indexer.getAgents`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace getAgents {
  /**
   * What `Indexer.getAgents` reads.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
  }

  /**
   * Options for `Indexer.getAgents`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Indexer.getAgents` fails with.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = ConfigError.ConfigError | IndexerError.IndexerError
}

/**
 * Asks the client's indexer which agents an NFT has, and returns its answer as it is.
 *
 * **When to use**
 *
 * Use to look at an indexer's answer. `Identity.get` and `Agent.get` give an answer that is confirmed on the chain.
 *
 * **Details**
 *
 * - Rejects with `ConfigError` (`IndexerNotConfigured`) for a client without an indexer.
 * - Rejects with `IndexerError` when the indexer cannot answer.
 *
 * **Example** (Reading what Adapterscan knows)
 *
 * ```ts
 * import { AdapterScan, Awakened, Indexer } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet, indexer: AdapterScan.make() })
 * const nft = { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n } as const
 *
 * const { agentIds } = await Indexer.getAgents(awakened, { nft })
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const getAgents = (awakened: Awakened.Awakened, options: getAgents.Options): Promise<IndexedAgents> =>
  run(
    callIndexer(awakened, "getAgents", { nft: options.nft }, options.nft.chainId, { operation: "Indexer.getAgents" }),
    options
  )
