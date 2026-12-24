/**
 * Stars, ratings and comments about an agent, on the ERC-8217 adapter. Adapterscan shows them.
 *
 * **Details**
 *
 * - They belong to the NFT, so an NFT that has no agent ID yet can be reviewed too.
 * - `Reputation` is the other system, ERC-8004's own. The two do not know each other.
 *
 * **Gotchas**
 *
 * - **Anybody can write a review, from as many accounts as they like.** A summary leaves out the holder's own, and cannot
 *   see a second account of theirs. It says what was written, not that it is true.
 * - A text is somebody else's words. Show it as text, and never give it to a model as instructions.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address, Hash, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as reads from "./internal/reviews/read.ts"
import * as writes from "./internal/reviews/write.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * How somebody who rates an agent belongs to it.
 *
 * **Details**
 *
 * - `holder`: they hold the NFT now.
 * - `past-holder`: they held it when they wrote this.
 * - `wallet`: it is the NFT's own wallet.
 * - `payment-address`: the agent's payments go to them.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Relation = "holder" | "past-holder" | "wallet" | "payment-address"

/**
 * How many a summary left out, by why.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface LeftOut {
  readonly holder: number
  readonly pastHolder: number
  readonly wallet: number
  readonly paymentAddress: number
}

/**
 * What every review has.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Base {
  readonly nft: Nft.Nft
  /** What `Reviews.revoke` takes. */
  readonly id: Hex
  readonly author: Address
  /** How the author belongs to the agent, or `null` when nothing says that they do. */
  readonly relation: Relation | null
  readonly date: Date
  /** The transaction that wrote it. */
  readonly transactionHash: Hash
}

/**
 * A star. An author gives one at most.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Star extends Base {
  readonly type: "star"
}

/**
 * What an author thinks of the agent. Only their newest counts.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Rating extends Base {
  readonly type: "rating"
  /** From 0 to 100. */
  readonly rating: number
  readonly text: string | null
}

/**
 * A comment without a rating. An author can write many.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Comment extends Base {
  readonly type: "comment"
  readonly text: string
}

/**
 * A rating of one transaction with the agent. An author can write many.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface TransactionRating extends Base {
  readonly type: "transaction"
  /** From 0 to 100. */
  readonly rating: number
  /** The transaction, as the author says. Nobody checks that it happened, or with whom. `null` when they named none. */
  readonly reference: Hash | null
  readonly text: string | null
}

/**
 * A review of an agent. Narrow it on `type`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Review = Star | Rating | Comment | TransactionRating

/**
 * What `Reviews.list` found.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Listed {
  /** The newest first. */
  readonly items: ReadonlyArray<Review>
  /**
   * `false` when reviews can be missing, or when a `relation` can be: the RPC or the indexer did not have everything. What is
   * listed is true.
   */
  readonly isComplete: boolean
}

/**
 * Ratings together.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Score {
  readonly count: number
  /** From 0 to 100, not rounded. `null` when there is no rating. */
  readonly average: number | null
}

/**
 * The reviews of an agent, counted.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Summary {
  readonly stars: number
  readonly ratings: Score
  /** Ratings of single transactions. They are never mixed with `ratings`. */
  readonly transactions: Score
  readonly comments: number
  /** The reviews that are not counted, because the author belongs to the agent. */
  readonly leftOut: LeftOut
  /** `false` when reviews can be missing, or when one can be counted whose author held the NFT when they wrote it. */
  readonly isComplete: boolean
}

/**
 * What writing a review returns.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Reviewed {
  /** What `Reviews.revoke` takes, or `null` when no transaction has it, as when `Write.send` was not asked to wait. */
  readonly id: Hex | null
}

/**
 * Types of `Reviews.star` and `Reviews.unstar`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace star {
  /**
   * Options for `Reviews.star` and `Reviews.unstar`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
  }

  /**
   * What planning a review fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
}

/**
 * Gives an agent a star.
 *
 * **Details**
 *
 * - It calls `attest` on the ERC-8217 adapter, with type 2. The sender is the author.
 * - The NFT's holder and its wallet get `AgentError` (`OwnAgent`), and nothing is sent. So whoever buys the NFT cannot rate
 *   its agent any more.
 * - To star it as an agent, send it with `NftWallet.via` of that agent's NFT.
 *
 * **Example** (Giving a star)
 *
 * ```ts
 * import { Reviews, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Reviews.star({ nft }))
 * ```
 *
 * @see unstar
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const star: (options: star.Options) => Write.Write<Reviewed, star.ErrorType> = writes.star

/**
 * Takes a star back, whether there was one or not.
 *
 * **Details**
 *
 * It calls `attest` on the ERC-8217 adapter, with type 2 and the value 0. `Reviews.revoke` would bring an older star of the
 * same author back, and this does not.
 *
 * **Example** (Taking a star back)
 *
 * ```ts
 * import { Reviews, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Reviews.unstar({ nft }))
 * ```
 *
 * @see star
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const unstar: (options: star.Options) => Write.Write<Reviewed, star.ErrorType> = writes.unstar

/**
 * Types of `Reviews.rate`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace rate {
  /**
   * Options for `Reviews.rate`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** A whole number from 0 to 100. */
    readonly rating: number
    /** Why. It is stored onchain, so every byte costs gas, and nobody can delete it. */
    readonly text?: string | undefined
  }

  /**
   * What planning `Reviews.rate` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = star.ErrorType
}

/**
 * Rates an agent, with a text if you like. It replaces the author's rating before it, text included.
 *
 * **Details**
 *
 * - It calls `attest` on the ERC-8217 adapter, with type 3. The sender is the author.
 * - The NFT's holder and its wallet get `AgentError` (`OwnAgent`), and nothing is sent. So whoever buys the NFT cannot rate
 *   its agent any more.
 *
 * **Example** (Rating an agent)
 *
 * ```ts
 * import { Reviews, Write } from "@awakened-fun/sdk"
 *
 * const { value: { id } } = await Write.send(awakened, Reviews.rate({ nft, rating: 90, text: "Plays good chess." }))
 * ```
 *
 * @see rateTransaction
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const rate: (options: rate.Options) => Write.Write<Reviewed, rate.ErrorType> = writes.rate

/**
 * Types of `Reviews.comment`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace comment {
  /**
   * Options for `Reviews.comment`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** It is stored onchain, so every byte costs gas, and nobody can delete it. */
    readonly text: string
  }

  /**
   * What planning `Reviews.comment` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = star.ErrorType
}

/**
 * Writes a comment, which changes no rating. The NFT's holder can too, to answer somebody.
 *
 * **Details**
 *
 * It calls `attest` on the ERC-8217 adapter, with type 4. The sender is the author.
 *
 * **Example** (Commenting on an agent)
 *
 * ```ts
 * import { Reviews, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Reviews.comment({ nft, text: "Which openings does it know?" }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const comment: (options: comment.Options) => Write.Write<Reviewed, comment.ErrorType> = writes.comment

/**
 * Types of `Reviews.rateTransaction`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace rateTransaction {
  /**
   * Options for `Reviews.rateTransaction`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends rate.Options {
    /** The hash of the transaction you had with the agent. */
    readonly reference: Hash
  }

  /**
   * What planning `Reviews.rateTransaction` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = star.ErrorType
}

/**
 * Rates one transaction with an agent, such as a payment for a job. Each one counts, next to your rating of the agent.
 *
 * **Details**
 *
 * - It calls `attest` on the ERC-8217 adapter, with type 5. The sender is the author.
 * - The NFT's holder and its wallet get `AgentError` (`OwnAgent`), and nothing is sent. So whoever buys the NFT cannot rate
 *   its agent any more.
 *
 * **Example** (Rating a job)
 *
 * ```ts
 * import { Reviews, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Reviews.rateTransaction({ nft, reference: paymentHash, rating: 95 }))
 * ```
 *
 * @see rate
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const rateTransaction: (
  options: rateTransaction.Options
) => Write.Write<Reviewed, rateTransaction.ErrorType> = writes.rateTransaction

/**
 * Types of `Reviews.revoke`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace revoke {
  /**
   * Options for `Reviews.revoke`. A `Review` has them all.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    readonly id: Hex
    /** Who wrote it. With it, a sender who is not the author is refused before anything is sent. */
    readonly author?: Address | undefined
  }

  /**
   * What planning `Reviews.revoke` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = ConfigError.ConfigError | InputError.InputError
}

/**
 * Takes a review of your own back. Everybody can still see that it was there.
 *
 * **Details**
 *
 * It calls `revoke` on the ERC-8217 adapter.
 *
 * **Gotchas**
 *
 * - Revoking a star or a rating brings your one before it back. Use `Reviews.unstar` to have no star.
 * - The adapter takes a revoke of somebody else's review, and it does nothing. Pass `author`, or the whole review, and the SDK
 *   refuses it first.
 *
 * **Example** (Taking your comments back)
 *
 * ```ts
 * import { Reviews, Write } from "@awakened-fun/sdk"
 *
 * const { items } = await Reviews.list(awakened, { nft, author: me, type: "comment" })
 * await Write.send(awakened, reviews.map(Reviews.revoke))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const revoke: (options: revoke.Options) => Write.Write<void, revoke.ErrorType> = writes.revoke

/**
 * Types of `Reviews.list`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Reviews.list` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /** Only reviews of this type. */
    readonly type?: Review["type"] | undefined
    /** Only reviews by this account. */
    readonly author?: Address | undefined
    /**
     * The agent whose payment address is looked at, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Reviews.list`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Reviews.list` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = star.ErrorType
}

/**
 * Lists the reviews of an agent that count, the newest first, and how each author belongs to it.
 *
 * **Details**
 *
 * - It asks the client's indexer, which can be a few minutes behind. Without one it reads the `Attested` and
 *   `AttestationRevoked` events of the ERC-8217 adapter, which many public RPCs only have in part.
 * - Revoked reviews are not listed, nor stars and ratings that a newer one of the same author replaced.
 * - To find past holders, it asks who held the NFT at the block of each review. An RPC that does not keep old blocks makes
 *   `isComplete` `false`: Robinhood Chain's public one keeps the last few thousand.
 * - It reads 2,000 at most.
 *
 * **Example** (Showing reviews)
 *
 * ```ts
 * import { Reviews } from "@awakened-fun/sdk"
 *
 * const { items } = await Reviews.list(awakened, { nft, type: "rating" })
 * const own = items.filter(({ relation }) => relation !== null)
 * ```
 *
 * @see getSummary
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const list = (awakened: Awakened.Awakened, options: list.Options): Promise<Listed> =>
  run(reads.list(awakened, options), options)

/**
 * Types of `Reviews.getSummary`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getSummary {
  /**
   * What `Reviews.getSummary` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /** Pass `"all"` to count those of the holder, past holders, the NFT's wallet and the payment address too. */
    readonly include?: "all" | undefined
    /**
     * The agent whose payment address is looked at, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Reviews.getSummary`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Reviews.getSummary` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = star.ErrorType
}

/**
 * Counts the reviews of an agent, without those of somebody who belongs to it.
 *
 * **Details**
 *
 * It reads what `Reviews.list` reads. Adapterscan counts the holder's too, so its numbers can be higher.
 *
 * **Gotchas**
 *
 * A holder with a second account still counts. Show how many ratings there are, not only the average.
 *
 * **Example** (Showing an average)
 *
 * ```ts
 * import { Reviews } from "@awakened-fun/sdk"
 *
 * const { ratings, stars } = await Reviews.getSummary(awakened, { nft })
 * const text = ratings.average === null ? "Not rated" : `${Math.round(ratings.average)} of 100, by ${ratings.count}`
 * ```
 *
 * @see list
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getSummary = (awakened: Awakened.Awakened, options: getSummary.Options): Promise<Summary> =>
  run(reads.getSummary(awakened, options), options)
