/**
 * Values stored on the agent itself, onchain (ERC-8004). Contracts can read them, and every byte costs gas: what only
 * people and apps read belongs in the agent's file.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as reads from "./internal/metadata/get.ts"
import * as setting from "./internal/metadata/set.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * Types of `Metadata.set`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace set {
  /**
   * Options for `Metadata.set`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** The values by key. A string is stored as its UTF-8 text, also one that looks like hex. */
    readonly entries: Readonly<Record<string, string | Uint8Array>>
    /**
     * The agent to change, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * What planning `Metadata.set` fails with. Sending it adds `Write.Write.SendError`.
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
 * Stores values on the agent, in one call. Other keys keep theirs.
 *
 * **Details**
 *
 * - It calls `setMetadataBatch` on the ERC-8217 adapter, for the metadata of ERC-8004.
 * - An empty value removes the key.
 * - The keys `agentWallet` and `agent-binding` belong to the agent contracts, and fail with `InputError`
 *   (`InvalidArgument`) before anything is sent. `Payments.set` sets the first.
 *
 * **Example** (Storing a value)
 *
 * ```ts
 * import { Metadata, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Metadata.set({ nft, entries: { mood: "bored" } }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: set.Options) => Write.Write<void, set.ErrorType> = setting.set

/**
 * Types of `Metadata.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Metadata.get` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    readonly key: string
    /**
     * The agent to read, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Metadata.get`.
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
   * What `Metadata.get` fails with.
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
 * Reads a value stored on the agent, or `null` when the key has none or the NFT has no agent.
 *
 * **Details**
 *
 * It reads `getMetadata` on the ERC-8217 adapter.
 *
 * **Example** (Reading text)
 *
 * ```ts
 * import { Metadata } from "@awakened-fun/sdk"
 *
 * const mood = await Metadata.get(awakened, { nft, key: "mood" })
 * const text = mood === null ? undefined : new TextDecoder().decode(mood)
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Uint8Array | null> =>
  run(reads.get(awakened, options), options)
