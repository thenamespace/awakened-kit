import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import { fromRead, isRevert, type ReadError } from "../errors/fromViem.ts"
import { call } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"

/**
 * What to check before `steps` go in one transaction: a read that needs an earlier one of them has nothing to say yet.
 *
 * @internal
 */
export const preconditionsOf = (
  steps: ReadonlyArray<Plan.Step>
): ReadonlyArray<{ readonly step: Plan.Step; readonly precondition: Plan.Precondition }> =>
  Arr.flatMap(steps, (step, index) =>
    Arr.flatMap(
      step.preconditions ?? [],
      (precondition) => index > 0 && precondition.skipInBatch === true ? [] : [{ step, precondition }]
    ))

/**
 * Fails with `PlanStale` unless every precondition of `steps` still reads as planned, on `reader`'s chain. A read
 * that now reverts changed too; other read failures fail as they are.
 *
 * @internal
 */
export const checkPreconditions = (
  reader: Reader,
  steps: ReadonlyArray<Plan.Step>,
  context: AwakenedError.Context
): Effect.Effect<void, PlanError.PlanError | ReadError> =>
  Effect.forEach(
    preconditionsOf(steps),
    ({ step, precondition }) =>
      call(reader, { to: precondition.to, data: precondition.data }).pipe(
        Effect.map((result) => result?.toLowerCase() === precondition.result.toLowerCase()),
        Effect.catchIf((failure) => isRevert(failure.cause), () => Effect.succeed(false)),
        Effect.mapError((failure) =>
          fromRead(failure.cause, { ...context, contract: precondition.to, functionName: "eth_call" })
        ),
        Effect.flatMap((holds) =>
          holds
            ? Effect.void
            : Effect.fail(
              new PlanError.PlanError({
                reason: new PlanError.PlanStale({ detail: precondition.description }),
                ...context,
                step: step.id,
                contract: precondition.to
              })
            )
        )
      ),
    { discard: true }
  )
