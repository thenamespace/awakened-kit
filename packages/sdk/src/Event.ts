/**
 * What happens to agents, read from the chain: past events with `get`, and new ones as they come with `watch`.
 *
 * **Details**
 *
 * Every event has two names. `type` is the SDK's, in words. `event` is the contract's own, such as `AgentURISet`, and says
 * which `args` it has.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import type { Address, Hex } from "viem"

import type * as Awakened from "./Awakened.ts"
import type * as ChainError from "./ChainError.ts"
import type * as ConfigError from "./ConfigError.ts"
import type * as IndexerError from "./IndexerError.ts"
import type * as InputError from "./InputError.ts"
import { get as readEvents } from "./internal/event/get.ts"
import { batches } from "./internal/event/watch.ts"
import { run, subscribe } from "./internal/run.ts"
import type * as Nft from "./Nft.ts"

/**
 * What happened.
 *
 * **Details**
 *
 * - `"registered"`: an NFT got an agent.
 * - `"file_changed"`: the agent points to another file. The file it was registered with has no event of its own.
 * - `"payments_changed"`: the agent is paid somewhere else, or nowhere any more.
 * - `"metadata_changed"`: a value stored on the agent changed.
 * - `"holder_changed"`: the NFT has another holder, who manages the agent now.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Type = "registered" | "file_changed" | "payments_changed" | "metadata_changed" | "holder_changed"

/**
 * Where an event happened.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Place {
  readonly chainId: number
  /** The contract that emitted it. */
  readonly contract: Address
  readonly blockNumber: bigint
  readonly transactionHash: Hex
  readonly logIndex: number
}

/**
 * What the events of the ERC-8217 adapter have in common.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface AgentPlace extends Place {
  readonly agentId: bigint
  /** The agent's NFT, or `null` for an agent of an account or of a whole contract. */
  readonly nft: Nft.Nft | null
}

/**
 * An NFT got an agent.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Registered extends AgentPlace {
  readonly type: "registered"
  readonly event: "AgentBound"
  readonly args: {
    readonly agentId: bigint
    /** The adapter's number of the standard: 0 for ERC-721, 1 for ERC-1155, 2 for ERC-6909. */
    readonly standard: number
    readonly boundAddress: Address
    readonly tokenId: bigint
    readonly registeredBy: Address
  }
}

/**
 * The agent points to another file (`Identity.setFileUrl`).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface FileChanged extends AgentPlace {
  readonly type: "file_changed"
  readonly event: "AgentURISet"
  readonly args: {
    readonly agentId: bigint
    readonly newURI: string
    readonly updatedBy: Address
  }
}

/**
 * The agent is paid at another address (`Payments.set`).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface PaymentsSet extends AgentPlace {
  readonly type: "payments_changed"
  readonly event: "AgentWalletSet"
  readonly args: {
    readonly agentId: bigint
    readonly newWallet: Address
    readonly updatedBy: Address
  }
}

/**
 * The agent has no payment address any more (`Payments.clear`).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface PaymentsCleared extends AgentPlace {
  readonly type: "payments_changed"
  readonly event: "AgentWalletUnset"
  readonly args: {
    readonly agentId: bigint
    readonly updatedBy: Address
  }
}

/**
 * A value stored on the agent changed (`Metadata.set`).
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface MetadataChanged extends AgentPlace {
  readonly type: "metadata_changed"
  readonly event: "MetadataSet"
  readonly args: {
    readonly agentId: bigint
    readonly metadataKey: string
    /** The new value's bytes, `0x` when it was removed. */
    readonly metadataValue: Hex
    readonly updatedBy: Address
  }
}

/**
 * The NFT has another holder.
 *
 * **Details**
 *
 * The NFT's contract emits it and knows nothing of agents, so `agentId` is `null`. For a collection it comes for every
 * NFT, with an agent or without.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface HolderChanged extends Place {
  readonly type: "holder_changed"
  readonly event: "Transfer"
  readonly nft: Nft.Nft
  readonly agentId: null
  readonly args: {
    readonly from: Address
    readonly to: Address
    readonly tokenId: bigint
  }
}

/**
 * One event. Both `type` and `event` tell the kinds apart, and TypeScript knows the `args` then.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Event = Registered | FileChanged | PaymentsSet | PaymentsCleared | MetadataChanged | HolderChanged

/**
 * Whose events: one NFT's, those of a collection, or those of every agent on a chain.
 *
 * **Details**
 *
 * - For a chain there is no `"holder_changed"`: it would be every NFT on it.
 * - There is none for ERC-1155 and ERC-6909 tokens either. Many can hold one, so it has no holder to change.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Where =
  | {
    readonly nft: Nft.Nft
    readonly collection?: undefined
    readonly chainId?: undefined
    /** Only events of these types. */
    readonly types?: ReadonlyArray<Type> | undefined
  }
  | {
    readonly collection: { readonly chainId: number; readonly address: Address }
    readonly nft?: undefined
    readonly chainId?: undefined
    /** Only events of these types. */
    readonly types?: ReadonlyArray<Type> | undefined
  }
  | {
    readonly chainId: number
    readonly nft?: undefined
    readonly collection?: undefined
    /** Only events of these types. */
    readonly types?: ReadonlyArray<Exclude<Type, "holder_changed">> | undefined
  }

/**
 * Types of `Event.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Event.get` reads.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Parameters = Where & {
    /** The first block, included. */
    readonly fromBlock: bigint
    /**
     * The last block, included.
     *
     * @default the latest block
     */
    readonly toBlock?: bigint | undefined
    /**
     * The most `eth_getLogs` requests to send.
     *
     * @default 500
     */
    readonly maxRequests?: number | undefined
  }

  /**
   * Options for `Event.get`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Parameters & {
    /** Aborts the read: it rejects with `signal.reason` and stops its requests. */
    readonly signal?: AbortSignal | undefined
  }

  /**
   * What `Event.get` fails with.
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
 * Reads the events of a block range, in the order they happened.
 *
 * **Details**
 *
 * - It reads the logs of the ERC-8217 adapter, and the ERC-721 `Transfer`s of the NFT's contract.
 * - Ranges the RPC provider rejects are split in half. Past `maxRequests` requests it rejects with `ChainError`
 *   (`LogRangeTooLarge`) instead of sending more.
 * - For an NFT, the client's indexer says which agents it has. With `indexer: null` the adapter's whole history does, which many
 *   public RPCs refuse.
 *
 * **Example** (Reading who held an NFT)
 *
 * ```ts
 * import { Event } from "@awakened-fun/sdk"
 *
 * const events = await Event.get(awakened, { nft, fromBlock: 26_000_000n, types: ["holder_changed"] })
 * const holders = events.map((event) => event.event === "Transfer" ? event.args.to : null)
 * ```
 *
 * @see watch
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (awakened: Awakened.Awakened, options: get.Options): Promise<ReadonlyArray<Event>> =>
  run(readEvents(awakened, options), options)

/**
 * Types of `Event.watch`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace watch {
  /**
   * Options for `Event.watch`.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export type Options = Where & {
    /**
     * The first block to read, to go on where another watch stopped.
     *
     * @default the next block
     */
    readonly fromBlock?: bigint | undefined
    /**
     * How many blocks have to follow an event's before it counts. With 0, a block the chain drops again can show an event
     * that never happened.
     *
     * @default 2
     */
    readonly confirmations?: number | undefined
    /**
     * Milliseconds between polls.
     *
     * @default the client's `pollingInterval`
     */
    readonly pollingInterval?: number | undefined
    /** Called with the new events of each poll that found any, in the order they happened. */
    readonly onEvents: (events: ReadonlyArray<Event>) => void
    /** Called with each failure. Without it, failures are dropped. */
    readonly onError?: ((error: ErrorType) => void) | undefined
  }

  /**
   * What `Event.watch` fails with.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = get.ErrorType
}

/**
 * Calls `onEvents` with new events as blocks arrive, and returns the function that stops watching.
 *
 * **Details**
 *
 * - It polls the latest block every `pollingInterval`, and reads the blocks after the last poll as `Event.get` does. Polls
 *   never overlap.
 * - A failed poll goes to `onError`, and the same blocks are read again at the next poll, so no event is lost. An invalid
 *   argument, or an error `onEvents` throws, stops the watch and goes to `onError`.
 * - It follows agents the NFT or the collection gets while it watches.
 *
 * **Example** (Following an agent)
 *
 * ```ts
 * import { Event } from "@awakened-fun/sdk"
 *
 * const unwatch = Event.watch(awakened, {
 *   nft,
 *   onEvents: (events) => {
 *     for (const event of events) {
 *       if (event.type === "holder_changed") console.log("sold to", event.args.to)
 *       if (event.event === "AgentURISet") console.log("new file", event.args.newURI)
 *     }
 *   },
 *   onError: (error) => console.error(error.message)
 * })
 * unwatch()
 * ```
 *
 * @see get for events that already happened
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const watch = (awakened: Awakened.Awakened, options: watch.Options): () => void => {
  const onError = (error: unknown) => options.onError?.(error as watch.ErrorType)
  const stream = batches(awakened, {
    ...options,
    pollingInterval: options.pollingInterval === undefined ? undefined : Duration.millis(options.pollingInterval),
    onPollError: (error) => Effect.sync(() => onError(error))
  })

  return subscribe(stream, { onItem: options.onEvents, onError })
}
