/**
 * Everything about an NFT's agent in one call: the first thing an app asks.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import type { Address } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as Identity from "./Identity.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as internal from "./internal/agent/get.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"

/**
 * An NFT and its agent, as far as it has one.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Agent {
  readonly nft: Nft.Nft
  /** Who holds the NFT and manages the agent, or `null` for a token many can hold. */
  readonly holder: Address | null
  readonly standard: Nft.Standard
  /** The onchain identity, or `null` when the NFT has no agent. */
  readonly identity: Identity.Identity | null
  /** The NFT's own wallet, or `null` for a token many can hold. */
  readonly wallet: { readonly address: Address; readonly isCreated: boolean } | null
  /** Where the agent gets paid, or `null` when it has said nothing. */
  readonly paymentAddress: Address | null
  /** The ENS name in the agent's file, only when the name confirms the agent. */
  readonly name: string | null
  /** Why the name could not be read, such as a file that does not load. `name` is `null` then, and may exist. */
  readonly nameError: AgentError.AgentError | ChainError.ChainError | ConfigError.ConfigError | null
}

/**
 * Types of `Agent.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Agent.get` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
  }

  /**
   * Options for `Agent.get`.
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
   * What `Agent.get` fails with.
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
 * Reads an NFT and its agent: who holds it, its identity, its wallet, where it gets paid and its name.
 *
 * **Details**
 *
 * - `identity` is `null` only when the NFT has no agent for certain. A lookup that fails rejects.
 * - The name comes from the agent's file and ENS. A server that fails there leaves the rest, and says so in `nameError`.
 *
 * **Example** (Finding out what an NFT still needs)
 *
 * ```ts
 * import { Agent } from "@awakened/sdk"
 *
 * const { identity, name, wallet } = await Agent.get(awakened, { nft })
 * const next = identity === null ? "register" : name === null ? "name" : wallet?.isCreated ? "done" : "wallet"
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Agent> =>
  run(internal.get(awakened, options), options)

/**
 * Types of `Agent.getMany`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace getMany {
  /**
   * What `Agent.getMany` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    /** The NFTs, on any of the client's chains. */
    readonly nfts: ReadonlyArray<Nft.Nft>
  }

  /**
   * Options for `Agent.getMany`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Parameters {
    /** Aborts the reads: it rejects with `signal.reason` and stops their requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Agent.getMany` answers for one NFT: its agent, or why it could not be read. The other one is `null`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Answer =
    | { readonly agent: Agent; readonly error: null }
    | { readonly agent: null; readonly error: get.ErrorType }
}

/**
 * Reads a list of NFTs and their agents, in the list's order. Each NFT has an answer of its own, with its `agent` or its
 * `error`, so one that cannot be read never hides the others.
 *
 * **Gotchas**
 *
 * `agent` is there for an NFT without an agent too: its `identity` is `null` then. Look at `error` before you call an NFT
 * unregistered.
 *
 * **Example** (Listing the NFTs without an agent)
 *
 * ```ts
 * import { Agent } from "@awakened/sdk"
 *
 * const answers = await Agent.getMany(awakened, { nfts })
 * const asleep = answers.filter(({ agent }) => agent?.identity === null)
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const getMany = (
  awakened: Awakened.Awakened,
  options: getMany.Options
): Promise<ReadonlyArray<getMany.Answer>> =>
  run(Effect.map(internal.getMany(awakened, options), Arr.map(answerOf)), options)

const answerOf: (result: Result.Result<Agent, get.ErrorType>) => getMany.Answer = Result.match({
  onFailure: (error) => ({ agent: null, error }),
  onSuccess: (agent) => ({ agent, error: null })
})
