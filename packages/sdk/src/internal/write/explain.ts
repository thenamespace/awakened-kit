import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import type { Address } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Plan from "../../Plan.ts"
import { type Reverted, revertOf } from "../errors/revert.ts"
import type { Reader } from "../rpc/reader.ts"

/**
 * What an explainer sees: the revert, the plan that reverted, a reader on the plan's chain, the account the plan's
 * calls ran as, and the context the explanation should carry.
 *
 * @internal
 */
export interface ExplainInput {
  readonly revert: Reverted
  readonly plan: Plan.Plan
  readonly reader: Reader
  /** The route's account when a route sent the plan (`Write.via` with `sender`), else `undefined`: the signer's. */
  readonly sender: Address | undefined
  readonly context: AwakenedError.Context
  /** The error the revert was translated into without explanation, the cause an explanation keeps. */
  readonly error: AwakenedError.AwakenedError
}

/**
 * Turns a revert into the error that says why it happened, or `None` to leave it to the next explainer. Explainers
 * read the chain to find out, and never fail: a read that fails leaves the revert unexplained.
 *
 * @internal
 */
export type Explainer<E> = (input: ExplainInput) => Effect.Effect<Option.Option<E>>

/**
 * How a write's reverts are explained: its own explainers, and the route's account when one sent the plan.
 *
 * @internal
 */
export interface Explanation {
  readonly explainers: ReadonlyArray<Explainer<AwakenedError.AwakenedError>>
  readonly sender?: Effect.Effect<Address | undefined, AwakenedError.AwakenedError> | undefined
}

/**
 * The error a failed send or simulation reports. A revert is explained by the first of the write's own explainers that
 * knows why. Anything else, and a revert none of them explains, stays as it is.
 *
 * @internal
 */
export const explain = Effect.fnUntraced(function*(
  error: AwakenedError.AwakenedError,
  plan: Plan.Plan,
  reader: Reader,
  explanation: Explanation
): Effect.fn.Return<AwakenedError.AwakenedError> {
  const revert = revertOf(error)
  if (revert === undefined || explanation.explainers.length === 0) return error

  const context: AwakenedError.Context = {
    operation: error.operation,
    chainId: error.chainId,
    account: error.account,
    contract: error.contract,
    functionName: error.functionName,
    planId: plan.id,
    step: error.step
  }
  // A route's sender is asked once per send and cached; one that fails now leaves the signer to explain for.
  const sender = explanation.sender === undefined
    ? undefined
    : yield* explanation.sender.pipe(Effect.orElseSucceed(() => undefined))
  const input: ExplainInput = { revert, plan, reader, sender, context, error }
  for (const explainer of explanation.explainers) {
    const explained = yield* explainer(input)
    if (Option.isSome(explained)) return explained.value
  }

  return error
})
