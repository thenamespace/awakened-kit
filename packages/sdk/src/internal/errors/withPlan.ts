import type * as AwakenedError from "../../AwakenedError.ts"
import { isAwakenedError } from "./awakenedError.ts"
import { withRevertOf } from "./revert.ts"

/**
 * An error of a send with the plan it stopped, which `Write.resume` takes: a route, or a read inside of it, knows neither the
 * plan nor the step. An app's own route can fail with errors of its own, which stay as they are.
 *
 * @internal
 */
export const withPlan = <E extends AwakenedError.AwakenedError>(
  error: E,
  { planId, step }: { readonly planId: string; readonly step: string | undefined }
): E => {
  if (!isAwakenedError(error) || error.planId !== undefined) return error

  const { account, chainId, contract, functionName, operation, reason } = error
  // Every family's constructor takes its reason and the context.
  // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- see above
  const Family = error.constructor as new(fields: object) => E

  return withRevertOf(
    new Family({
      reason,
      operation,
      chainId,
      account,
      contract,
      functionName,
      planId,
      step: error.step ?? step
    }),
    error
  )
}
