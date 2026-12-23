/**
 * The agent's onchain identity: an ERC-8004 agent, bound to the NFT by the ERC-8217 adapter.
 *
 * **Details**
 *
 * - Registering gives the NFT an agent ID. The link is permanent: the agent moves with the NFT when it is sold, and
 *   nobody can remove it.
 * - Whoever holds the NFT manages its agent. For ERC-1155 and ERC-6909, that is anybody who holds one of the token.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import * as reads from "./internal/identity/get.ts"
import * as registering from "./internal/identity/register.ts"
import * as updating from "./internal/identity/setFileUrl.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * The identity of an NFT's agent.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Identity {
  /** The agent's number in the ERC-8004 registry of the NFT's chain. */
  readonly agentId: bigint
  /** The hash that names the link between the NFT and its agent (ERC-8217). It is the same before and after registering. */
  readonly ubid: Hex
  /** Where the agent's file is, as `AgentFile.get` loads it. Whoever holds the NFT chose it. */
  readonly fileUrl: string
  /** Older agents of the same NFT, newest first. The newest one counts, and the others cannot be removed. */
  readonly otherAgentIds: ReadonlyArray<bigint>
}

/**
 * What `Identity.register` returns.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Registered {
  readonly agentId: bigint
  readonly ubid: Hex
}

/**
 * Types of `Identity.register`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace register {
  /**
   * Options for `Identity.register`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** Where the agent's file is: a URL, or the file itself from `AgentFile.toDataUrl`. */
    readonly fileUrl: string
    /**
     * The NFT's token standard.
     *
     * @default what the contract says it is (ERC-165)
     */
    readonly standard?: Nft.Standard | undefined
  }

  /**
   * What planning `Identity.register` fails with. Sending it adds `Write.Write.SendError`.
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
 * Gives an NFT an agent.
 *
 * **Details**
 *
 * - It calls `register` on the ERC-8217 adapter, which registers the agent in the ERC-8004 identity registry.
 * - The write returns the agent's ID, read from the transaction.
 * - Before anything is sent, it looks for an agent the NFT already has. One found fails with `AgentError`
 *   (`AlreadyRegistered`), and a lookup that fails stops the write.
 * - It fails with `AgentError` (`NotHolder`) when the sender does not hold the NFT and is no delegate, and with
 *   `TokenNotSupported` for a contract that is no NFT.
 *
 * **Gotchas**
 *
 * - The link is permanent. Nobody can remove an agent, or give it to another NFT.
 * - Give the client an `indexer`. Without one the lookup reads the adapter's whole history, which many public RPCs
 *   refuse.
 * - The agent has no payment address yet. `Payments.set` sets it.
 * - The file cannot name the agent's ID yet. Add it later: on your server, or with `Identity.setFileUrl`.
 *
 * **Example** (Giving an NFT an agent)
 *
 * ```ts
 * import { AdapterScan, Awakened, Identity, Write } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet, wallet: walletClient, indexer: AdapterScan.make() })
 * const nft = { chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const
 *
 * const { value } = await Write.send(awakened, Identity.register({ nft, fileUrl: "https://example.com/momo.json" }))
 * value.agentId
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const register: (options: register.Options) => Write.Write<Registered, register.ErrorType> = registering.register

/**
 * Types of `Identity.setFileUrl`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace setFileUrl {
  /**
   * Options for `Identity.setFileUrl`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly nft: Nft.Nft
    /** Where the agent's file is now: a URL, or the file itself from `AgentFile.toDataUrl`. */
    readonly fileUrl: string
    /**
     * The agent to change, when you know it: it saves the lookup.
     *
     * @default the NFT's newest agent
     */
    readonly agentId?: bigint | undefined
  }

  /**
   * What planning `Identity.setFileUrl` fails with. Sending it adds `Write.Write.SendError`.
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
 * Points the agent at another file.
 *
 * **Details**
 *
 * It calls `setAgentURI` on the ERC-8217 adapter.
 *
 * It fails with `AgentError` (`NotRegistered`) for an NFT without an agent, and `NotHolder` when the sender may not
 * change it.
 *
 * **Example** (Changing the file)
 *
 * ```ts
 * import { Identity, Write } from "@awakened-fun/sdk"
 *
 * await Write.send(awakened, Identity.setFileUrl({ nft, fileUrl: "https://example.com/momo-2.json" }))
 * ```
 *
 * @stability unstable
 * @category writing
 * @since 0.1.0
 */
export const setFileUrl: (options: setFileUrl.Options) => Write.Write<void, setFileUrl.ErrorType> = updating.setFileUrl

/**
 * Types of `Identity.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Identity.get` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
  }

  /**
   * Options for `Identity.get`.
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
   * What `Identity.get` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType =
    | ChainError.ChainError
    | ConfigError.ConfigError
    | IndexerError.IndexerError
    | InputError.InputError
}

/**
 * Reads the identity of an NFT's agent, or `null` when the NFT has none.
 *
 * **Details**
 *
 * - It reads `bindingOf` and `tokenURI` on the ERC-8217 adapter.
 * - `null` means that the chain was asked and there is no agent. A lookup that fails rejects.
 * - Every agent an indexer names is confirmed on the adapter first.
 * - An NFT registered several times has its newest agent as `agentId`.
 *
 * **Example** (Reading an identity)
 *
 * ```ts
 * import { AdapterScan, Awakened, Identity } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet, indexer: AdapterScan.make() })
 * const nft = { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n } as const
 *
 * const identity = await Identity.get(awakened, { nft })
 * identity?.agentId // 57013n
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Identity | null> =>
  run(reads.get(awakened, options), options)
