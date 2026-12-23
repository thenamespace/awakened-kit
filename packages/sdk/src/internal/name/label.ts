import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as NameError from "../../NameError.ts"

const invalid = (
  input: string,
  fields: { readonly suggestion?: string; readonly detail?: string | undefined; readonly cause?: unknown },
  context: AwakenedError.Context
) => new NameError.NameError({ reason: new NameError.InvalidName({ input, ...fields }), ...context })

/**
 * Checks that a name is written the way ENS stores it (ENSIP-15). It is never cleaned silently: the user would get
 * another name than the one on the screen.
 *
 * @internal
 */
export const checkName = Effect.fnUntraced(function*(
  input: string,
  context: AwakenedError.Context
): Effect.fn.Return<string, NameError.NameError> {
  const { normalize } = yield* Effect.promise(() => import("./normalize.ts"))
  const normalized = Result.try(() => normalize(input))
  if (Result.isFailure(normalized)) {
    const cause = normalized.failure

    return yield* invalid(input, { cause, detail: Predicate.isError(cause) ? cause.message : undefined }, context)
  }
  // Two dots in a row leave a label empty, which nothing can own.
  if (input.split(".").includes("")) return yield* invalid(input, { detail: "a label is empty" }, context)

  return normalized.success === input ? input : yield* invalid(input, { suggestion: normalized.success }, context)
})

/**
 * `checkName` for one label, the part of a name before a dot.
 *
 * @internal
 */
export const checkLabel = (
  input: string,
  context: AwakenedError.Context
): Effect.Effect<string, NameError.NameError> =>
  input.includes(".")
    ? Effect.fail(invalid(input, { detail: "a label has no dot" }, context))
    : checkName(input, context)
