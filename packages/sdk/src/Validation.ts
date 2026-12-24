/**
 * Checks of an agent by somebody else, such as a service that runs its work again, in an ERC-8004 validation registry.
 *
 * **Details**
 *
 * - A request names a validator. Only that validator can answer, with a score from 0 to 100.
 * - You pass the registry's address, because ERC-8004 has no official one yet. The SDK refuses a registry for agents of
 *   another identity registry. The one on Ethereum at `0x8004Cb1BF31DAf7788923b405b754f57acEB4272` is such a registry: it is
 *   set up for the testnets.
 *
 * **Gotchas**
 *
 * - **The holder of an NFT cannot ask for a validation.** ERC-8004's registry takes a request from the owner of the agent ID
 *   only. For an agent bound to an NFT that is the ERC-8217 adapter, and it has no function that asks. So there is no `request`
 *   here, and an agent has validations only in a registry with other rules.
 * - A score says what the validator thinks. Count only validators you trust.
 *
 * @stability experimental
 * @since 0.1.0
 */
import type { Address, Hash, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import { run } from "./internal/run.ts"
import * as reads from "./internal/validation/read.ts"
import * as writes from "./internal/validation/respond.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * A request for a check, and the answer when there is one.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Validation {
  /** What names the request. */
  readonly requestHash: Hash
  readonly agentId: bigint
  /** Who was asked. */
  readonly validator: Address
  /**
   * From 0 to 100. `null` when nobody answered. The registry gives the same for an answer of 0 without a tag and a hash, so that
   * is `null` too.
   */
  readonly score: number | null
  /** The hash of the file behind the answer, or `null` when the validator gave none. */
  readonly hash: Hex | null
  /** What was checked, in the validator's words, or `null` when they gave none. */
  readonly tag: string | null
  /** When it was answered, or asked when nobody answered. */
  readonly date: Date
}

/**
 * The answers about an agent, counted.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Summary {
  readonly count: number
  /** From 0 to 100, rounded down by the registry. `null` when nobody answered. */
  readonly average: number | null
}

/**
 * Types of `Validation.list`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace list {
  /**
   * What `Validation.list` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /** The validation registry on the NFT's chain. */
    readonly registry: Address
    /**
     * The agent to read about.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Validation.list`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Validation.list` fails with.
   *
   * @stability experimental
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
 * Lists the checks of an agent, open and answered, the oldest first. An NFT without an agent has none.
 *
 * **Details**
 *
 * It calls `getAgentValidations` and `getValidationStatus` on the ERC-8004 validation registry.
 *
 * **Example** (Showing the answers)
 *
 * ```ts
 * import { Validation } from "@awakened-fun/sdk"
 *
 * const validations = await Validation.list(awakened, { nft, registry })
 * const answers = validations.filter(({ score, validator }) => score !== null && trusted.includes(validator))
 * ```
 *
 * @see getSummary
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const list = (awakened: Awakened.Awakened, options: list.Options): Promise<ReadonlyArray<Validation>> =>
  run(reads.list(awakened, options), options)

/**
 * Types of `Validation.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Validation.get` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly registry: Address
    readonly requestHash: Hash
    /**
     * The chain of the registry.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * Options for `Validation.get`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Validation.get` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = ChainError.ChainError | ConfigError.ConfigError | InputError.InputError
}

/**
 * Reads one check, or `null` when nobody asked for it.
 *
 * **Details**
 *
 * It calls `getValidationStatus` on the ERC-8004 validation registry.
 *
 * **Example** (Waiting for an answer)
 *
 * ```ts
 * import { Validation } from "@awakened-fun/sdk"
 *
 * const validation = await Validation.get(awakened, { registry, requestHash })
 * const isAnswered = validation !== null && validation.score !== null
 * ```
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Validation | null> =>
  run(reads.get(awakened, options), options)

/**
 * Types of `Validation.getSummary`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace getSummary {
  /**
   * What `Validation.getSummary` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters extends list.Parameters {
    /**
     * Only answers of these validators, such as ones you trust.
     *
     * @default everybody
     */
    readonly validators?: ReadonlyArray<Address> | undefined
    /** Only answers with this tag. */
    readonly tag?: string | undefined
  }

  /**
   * Options for `Validation.getSummary`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Validation.getSummary` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = list.ErrorType
}

/**
 * Counts the answers about an agent. Open requests do not count.
 *
 * **Details**
 *
 * It calls `getSummary` on the ERC-8004 validation registry.
 *
 * **Example** (Counting validators you trust)
 *
 * ```ts
 * import { Validation } from "@awakened-fun/sdk"
 *
 * const { average, count } = await Validation.getSummary(awakened, { nft, registry, validators: trusted })
 * ```
 *
 * @see list
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const getSummary = (awakened: Awakened.Awakened, options: getSummary.Options): Promise<Summary> =>
  run(reads.getSummary(awakened, options), options)

/**
 * Types of `Validation.respond`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace respond {
  /**
   * Options for `Validation.respond`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly registry: Address
    readonly requestHash: Hash
    /** A whole number from 0 to 100. For yes or no, use 100 and 0. */
    readonly score: number
    /** Where the file behind the answer is. */
    readonly url?: string | undefined
    /** The keccak256 of that file. A file on IPFS needs none. */
    readonly hash?: Hex | undefined
    /** What was checked. With a score of 0, give a tag or a hash, or the answer looks like none. */
    readonly tag?: string | undefined
    /**
     * The chain of the registry.
     *
     * @default the client's main chain
     */
    readonly chainId?: number | undefined
  }

  /**
   * What planning `Validation.respond` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = get.ErrorType
}

/**
 * Answers a request as its validator. Answering again replaces the answer.
 *
 * **Details**
 *
 * - It calls `validationResponse` on the ERC-8004 validation registry.
 * - A sender who was not asked gets `InputError`, and nothing is sent.
 *
 * **Example** (Answering a request)
 *
 * ```ts
 * import { Validation, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Validation.respond({ registry, requestHash, score: 100, tag: "re-executed" }))
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const respond: (options: respond.Options) => Write.Write<void, respond.ErrorType> = writes.respond
