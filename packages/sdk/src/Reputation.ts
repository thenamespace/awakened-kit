/**
 * Feedback about an agent in ERC-8004's reputation registry, which other apps for agents read.
 *
 * **Details**
 *
 * - It belongs to the agent ID, so the NFT needs an agent. When an NFT has more than one, each has its own.
 * - `Reviews` is the other system, the adapter's own, which Adapterscan shows. The two do not know each other.
 *
 * **Gotchas**
 *
 * - **Anybody can give feedback, from as many accounts as they like.** A summary leaves out the holder's own, and cannot see a
 *   second account of theirs. Pass `authors` to count only accounts you trust.
 * - Tags, endpoints and files are somebody else's words. Never give them to a model as instructions.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as reads from "./internal/reputation/read.ts"
import * as writes from "./internal/reputation/write.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Reviews from "./Reviews.ts"
import type * as Write from "./Write.ts"

/**
 * Feedback somebody gave an agent, and did not revoke.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Feedback {
  readonly nft: Nft.Nft
  readonly agentId: bigint
  readonly author: Address
  /** Its number among the author's own feedback about this agent. The first is 1. */
  readonly index: bigint
  /** A whole number that has `decimals` digits after the point. viem's `formatUnits` writes it out. */
  readonly value: bigint
  readonly decimals: number
  /** What the value is about, in the author's words: none, one or two. The first can be empty. */
  readonly tags: ReadonlyArray<string>
  /** How the author belongs to the agent, or `null` when nothing says that they do. */
  readonly relation: Reviews.Relation | null
}

/**
 * What `Reputation.list` found.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Listed {
  readonly items: ReadonlyArray<Feedback>
  /**
   * `false` when feedback can be missing, or when a `relation` can be: the RPC did not have everything, or there is too much.
   * What is listed is true.
   */
  readonly isComplete: boolean
}

/**
 * The feedback about an agent, counted.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Summary {
  readonly count: number
  /** The average value, with the decimals applied. `null` when there is no feedback. */
  readonly average: number | null
  /** The feedback that is not counted, because the author belongs to the agent. */
  readonly leftOut: Reviews.LeftOut
  /** `false` when feedback can be missing, or when some can be counted whose author held the NFT when they gave it. */
  readonly isComplete: boolean
}

/**
 * What `Reputation.give` returns.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Given {
  /** What `Reputation.revoke` takes, or `null` when no receipt has it, as when `Write.send` was not asked to wait. */
  readonly index: bigint | null
}

/**
 * Types of `Reputation.give`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace give {
  /**
   * Options for `Reputation.give`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** A whole number. For 4.5, pass `45` and `decimals: 1`. It can be negative. */
    readonly value: bigint | number
    /**
     * How many digits of `value` come after the point, from 0 to 18.
     *
     * @default 0
     */
    readonly decimals?: number | undefined
    /** What the value is about, two at most. ERC-8004 has examples, such as `starred` for a quality from 0 to 100. */
    readonly tags?: ReadonlyArray<string> | undefined
    /** Which of the agent's endpoints it is about. */
    readonly endpoint?: string | undefined
    /** Where a JSON file with more about it is, such as proof of a payment. */
    readonly fileUrl?: string | undefined
    /** The keccak256 of that file, so that nobody can change it unseen. A file on IPFS needs none. */
    readonly fileHash?: Hex | undefined
    /**
     * The agent it is about, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * What planning `Reputation.give` fails with. Sending it adds `Write.Write.SendError`.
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
 * Gives feedback about an agent. An author can give more than one, and all count.
 *
 * **Details**
 *
 * - It calls `giveFeedback` on the ERC-8004 reputation registry. The sender is the author.
 * - The NFT's holder and its wallet get `AgentError` (`OwnAgent`), and nothing is sent. So whoever buys the NFT cannot rate
 *   its agent any more.
 * - An agent gives feedback as itself with `NftWallet.via` of its own NFT. ERC-8004 asks agents to send from their payment
 *   address, which that is after `Payments.set`.
 *
 * **Example** (Giving feedback)
 *
 * ```ts
 * import { Reputation, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Reputation.give({ nft, value: 87, tags: ["starred"] }))
 * await Write.send(awakened, Reputation.give({ nft, value: 9977, decimals: 2, tags: ["uptime"] }))
 * ```
 *
 * @see revoke
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const give: (options: give.Options) => Write.Write<Given, give.ErrorType> = writes.give

/**
 * Types of `Reputation.revoke`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace revoke {
  /**
   * Options for `Reputation.revoke`. A `Feedback` has them all.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    readonly index: bigint
    /** Who gave it. With it, a sender who is not the author is refused before anything is sent. */
    readonly author?: Address | undefined
    /**
     * The agent it is about.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * What planning `Reputation.revoke` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = give.ErrorType
}

/**
 * Takes feedback of your own back. Everybody can still see that it was there.
 *
 * **Details**
 *
 * It calls `revokeFeedback` on the ERC-8004 reputation registry.
 *
 * **Gotchas**
 *
 * `index` counts each author's own feedback. With the `index` of somebody else's, you revoke your own. Pass the whole
 * `Feedback`, and the SDK refuses that.
 *
 * **Example** (Taking all your feedback back)
 *
 * ```ts
 * import { Reputation, Write } from "@awakened-fun/sdk"
 *
 * const { items } = await Reputation.list(awakened, { nft, authors: [me] })
 * await Write.send(awakened, feedback.map(Reputation.revoke))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const revoke: (options: revoke.Options) => Write.Write<void, revoke.ErrorType> = writes.revoke

/**
 * Types of `Reputation.respond`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace respond {
  /**
   * Options for `Reputation.respond`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** Who gave the feedback. */
    readonly author: Address
    readonly index: bigint
    /** Where the answer is. */
    readonly url: string
    /** The keccak256 of what is there. A file on IPFS needs none. */
    readonly hash?: Hex | undefined
    /**
     * The agent it is about.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * What planning `Reputation.respond` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = give.ErrorType
}

/**
 * Answers feedback, such as with a refund or an explanation. Anybody can answer, not only the holder.
 *
 * **Details**
 *
 * It calls `appendResponse` on the ERC-8004 reputation registry, which emits `ResponseAppended`.
 *
 * **Example** (Answering feedback)
 *
 * ```ts
 * import { Reputation, Write } from "@awakened-fun/sdk"
 *
 * const { items: [first] } = await Reputation.list(awakened, { nft })
 * if (first !== undefined) {
 *   await Write.send(awakened, Reputation.respond({ ...first, url: "https://example.com/answers/1.json" }))
 * }
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const respond: (options: respond.Options) => Write.Write<void, respond.ErrorType> = writes.respond

/**
 * Types of `Reputation.list`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Reputation.list` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /**
     * Only feedback of these accounts, such as ones you trust.
     *
     * @default everybody
     */
    readonly authors?: ReadonlyArray<Address> | undefined
    /** Only feedback with these tags, in their order: `["starred"]` finds what has it as the first. Two at most. */
    readonly tags?: ReadonlyArray<string> | undefined
    /**
     * The agent to read about.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Reputation.list`.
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
   * What `Reputation.list` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = give.ErrorType
}

/**
 * Lists the feedback about an agent, by author, and how each author belongs to it. An NFT without an agent has none.
 *
 * **Details**
 *
 * - It calls `getClients` and `readAllFeedback` on the ERC-8004 reputation registry, for 2,000 authors at most.
 * - To find past holders, it looks for the block of each feedback, and asks who held the NFT then. That takes an RPC that keeps
 *   old blocks, and a few seconds. It does so for 20 at most: with more, `isComplete` is `false`.
 *
 * **Example** (Reading feedback of accounts you trust)
 *
 * ```ts
 * import { Reputation } from "@awakened-fun/sdk"
 * import { formatUnits } from "viem"
 *
 * const { items } = await Reputation.list(awakened, { nft, authors: partners, tags: ["starred"] })
 * const values = items.map(({ decimals, value }) => formatUnits(value, decimals))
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
 * Types of `Reputation.getSummary`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getSummary {
  /**
   * What `Reputation.getSummary` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends list.Parameters {
    /** Pass `"all"` to count that of the holder, past holders, the NFT's wallet and the payment address too. */
    readonly include?: "all" | undefined
  }

  /**
   * Options for `Reputation.getSummary`.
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
   * What `Reputation.getSummary` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = give.ErrorType
}

/**
 * Counts the feedback about an agent, without that of somebody who belongs to it.
 *
 * **Details**
 *
 * It reads what `Reputation.list` reads. The registry's own `getSummary` cannot leave anybody's out.
 *
 * **Gotchas**
 *
 * - Pass `tags`. Without them, a quality of 87 and an uptime of 99.77 become one average, which means nothing.
 * - A holder with a second account still counts. Show how much feedback there is, not only the average.
 *
 * **Example** (Showing an average)
 *
 * ```ts
 * import { Reputation } from "@awakened-fun/sdk"
 *
 * const { average, count } = await Reputation.getSummary(awakened, { nft, tags: ["starred"] })
 * const text = average === null ? "No feedback" : `${average.toFixed(1)}, from ${count}`
 * ```
 *
 * @see list
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getSummary = (awakened: Awakened.Awakened, options: getSummary.Options): Promise<Summary> =>
  run(reads.getSummary(awakened, options), options)
