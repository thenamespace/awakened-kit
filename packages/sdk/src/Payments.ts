/**
 * Where an agent gets paid: the address in its ERC-8004 identity that people and other agents send money to.
 *
 * **Details**
 *
 * - A new agent has no payment address.
 * - The address has to agree with a signature, so nobody can name somebody else's.
 *
 * @stability stable
 * @since 0.1.0
 */
import type { Address, Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as clearing from "./internal/payments/clear.ts"
import * as reads from "./internal/payments/get.ts"
import * as setting from "./internal/payments/set.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * What a payment address signs: EIP-712 typed data for the ERC-8004 identity registry.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface TypedData {
  readonly domain: {
    readonly name: string
    readonly version: string
    readonly chainId: number
    readonly verifyingContract: Address
  }
  readonly types: {
    readonly AgentWalletSet: ReadonlyArray<{ readonly name: string; readonly type: string }>
  }
  readonly primaryType: "AgentWalletSet"
  readonly message: {
    readonly agentId: bigint
    readonly newWallet: Address
    readonly owner: Address
    readonly deadline: bigint
  }
}

/**
 * Signs for a payment address. A viem local account is one, and so is a wallet client with an account.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Signer {
  readonly signTypedData: (typedData: TypedData) => Promise<Hex>
}

/**
 * What `Payments.set` returns: the address that receives the agent's payments.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Receiver {
  readonly address: Address
}

/**
 * Types of `Payments.set`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace set {
  /**
   * Options for `Payments.set`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /**
     * The address that receives the agent's payments.
     *
     * @default the NFT's own wallet
     */
    readonly to?: Address | undefined
    /**
     * Signs for `to`.
     *
     * @default the wallet that sends, which can sign for itself and for the wallet of an NFT it holds
     */
    readonly signer?: Signer | undefined
    /**
     * The agent to change, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * What planning `Payments.set` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability stable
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
 * Sets where the agent gets paid: the NFT's own wallet, or another address.
 *
 * **Details**
 *
 * - It calls `setAgentWallet` on the ERC-8217 adapter, for the `agentWallet` of ERC-8004.
 * - The holder sees two prompts: a signature for the address, then the transaction. The signature counts for 4 minutes,
 *   and an older one fails with `AgentError` (`SignatureExpired`).
 * - It creates the NFT's wallet when that does not exist yet.
 * - It works in the same `Write.send` as `Identity.register`. When somebody else registers an agent at the same moment, a
 *   batch fails with `AgentError` (`AgentIdTaken`), nothing changes, and sending it again works.
 * - When that agent is the sender's own too, from another send at the same moment, it gets the address. The error then has
 *   `changedAgentId`.
 * - It fails with `AgentError` (`SignatureRequired`) for an address the sender cannot sign for.
 *
 * **Gotchas**
 *
 * - The send asks for the signature first. `Write.prepare` lists it in `requirements`, and `Write.simulate` and
 *   `Write.estimateGas` check everything else.
 * - An address of your own stays the payment address after you sell the NFT, until the buyer changes it. The NFT's
 *   wallet goes to the buyer with the NFT.
 *
 * **Example** (Awakening an NFT that gets paid)
 *
 * ```ts
 * import { Identity, Payments, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, [
 *   Identity.register({ nft, fileUrl: "https://example.com/momo.json" }),
 *   Payments.set({ nft })
 * ])
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const set: (options: set.Options) => Write.Write<Receiver, set.ErrorType> = setting.set

/**
 * Types of `Payments.clear`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace clear {
  /**
   * Options for `Payments.clear`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /**
     * The agent to change, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * What planning `Payments.clear` fails with. Sending it adds `Write.Write.SendError`.
   *
   * @stability stable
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
 * Removes the agent's payment address.
 *
 * **Details**
 *
 * It calls `unsetAgentWallet` on the ERC-8217 adapter.
 *
 * **Example** (Stopping payments)
 *
 * ```ts
 * import { Payments, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Payments.clear({ nft }))
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const clear: (options: clear.Options) => Write.Write<void, clear.ErrorType> = clearing.clear

/**
 * Types of `Payments.get`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Payments.get` reads.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /**
     * The agent to read, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * Options for `Payments.get`.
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
   * What `Payments.get` fails with.
   *
   * @stability stable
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
 * Reads where the agent gets paid, or `null` when it has no payment address or the NFT has no agent.
 *
 * **Details**
 *
 * It reads `getAgentWallet` on the ERC-8217 adapter.
 *
 * **Gotchas**
 *
 * The holder chose this address. It can still be a former holder's: compare it with `NftWallet.getAddress` when it
 * matters.
 *
 * **Example** (Reading the payment address)
 *
 * ```ts
 * import { Payments } from "@awakened-fun/sdk"
 *
 * const address = await Payments.get(awakened, { nft })
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Address | null> =>
  run(reads.get(awakened, options), options)
