/**
 * The agent's onchain identity: an ERC-8004 agent, bound to the NFT by the ERC-8217 adapter.
 *
 * **Details**
 *
 * - Registering gives the NFT an agent ID. The link is permanent: the agent moves with the NFT when it is sold, and
 *   nobody can remove it.
 * - Whoever holds the NFT manages its agent. For ERC-1155 and ERC-6909, that is anybody who holds one of the token.
 *
 * @stability stable
 * @since 0.1.0
 */
import type { Hex } from "viem"

import type * as AgentError from "./AgentError.ts"
import type * as AgentFile from "./AgentFile.ts"
import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import { fromPromise } from "./internal/identity/fileUrl.ts"
import * as reads from "./internal/identity/get.ts"
import * as registering from "./internal/identity/register.ts"
import * as updating from "./internal/identity/setFileUrl.ts"
import { run } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"
import type * as Write from "./Write.ts"

/**
 * The identity of an NFT's agent.
 *
 * @stability stable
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
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Registered {
  readonly agentId: bigint
  readonly ubid: Hex
}

/**
 * Puts an agent's file on a server or IPFS, and answers with its URL.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Upload = (file: AgentFile.AgentFile, options: { readonly signal: AbortSignal }) => Promise<string>

/**
 * Types of `Identity.register`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace register {
  /**
   * The NFT `Identity.register` gives an agent.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
    /**
     * The NFT's token standard.
     *
     * @default what the contract says it is (ERC-165)
     */
    readonly standard?: Nft.Standard | undefined
  }

  /**
   * The agent's file, or where it is.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type File =
    | {
      /** The file, such as one from `AgentFile.make`. It is stored onchain, unless `upload` puts it elsewhere. */
      readonly file: AgentFile.AgentFile
      /**
       * Puts the file on your server or IPFS. It runs once, after the checks of the NFT, when the write is planned: by
       * `Write.prepare`, `Write.simulate` or `Write.send`.
       */
      readonly upload?: Upload | undefined
      readonly fileUrl?: undefined
    }
    | {
      /** Where the file is already. */
      readonly fileUrl: string
      readonly file?: undefined
      readonly upload?: undefined
    }

  /**
   * Options for `Identity.register`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type Options = Parameters & File

  /**
   * What planning `Identity.register` fails with. Sending it adds `Write.Write.SendError`.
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
 * Gives an NFT an agent.
 *
 * **Details**
 *
 * - It calls `register` on the ERC-8217 adapter, which registers the agent in the ERC-8004 identity registry.
 * - The write returns the agent's ID, read from the transaction.
 * - `file` stores the file onchain, so the agent needs no server. Every byte costs gas: a picture belongs at a URL.
 *   `upload` puts it on your server or IPFS instead, and `fileUrl` is for one that is there already.
 * - Before anything is sent, it looks for an agent the NFT already has. One found fails with `AgentError`
 *   (`AlreadyRegistered`), and a lookup that fails stops the write.
 * - It fails with `AgentError` (`NotHolder`) when the sender does not hold the NFT and is no delegate, and with
 *   `TokenNotSupported` for a contract that is no NFT.
 *
 * **Gotchas**
 *
 * - The link is permanent. Nobody can remove an agent, or give it to another NFT.
 * - The contract does not refuse a second agent, so the SDK does. It cannot see a transaction that another device sends at
 *   the same moment.
 * - A client with `indexer: null` reads the adapter's whole history for the lookup, which many public RPCs refuse.
 * - The agent has no payment address yet. `Payments.set` sets it.
 * - The file cannot name the agent's ID yet. Add it later: on your server, or with `Identity.setFileUrl`.
 *
 * **Example** (Giving an NFT an agent)
 *
 * ```ts
 * import { AgentFile, Awakened, Identity, Write } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet, wallet: walletClient })
 * const nft = { chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const
 * const file = AgentFile.make({ name: "Momo", description: "Naps a lot.", image: "https://example.com/momo.png" })
 *
 * const { value } = await Write.send(awakened, Identity.register({ nft, file }))
 * value.agentId
 * ```
 *
 * **Example** (Keeping the file on your server)
 *
 * ```ts
 * import { Identity } from "@awakened-fun/sdk"
 *
 * const upload: Identity.Upload = async (file, { signal }) => {
 *   const response = await fetch("/api/agent-files", { method: "POST", body: JSON.stringify(file), signal })
 *   if (!response.ok) throw new Error(`The upload failed with ${response.status}`)
 *
 *   return await response.text()
 * }
 *
 * const register = Identity.register({ nft, file, upload })
 * ```
 *
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const register = (options: register.Options): Write.Write<Registered, register.ErrorType> =>
  registering.register(
    options.upload === undefined
      ? { ...options, upload: undefined }
      : {
        ...options,
        upload: fromPromise(options.upload, { operation: "Identity.register", chainId: options.nft.chainId })
      }
  )

/**
 * Types of `Identity.setFileUrl`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace setFileUrl {
  /**
   * Options for `Identity.setFileUrl`.
   *
   * @stability stable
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
 * @stability stable
 * @category writing
 * @since 0.1.0
 */
export const setFileUrl: (options: setFileUrl.Options) => Write.Write<void, setFileUrl.ErrorType> = updating.setFileUrl

/**
 * Types of `Identity.get`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Identity.get` reads.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Parameters {
    readonly nft: Nft.Nft
  }

  /**
   * Options for `Identity.get`.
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
   * What `Identity.get` fails with.
   *
   * @stability stable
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
 * import { Awakened, Identity } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet })
 * const nft = { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n } as const
 *
 * const identity = await Identity.get(awakened, { nft })
 * identity?.agentId // 57013n
 * ```
 *
 * @stability stable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<Identity | null> =>
  run(reads.get(awakened, options), options)
