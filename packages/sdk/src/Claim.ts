/**
 * An identity that is only claimed: the adapter emits an event for the NFT and registers nothing, so it costs less gas.
 * Kept out of the barrel, because most apps want `Identity.register`: import `@awakened-fun/sdk/Claim`.
 *
 * **Details**
 *
 * - A claim has no agent ID and is not in the ERC-8004 registry. `Identity.get` and `Agent.get` still find no agent, and
 *   it can have no payment address, metadata or confirmed name.
 * - Only an indexer sees it, because contracts cannot read events.
 * - ERC-8217 does not define claims. They are the adapter's own.
 *
 * @stability experimental
 * @since 0.1.0
 */
import type { Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as Indexer from "./Indexer.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as internal from "./internal/claim/create.ts"
import * as reads from "./internal/claim/get.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * A claimed identity.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export type Claim = Indexer.IndexedClaim

/**
 * What `Claim.create` returns.
 *
 * @stability experimental
 * @category models
 * @since 0.1.0
 */
export interface Claimed {
  /** The hash that names the NFT's agent (ERC-8217). It stays the same when the agent is registered later. */
  readonly ubid: Hex
}

/**
 * Types of `Claim.create`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace create {
  /**
   * Options for `Claim.create`.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** Where the agent's file is: a URL, or the file itself from `AgentFile.toDataUrl`. */
    readonly fileUrl: string
  }

  /**
   * What planning `Claim.create` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | AgentError.AgentError
    | ChainError.ChainError
    | ConfigError.ConfigError
    | InputError.InputError
}

/**
 * Claims an identity for the NFT. Claiming again replaces the file.
 *
 * **Details**
 *
 * It calls `counterfactualRegister` on the adapter.
 *
 * It fails with `AgentError` (`NotHolder`) unless the sender holds the NFT or is a delegate of the holder.
 *
 * **Example** (Claiming an identity)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import * as Claim from "@awakened-fun/sdk/Claim"
 *
 * const { value } = await Write.send(awakened, Claim.create({ nft, fileUrl }))
 * ```
 *
 * @stability experimental
 * @category writing
 * @since 0.1.0
 */
export const create: (options: create.Options) => Write.Write<Claimed, create.ErrorType> = internal.create

/**
 * Types of `Claim.get`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Claim.get` reads.
   *
   * @stability experimental
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
  }

  /**
   * Options for `Claim.get`.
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
   * What `Claim.get` fails with.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
}

/**
 * Asks the client's indexer for the NFT's claim, or `null` when it has seen none.
 *
 * **Gotchas**
 *
 * An indexer is some minutes behind, and the answer is not confirmed on the chain. A registered agent counts more: ask
 * `Identity.get` first.
 *
 * **Example** (Reading a claim)
 *
 * ```ts
 * import * as Claim from "@awakened-fun/sdk/Claim"
 *
 * const claim = await Claim.get(awakened, { nft })
 * ```
 *
 * @stability experimental
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Claim | null> =>
  run(reads.get(awakened, options), options)
