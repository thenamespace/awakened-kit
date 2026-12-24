import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { type Address, type Hex, isAddressEqual, isHash } from "viem"
import { getTransaction } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import * as InputError from "../../InputError.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { clientOf } from "../awakened/awakened.ts"
import { findCause, isNamed } from "../errors/foreign.ts"
import { fromRead } from "../errors/fromViem.ts"
import { forget } from "./recorded.ts"

const storageFailed = (operation: string, id: string | undefined, cause: unknown) =>
  new PlanError.PlanError({
    reason: new PlanError.PlanNotFound({ id: id ?? "", detail: "the plan storage failed", cause }),
    operation
  })

/**
 * The saved progress of plan `id`, or `PlanNotFound`.
 *
 * @internal
 */
export const getProgress = (
  awakened: Awakened.Awakened,
  id: string,
  operation: string
): Effect.Effect<Plan.Progress, PlanError.PlanError> =>
  Effect.tryPromise({
    try: () => awakened.config.storage.get(id),
    catch: (cause) => storageFailed(operation, id, cause)
  }).pipe(
    Effect.flatMap((saved) =>
      saved === undefined
        ? Effect.fail(new PlanError.PlanError({ reason: new PlanError.PlanNotFound({ id }), operation }))
        : Effect.succeed(saved)
    ),
    Effect.withSpan("Write.getProgress")
  )

/**
 * Every saved progress, newest first, of `account`'s plans and in `status` when given.
 *
 * @internal
 */
export const listProgress = (
  awakened: Awakened.Awakened,
  options: { readonly account?: Address | undefined; readonly status?: Plan.Progress["status"] | undefined }
): Effect.Effect<ReadonlyArray<Plan.Progress>, PlanError.PlanError> =>
  Effect.tryPromise({
    try: () => awakened.config.storage.list(),
    catch: (cause) => storageFailed("Write.listProgress", undefined, cause)
  }).pipe(
    Effect.map((saved) =>
      saved
        .filter(({ plan, status }) =>
          (options.status === undefined || status === options.status)
          && (options.account === undefined ||
            (plan.account !== undefined && isAddressEqual(plan.account, options.account)))
        )
        .sort((a, b) => b.updatedAt - a.updatedAt)
    ),
    Effect.withSpan("Write.listProgress")
  )

const isSameHex = (a: Hex, b: Hex): boolean => a.toLowerCase() === b.toLowerCase()

// Whether a transaction's data has a call inside: a batch writes each call's contract and data out in full.
const carries = (input: Hex, { data, to }: Plan.Call): boolean =>
  [to, data].every((part) => input.toLowerCase().includes(part.slice(2).toLowerCase()))

/**
 * Records `hash` as step `step`'s transaction in plan `id`'s progress, for a transaction sent outside the SDK (a
 * wallet that lost the response), so `resume` confirms it instead of sending the step again.
 *
 * **Details**
 *
 * The transaction must exist on the plan's chain. It makes one of the step's calls, and takes that call's place among the
 * hashes, or it carries all of them, as a smart account's or a bundler's does. Otherwise this fails with `InvalidArgument`:
 * a resume would skip calls nobody made, or make one again.
 *
 * @internal
 */
export const reconcile = Effect.fn("Write.reconcile")(function*(
  awakened: Awakened.Awakened,
  options: { readonly id: string; readonly step: string; readonly hash: Hex }
): Effect.fn.Return<Plan.Progress, Write.reconcile.ErrorType> {
  const operation = "Write.reconcile"
  const invalid = (argument: string, input: unknown, detail: string) =>
    new InputError.InputError({ reason: new InputError.InvalidArgument({ argument, input, detail }), operation })
  if (!isHash(options.hash)) return yield* invalid("hash", options.hash, "a transaction hash is 32 bytes")

  const progress = yield* getProgress(awakened, options.id, operation)
  const { plan } = progress
  const step = plan.steps.find((candidate) => candidate.id === options.step)
  if (step === undefined) return yield* invalid("step", options.step, `the plan has no step ${options.step}`)

  const context = { operation, chainId: plan.chainId, planId: plan.id, step: step.id }
  const client = yield* Effect.fromResult(clientOf(awakened, plan.chainId))
  const transaction = yield* Effect.tryPromise({
    try: () => getTransaction(client, { hash: options.hash }),
    catch: (error): Write.reconcile.ErrorType =>
      findCause(error, (cause) => isNamed(cause, ["TransactionNotFoundError"])) === undefined
        ? fromRead(error, context)
        : invalid("hash", options.hash, `chain ${plan.chainId} has no such transaction`)
  })
  const recorded = progress.submitted[step.id] ?? []
  if (recorded.includes(options.hash)) return progress

  const isCall = (call: Plan.Call) =>
    transaction.to !== null && isAddressEqual(call.to, transaction.to) && call.value === transaction.value
    && isSameHex(call.data, transaction.input)
  // Of two calls that are the same, the one that is not recorded yet.
  const next = step.calls.findIndex((call, index) => index >= recorded.length && isCall(call))
  const index = next === -1 ? step.calls.findIndex(isCall) : next
  if (index === -1 && !step.calls.every((call) => carries(transaction.input, call))) {
    return yield* invalid("hash", options.hash, "the transaction does not make the step's calls")
  }
  if (index > recorded.length) {
    return yield* invalid(
      "hash",
      options.hash,
      `the transaction makes call ${index + 1} of the step, and only ${recorded.length} before it are recorded`
    )
  }

  const updated: Plan.Progress = {
    ...progress,
    ...forget(progress, step),
    ...(index === -1
      // One transaction made every call, as a bundle's does.
      ? {
        submitted: { ...progress.submitted, [step.id]: [options.hash] },
        bundles: { ...progress.bundles, [step.id]: options.hash }
      }
      : {
        submitted: {
          ...progress.submitted,
          [step.id]: [...recorded.slice(0, index), options.hash, ...recorded.slice(index + 1)]
        }
      }),
    updatedAt: yield* Clock.currentTimeMillis
  }
  yield* Effect.tryPromise({
    try: () => awakened.config.storage.set(updated),
    catch: (cause) => storageFailed(operation, plan.id, cause)
  })

  return updated
})
