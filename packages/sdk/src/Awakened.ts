/**
 * The Awakened client: how each chain is reached, the contracts on it, and the wallet that signs. Every function takes
 * one.
 *
 * @stability stable
 * @since 0.1.0
 */
import type * as Inspectable from "effect/Inspectable"
import type * as Pipeable from "effect/Pipeable"
import * as Result from "effect/Result"
import type { Account, Address, BlockTag, Chain, Client as ViemBaseClient, EIP1193RequestFn, Transport } from "viem"

import type * as ConfigError from "./ConfigError.ts"
import type * as Deployments from "./Deployments.ts"
import type * as Indexer from "./Indexer.ts"
import * as internal from "./internal/awakened/awakened.ts"
import { version as packageVersion } from "./internal/version.ts"
import type * as Plan from "./Plan.ts"

const TypeId = "~@awakened-fun/sdk/Awakened" as const

/**
 * The Awakened client.
 *
 * **Details**
 *
 * An immutable value. Its per-chain viem clients are built on first use and shared by every function called with it,
 * so concurrent reads on one chain share a multicall.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Awakened extends Pipeable.Pipeable, Inspectable.Inspectable {
  readonly [TypeId]: typeof TypeId
  /** The main chain: where a write goes when nothing in it names a chain. An NFT always names its own. */
  readonly chain: { readonly id: number; readonly name: string }
  /** The contracts on each chain the client knows, by chain ID. */
  readonly deployments: Readonly<Record<number, Deployments.Deployment>>
  /** The default signer's address, or `undefined` without an account, or when the wallet is a getter. */
  readonly account: Address | undefined
  /** The settings the client was made with, defaults filled in. */
  readonly config: Awakened.Config
}

/**
 * Types of `Awakened.Awakened`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace Awakened {
  /**
   * Options for `Awakened.make`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    /** The main chain, such as `mainnet` from `viem/chains`: where a write goes when nothing in it names a chain. */
    readonly chain: Chain
    /**
     * Contracts by chain ID, for chains the SDK ships none for, such as a devnet, or instead of the built-in ones.
     *
     * @default the built-in deployments of Ethereum, Base, Robinhood Chain and Sepolia
     */
    readonly deployments?: Readonly<Record<number, Deployments.Deployment>> | undefined
    /**
     * RPC transports by chain ID, the main chain included: `{ [mainnet.id]: http(url), [base.id]: http(url) }`. Reuse a
     * viem client with `custom(client)`.
     *
     * @default each chain's public RPC (see `publicRpc`)
     */
    readonly transports?: Readonly<Record<number, Transport>> | undefined
    /**
     * Use a chain's public RPC when `transports` has none for it: `chain`'s own for the main chain, and a built-in one
     * for Ethereum, Base and Robinhood Chain. Sepolia has one when `chain` is a testnet too; otherwise it needs a transport,
     * so nobody passes a free NFT for a real one. Public RPCs are rate limited: pass `transports` in production.
     *
     * @default true
     */
    readonly publicRpc?: boolean | undefined
    /**
     * The wallet that signs on every chain, or a getter for a wallet that connects later. A getter receives the chain
     * the write is sent on.
     *
     * @default none: writes need a local `account`
     */
    readonly wallet?:
      | ViemClientLike
      | ((chainId: number) => ViemClientLike | undefined | Promise<ViemClientLike | undefined>)
      | undefined
    /**
     * The signer. A local account (`privateKeyToAccount(key)`) signs on any chain itself, through that chain's
     * transport. An address selects one of the wallet's accounts.
     *
     * @default the wallet's account
     */
    readonly account?: Account | Address | undefined
    /**
     * Ask `wallet` to switch chains before a write on another chain. With `false`, a wallet on another chain fails
     * the write with `WalletError` (`ChainMismatch`).
     *
     * @default true
     */
    readonly switchChain?: boolean | undefined
    /**
     * Polling interval of the viem clients the SDK builds, in milliseconds.
     *
     * @default viem's (4 seconds)
     */
    readonly pollingInterval?: number | undefined
    /**
     * How long the viem clients the SDK builds cache block numbers, in milliseconds.
     *
     * @default `pollingInterval`
     */
    readonly cacheTime?: number | undefined
    /**
     * Coalesce concurrent contract reads into multicall. `batchSize` is in calldata bytes, `wait` in milliseconds.
     *
     * @default { multicall: true }
     */
    readonly batch?: {
      readonly multicall?:
        | boolean
        | { readonly batchSize?: number | undefined; readonly wait?: number | undefined }
        | undefined
    } | undefined
    /**
     * The block tag reads use by default.
     *
     * @default "latest"
     */
    readonly blockTag?: BlockTag | undefined
    /**
     * Simulate writes before the wallet prompt.
     *
     * @default true
     */
    readonly simulate?: boolean | undefined
    /**
     * Where sent plans keep their progress.
     *
     * @default Plan.memoryStorage()
     */
    readonly storage?: Plan.Storage | undefined
    /**
     * Where the SDK looks up an NFT's agent, because no contract answers "which agent does this NFT have". The default asks
     * adapterscan.com, a public service of others, on Ethereum, Base, Robinhood Chain and Sepolia. With `null`, or on a chain the
     * indexer does not serve, the SDK reads the adapter's whole event history, which many public RPCs refuse. Pass
     * `null` on a local fork of a real chain too: the indexer knows nothing of what happens there.
     *
     * @default AdapterScan.make()
     */
    readonly indexer?: Indexer.Indexer | null | undefined
    /**
     * Where agent files on IPFS and Arweave are loaded from. The defaults are free services of others, which limit how often
     * you may ask and can end: set your own in production.
     *
     * @default https://ipfs.filebase.io and https://arweave.net
     */
    readonly gateways?: Gateways | undefined
    /**
     * Loads what others put on servers: agent files, tools, skills, and the gateways of ENS names. Anybody can write such a URL,
     * so on a server pass a `fetch` that refuses private addresses, after each redirect too.
     *
     * @default the platform's `fetch`
     */
    readonly fetch?: typeof globalThis.fetch | undefined
  }

  /**
   * HTTP gateways for agent files in decentralized storage. Each is an origin, such as `https://ipfs.filebase.io`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Gateways {
    /** For `ipfs://`, `ipns://` and bare CIDs. */
    readonly ipfs?: string | undefined
    /** For `ar://`. */
    readonly arweave?: string | undefined
  }

  /**
   * The settings a client was made with, defaults filled in.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Config {
    readonly batch: { readonly multicall: false | { readonly batchSize: number; readonly wait: number } }
    readonly blockTag: BlockTag
    readonly simulate: boolean
    readonly storage: Plan.Storage
    /** `undefined` when the client was made with `null`. */
    readonly indexer: Indexer.Indexer | undefined
    /** Gateway origins, without a trailing slash. */
    readonly gateways: { readonly [Protocol in keyof Gateways]-?: string }
    readonly fetch: typeof globalThis.fetch
  }

  /**
   * The block a read runs at: a number, or a tag. Without either, the client's `blockTag`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type BlockOptions =
    | { readonly blockNumber?: bigint | undefined; readonly blockTag?: undefined }
    | { readonly blockNumber?: undefined; readonly blockTag?: BlockTag | undefined }
}

/**
 * A viem client the SDK reads with. viem's base client type keeps type checking fast; any `PublicClient` or
 * `WalletClient` fits.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type ViemClient = ViemBaseClient<Transport, Chain | undefined>

/**
 * A viem client as the SDK's options take it: any `PublicClient`, `WalletClient` or `createClient` client.
 *
 * **Details**
 *
 * It leaves out viem's generic `extend` and typed `request`, so app code that creates a client inline does not make
 * the type checker infer viem's generics against them (about 120k type instantiations).
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type ViemClientLike =
  & Pick<
    ViemBaseClient<Transport, Chain | undefined, Account | undefined>,
    | "account"
    | "batch"
    | "cacheTime"
    | "ccipRead"
    | "chain"
    | "key"
    | "name"
    | "pollingInterval"
    | "transport"
    | "type"
    | "uid"
  >
  & { readonly request: EIP1193RequestFn }

/**
 * Checks whether a value is an Awakened client.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isAwakened: (u: unknown) => u is Awakened = internal.isAwakened

/**
 * Makes an Awakened client.
 *
 * **Details**
 *
 * - An NFT names its chain, and functions run there, whatever `chain` is. One client serves all of them.
 * - Each chain is read through `transports`, or its public RPC when `transports` has none for it (`publicRpc`).
 * - The contracts on Ethereum, Base, Robinhood Chain and Sepolia are built in; other chains need `deployments`.
 * - `wallet` signs on every chain, switching chains before a write. A local `account` signs on any chain itself.
 *
 * **Gotchas**
 *
 * - Throws `ConfigError` (`UnknownChain`) when `chain` has no built-in deployment and `deployments` has none for it.
 * - Throws `ConfigError` (`InvalidDeployment`) when a deployment is invalid, or listed under another chain's ID.
 * - Throws `ConfigError` (`ChainNotConfigured`) when `chain` has no transport and `publicRpc` is `false`.
 *
 * **Example** (Reading with public RPCs)
 *
 * ```ts import.meta.vitest
 * import { Awakened } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet })
 *
 * awakened.chain.id // => 1
 * awakened.config.blockTag // => "latest"
 * ```
 *
 * **Example** (Several chains, and a wallet that signs)
 *
 * ```ts
 * import { Awakened } from "@awakened-fun/sdk"
 * import { http } from "viem"
 * import { base, mainnet, robinhood } from "viem/chains"
 *
 * const awakened = Awakened.make({
 *   chain: mainnet,
 *   transports: { [mainnet.id]: http(url), [base.id]: http(url), [robinhood.id]: http(url) },
 *   wallet: walletClient
 * })
 * ```
 *
 * **Example** (A devnet)
 *
 * ```ts
 * import { Awakened, Deployments } from "@awakened-fun/sdk"
 * import { http } from "viem"
 * import { foundry } from "viem/chains"
 *
 * const awakened = Awakened.make({
 *   chain: foundry,
 *   transports: { [foundry.id]: http("http://127.0.0.1:8545") },
 *   deployments: { [foundry.id]: { name: "devnet", chainId: foundry.id, contracts: Deployments.ethereum.contracts } }
 * })
 * ```
 *
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export function make(options: Awakened.Options): Awakened {
  return Result.getOrThrow(internal.make(options))
}

/**
 * Types of `Awakened.make`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace make {
  /**
   * What `Awakened.make` throws.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type ErrorType = ConfigError.ConfigError
}

/**
 * Makes an Awakened client that reads, and signs when it has an account, through an existing viem client.
 *
 * **Details**
 *
 * The client's chain is the main chain. Other chains are reached as `Awakened.make` reaches them. A client with a local
 * account signs on those too, through each chain's transport.
 *
 * **Gotchas**
 *
 * - Throws `ConfigError` (`InvalidOption`) when the client has no `chain`.
 * - Throws `ConfigError` (`UnknownChain`, `InvalidDeployment`) as `Awakened.make` does.
 *
 * **Example** (From a viem client)
 *
 * ```ts import.meta.vitest
 * import { Awakened } from "@awakened-fun/sdk"
 * import { createPublicClient, http } from "viem"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.fromViem(createPublicClient({ chain: mainnet, transport: http() }))
 *
 * awakened.chain.id // => 1
 * ```
 *
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export function fromViem(client: ViemClientLike, options?: fromViem.Options): Awakened {
  return Result.getOrThrow(internal.fromViem(client, options))
}

/**
 * Types of `Awakened.fromViem`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace fromViem {
  /**
   * Options for `Awakened.fromViem`: those of `Awakened.make`, but the chain and wallet come from the client.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options extends Omit<Awakened.Options, "chain" | "wallet"> {}

  /**
   * What `Awakened.fromViem` throws.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type ErrorType = ConfigError.ConfigError
}

/**
 * The viem client the SDK reads a chain with, the main chain's by default: an escape hatch for calls the SDK does not
 * make.
 *
 * **Gotchas**
 *
 * - Throws `ConfigError` (`ChainNotConfigured`) when the SDK cannot reach the chain: no transport, and no public RPC.
 *
 * **Example** (Reading the block number)
 *
 * ```ts import.meta.vitest
 * import { Awakened } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const client = Awakened.viemClient(Awakened.make({ chain: mainnet }))
 *
 * client.chain?.id // => 1
 * ```
 *
 * @stability stable
 * @category getters
 * @since 0.1.0
 */
export function viemClient(awakened: Awakened, options?: viemClient.Options): ViemClient {
  return Result.getOrThrow(internal.clientOf(awakened, options?.chainId ?? awakened.chain.id))
}

/**
 * Types of `Awakened.viemClient`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace viemClient {
  /**
   * Options for `Awakened.viemClient`.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    /** The chain to read; the main chain when unset. */
    readonly chainId?: number | undefined
  }

  /**
   * What `Awakened.viemClient` throws.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export type ErrorType = ConfigError.ConfigError
}

/**
 * A key that changes when what a read's answer depends on changes: the main chain, the signer's account and the indexer.
 * Two clients with equal keys answer reads alike.
 *
 * **When to use**
 *
 * Use to cache read results per client, so a cache survives a new client object for the same chain and account and never
 * mixes two accounts' answers.
 *
 * **Details**
 *
 * - The key is `<chainId>:<account>:<indexer>`: the account lowercase, and the indexer's `key`. Each is empty when the
 *   client has none.
 * - It reads the account on each call. With a wallet getter, the account is the one of the wallet the getter returned
 *   last, so it follows a wallet that switches accounts from the next write on.
 *
 * **Example** (A key per account)
 *
 * ```ts import.meta.vitest
 * import { Awakened } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const account = "0x225f137127d9067788314bc7fcc1f36746a3c3B5"
 *
 * Awakened.cacheKey(Awakened.make({ chain: mainnet })) // => "1::adapterscan:default"
 * Awakened.cacheKey(Awakened.make({ chain: mainnet, account })) // => "1:0x225f137127d9067788314bc7fcc1f36746a3c3b5:adapterscan:default"
 * ```
 *
 * @stability stable
 * @category getters
 * @since 0.1.0
 */
export const cacheKey: (awakened: Awakened) => string = internal.cacheKey

/**
 * The version of `@awakened-fun/sdk` that is running.
 *
 * **Example** (Reading the version)
 *
 * ```ts import.meta.vitest
 * import { Awakened } from "@awakened-fun/sdk"
 *
 * typeof Awakened.version // => "string"
 * ```
 *
 * @stability stable
 * @category constants
 * @since 0.1.0
 */
export const version: string = packageVersion
