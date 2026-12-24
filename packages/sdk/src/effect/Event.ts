/**
 * What happens to agents, read from the chain, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Stream from "effect/Stream"

import type * as Root from "../Event.ts"
import { get as readEvents } from "../internal/event/get.ts"
import { batches } from "../internal/event/watch.ts"
import { Awakened } from "./Awakened.ts"

/**
 * What happened; see `Event.Type` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Type = Root.Type

/**
 * Where an event happened; see `Event.Place` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Place = Root.Place

/**
 * What the events of the adapter have in common; see `Event.AgentPlace` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type AgentPlace = Root.AgentPlace

/**
 * An NFT got an agent; see `Event.Registered` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Registered = Root.Registered

/**
 * The agent points to another file; see `Event.FileChanged` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type FileChanged = Root.FileChanged

/**
 * The agent is paid at another address; see `Event.PaymentsSet` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type PaymentsSet = Root.PaymentsSet

/**
 * The agent has no payment address any more; see `Event.PaymentsCleared` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type PaymentsCleared = Root.PaymentsCleared

/**
 * A value stored on the agent changed; see `Event.MetadataChanged` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type MetadataChanged = Root.MetadataChanged

/**
 * The NFT has another holder; see `Event.HolderChanged` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type HolderChanged = Root.HolderChanged

/**
 * One event; see `Event.Event` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Event = Root.Event

/**
 * Whose events; see `Event.Where` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Where = Root.Where

/**
 * Types of `Event.get`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace get {
  /**
   * What `Event.get` fails with; see `Event.get.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.get.ErrorType
}

/**
 * Reads the events of a block range, in the order they happened; see `Event.get` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const get = (
  options: Root.get.Parameters
): Effect.Effect<ReadonlyArray<Root.Event>, get.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => readEvents(awakened, options))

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
  export type Options = Root.Where & {
    /**
     * The first block to read, to go on where another watch stopped.
     *
     * @default the next block
     */
    readonly fromBlock?: bigint | undefined
    /**
     * How many blocks have to follow an event's before it counts.
     *
     * @default 2
     */
    readonly confirmations?: number | undefined
    /**
     * The time between polls.
     *
     * @default the client's `pollingInterval`
     */
    readonly pollingInterval?: Duration.Input | undefined
  }

  /**
   * What `Event.watch` fails with; see `Event.watch.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.watch.ErrorType
}

/**
 * New events as blocks arrive, one element per event; see `Event.watch` in the Promise API.
 *
 * **Gotchas**
 *
 * The first failed poll fails the stream, and a stream that starts again reads from the next block. So that no event is
 * lost, start it again with `fromBlock` set to the block after the last event's.
 *
 * **Example** (Waiting for the next holder)
 *
 * ```ts
 * import { Event } from "@awakened-fun/sdk/effect"
 * import { Stream } from "effect"
 *
 * const program = Event.watch({ nft, types: ["holder-changed"] }).pipe(Stream.take(1), Stream.runCollect)
 * ```
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const watch = (options: watch.Options): Stream.Stream<Root.Event, watch.ErrorType, Awakened> =>
  Stream.unwrap(Effect.map(Awakened, (awakened) => Stream.flattenIterable(batches(awakened, options))))
