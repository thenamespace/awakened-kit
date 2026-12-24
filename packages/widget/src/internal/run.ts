import * as Cause from "effect/Cause"
import * as Effect from "effect/Effect"
import * as Exit from "effect/Exit"

/**
 * The one place the widget turns an effect into a promise: an aborted signal rejects with `signal.reason`, and a failure rejects
 * with the error itself.
 *
 * @internal
 */
export const run = <A, E>(
  effect: Effect.Effect<A, E>,
  { signal }: { readonly signal?: AbortSignal | undefined }
): Promise<A> => {
  if (signal?.aborted) return Promise.reject(signal.reason)

  return Effect.runPromiseExit(effect, signal === undefined ? undefined : { signal }).then((exit) => {
    if (Exit.isSuccess(exit)) return exit.value
    if (signal?.aborted && Cause.hasInterrupts(exit.cause)) throw signal.reason

    throw Cause.squash(exit.cause)
  })
}
