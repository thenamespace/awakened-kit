import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"
import * as Stream from "effect/Stream"

import { withCaller } from "./errors/awakenedError.ts"
import { isForeign } from "./errors/foreign.ts"
import { fromViem } from "./errors/fromViem.ts"

/**
 * The options every Promise function accepts besides its own.
 *
 * @internal
 */
export interface RunOptions {
  /** Aborts the call: it rejects with `signal.reason` and stops its RPC requests. */
  readonly signal?: AbortSignal | undefined
}

// A typed failure is the same error instance the Effect API fails with. A defect (a bug) is what was thrown, except a
// viem or ox error that escaped translation, which is the Awakened error it stands for.
const failureOf = (cause: Cause.Cause<unknown>): unknown => {
  const failure = Cause.squash(cause)

  return !Cause.hasFails(cause) && isForeign(failure) ? fromViem(failure, {}) : failure
}

// Where the app called `run`, `iterate` or `subscribe`, without that function's own frame where the engine can leave it out.
const callerOf = (callee: (...args: never) => unknown): Error => {
  const caller = new Error()
  const { captureStackTrace } = Error as { captureStackTrace?: (error: Error, callee: unknown) => void }
  captureStackTrace?.(caller, callee)

  return caller
}

// The one place the Promise API runs effects. Every Promise function goes through it, so they share one contract: an
// aborted signal rejects with `signal.reason`, and any other failure rejects with `failureOf` the cause.
/** @internal */
export const run = <A, E>(effect: Effect.Effect<A, E>, options?: RunOptions): Promise<A> => {
  const signal = options?.signal
  if (signal?.aborted) return Promise.reject(signal.reason)
  const caller = callerOf(run)

  return Effect.runPromiseExit(effect, signal === undefined ? undefined : { signal }).then((exit) => {
    if (Exit.isSuccess(exit)) return exit.value
    if (signal?.aborted && Cause.hasInterrupts(exit.cause)) throw signal.reason

    throw withCaller(failureOf(exit.cause), caller)
  })
}

/**
 * A stream for the Promise API: each loop over it runs the stream, and rejects with the same error the Effect API fails
 * with. Leaving the loop stops it.
 *
 * @internal
 */
export const iterate = <A, E>(stream: Stream.Stream<A, E>): AsyncIterable<A> => {
  const caller = callerOf(iterate)

  return Stream.toAsyncIterable(Stream.mapError(stream, (error) => withCaller(error, caller)))
}

/**
 * Runs a stream in the background, calling `onItem` with each element, and returns the function that stops it. A
 * failure ends the stream and goes to `onError`, as `run` would reject with it; stopping it calls neither.
 *
 * @internal
 */
export const subscribe = <A, E>(
  stream: Stream.Stream<A, E>,
  options: { readonly onItem: (item: A) => void; readonly onError: (error: unknown) => void }
): () => void => {
  const caller = callerOf(subscribe)
  const interrupt = Effect.runCallback(Stream.runForEach(stream, (item) => Effect.sync(() => options.onItem(item))), {
    onExit: (exit) => {
      if (Exit.isFailure(exit) && !Cause.hasInterruptsOnly(exit.cause)) {
        options.onError(withCaller(failureOf(exit.cause), caller))
      }
    }
  })

  return () => interrupt()
}
