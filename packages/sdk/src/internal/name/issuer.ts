import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as EffectName from "../../effect/Name.ts"
import type * as Name from "../../Name.ts"
import * as NameError from "../../NameError.ts"
import { isAwakenedError } from "../errors/awakenedError.ts"

/**
 * An issuer of effects from one of promises.
 *
 * @internal
 */
export const fromPromise = (issuer: Name.Issuer): EffectName.Issuer => {
  const attempt = <A>(call: (signal: AbortSignal) => Promise<A>) =>
    // `askIssuer` translates it, as it does what an issuer of effects fails with.
    // @effect-diagnostics-next-line unknownInEffectCatch:off
    Effect.tryPromise({ try: call, catch: (cause) => cause })

  return {
    find: (nft) => attempt((signal) => issuer.find(nft, { signal })),
    check: (label) => attempt((signal) => issuer.check(label, { signal })),
    issue: (request) => attempt((signal) => issuer.issue(request, { signal }))
  }
}

/**
 * The failure of one of the issuer's methods.
 *
 * @internal
 */
export const issuerFailed = (
  method: keyof EffectName.Issuer,
  fields: AwakenedError.ReasonFields,
  context: AwakenedError.Context
): NameError.NameError =>
  new NameError.NameError({ reason: new NameError.IssuerFailed({ method, ...fields }), ...context })

/**
 * Runs one of the issuer's methods and checks its answer. An Awakened error it fails with, such as `LabelTaken`, stays;
 * any other is the issuer failing.
 *
 * @internal
 */
export const askIssuer = <A>(
  method: keyof EffectName.Issuer,
  answer: Effect.Effect<A, unknown>,
  isValid: (answer: A) => boolean,
  context: AwakenedError.Context
): Effect.Effect<A, AwakenedError.AwakenedError> =>
  answer.pipe(
    Effect.mapError((cause) => isAwakenedError(cause) ? cause : issuerFailed(method, { cause }, context)),
    // An issuer may be plain JavaScript, and a missing field must not read as an answer.
    Effect.filterOrFail(isValid, () => issuerFailed(method, { detail: "its answer has the wrong shape" }, context))
  )

/** @internal */
export const isName = (answer: unknown): answer is string => Predicate.isString(answer) && answer !== ""
