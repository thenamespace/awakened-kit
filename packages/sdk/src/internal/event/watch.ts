import * as Duration from "effect/Duration"
import * as Effect from "effect/Effect"
import * as Schedule from "effect/Schedule"
import * as Stream from "effect/Stream"

import type * as Awakened from "../../Awakened.ts"
import type * as Event from "../../Event.ts"
import * as InputError from "../../InputError.ts"
import { latestBlock } from "../rpc/block.ts"
import { defaultMaxRequests } from "./get.ts"
import { makeScanner } from "./scan.ts"
import { openSource, readEvents, scopeOf, type Source } from "./sources.ts"

/**
 * The new events of a scope, one batch per poll that found any. Each poll reads the blocks after the last one's, up to
 * `confirmations` behind the head. Polls run one at a time, `pollingInterval` apart; without `fromBlock` the first only
 * marks where the watch starts.
 *
 * With `onPollError`, a failed poll is reported to it and polled again after the interval, from the same block; without
 * it, the first failure ends the stream. An invalid argument always ends it, before any poll.
 *
 * @internal
 */
export const batches = (
  awakened: Awakened.Awakened,
  options: Event.Where & {
    readonly types?: ReadonlyArray<Event.Type> | undefined
    readonly fromBlock?: bigint | undefined
    readonly confirmations?: number | undefined
    readonly pollingInterval?: Duration.Input | undefined
    readonly onPollError?: ((error: Event.watch.ErrorType) => Effect.Effect<void>) | undefined
  }
): Stream.Stream<ReadonlyArray<Event.Event>, Event.watch.ErrorType> =>
  Stream.unwrap(Effect.gen(function*() {
    const context = { operation: "Event.watch" }
    const { confirmations = 2, fromBlock, onPollError } = options
    if (!Number.isSafeInteger(confirmations) || confirmations < 0) {
      return yield* new InputError.InputError({
        reason: new InputError.InvalidArgument({
          argument: "confirmations",
          input: confirmations,
          detail: "it is a whole number of blocks"
        }),
        ...context
      })
    }
    const scope = yield* scopeOf(awakened, options, context)
    const { reader } = scope
    const spaced = Schedule.spaced(options.pollingInterval ?? Duration.millis(reader.client.pollingInterval))
    // Kept outside the polling stream, so a retried poll reads from where the failed one would have.
    let source: Source | undefined
    let last = fromBlock === undefined ? undefined : fromBlock - BigInt(1)

    const poll = Effect.gen(function*() {
      const head = (yield* latestBlock(reader)) - BigInt(confirmations)
      if (last === undefined || head <= last) {
        last ??= head

        return []
      }

      source ??= yield* openSource(scope, options.types)
      const events = yield* readEvents(source, makeScanner(reader, defaultMaxRequests), {
        fromBlock: last < BigInt(0) ? BigInt(0) : last + BigInt(1),
        toBlock: head
      })
      last = head

      return events
    })
    const polls = Stream.fromEffectSchedule(poll, spaced)

    return Stream.filter(
      onPollError === undefined ? polls : polls.pipe(Stream.tapError(onPollError), Stream.retry(spaced)),
      (events) => events.length > 0
    )
  }))
