import * as Effect from "effect/Effect"

import * as PlanError from "../../PlanError.ts"

// Plans this copy of the package is sending.
const held = new Set<string>()

// The browser's lock, which its other tabs see too, as the function that gives it back. `undefined` when somebody else has it.
const lockInBrowser = (id: string): Promise<(() => Promise<void>) | undefined> => {
  const unlocked = () => Promise.resolve()
  const locks = globalThis.navigator?.locks as LockManager | undefined
  if (locks === undefined) return Promise.resolve(unlocked)

  return new Promise((resolve) => {
    const request: Promise<void> = locks.request(
      `@awakened-fun/sdk/plan/${id}`,
      { ifAvailable: true },
      (lock) => {
        if (lock === null) return resolve(undefined)

        return new Promise<void>((end) =>
          resolve(() => {
            end()

            // The browser frees the name a little later, and the next send can come at once.
            return request
          })
        )
      }
      // A page without an origin of its own has no locks.
    ).catch(() => resolve(unlocked))
  })
}

/**
 * Runs `effect` while nobody else holds `name`: not this process, and in a browser no other tab. Fails with
 * `PlanInProgress` when somebody does. The name is a plan's ID, since two sends of one plan would each send the steps that
 * are left, or something that must not happen twice.
 *
 * @internal
 */
export const withPlanLock = <A, E, R>(
  name: string,
  context: { readonly operation: string; readonly planId: string },
  effect: Effect.Effect<A, E, R>
): Effect.Effect<A, E | PlanError.PlanError, R> =>
  Effect.acquireUseRelease(
    Effect.gen(function*() {
      const busy = new PlanError.PlanError({ reason: new PlanError.PlanInProgress({}), ...context })
      if (held.has(name)) return yield* busy
      held.add(name)
      const release = yield* Effect.promise(() => lockInBrowser(name))
      if (release === undefined) {
        held.delete(name)

        return yield* busy
      }

      return release
    }),
    () => effect,
    (release) => Effect.promise(() => release()).pipe(Effect.ensuring(Effect.sync(() => held.delete(name))))
  )
