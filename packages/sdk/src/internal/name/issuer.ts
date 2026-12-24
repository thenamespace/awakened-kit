import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as EffectName from "../../effect/Name.ts"
import type * as Name from "../../Name.ts"
import * as NameError from "../../NameError.ts"
import { isAwakenedError } from "../errors/awakenedError.ts"

type Method = Exclude<keyof Name.Issuer, "parent">

/**
 * An issuer of effects from one of promises. An Awakened error it rejects with, such as `LabelTaken`, stays; any other is
 * the issuer failing.
 *
 * @internal
 */
export const fromPromise = (
  issuer: Name.Issuer,
  context: AwakenedError.Context
): EffectName.Issuer<AwakenedError.AwakenedError> => {
  const attempt = <A>(method: Method, call: (signal: AbortSignal) => Promise<A>) =>
    Effect.tryPromise({
      try: call,
      catch: (cause) => isAwakenedError(cause) ? cause : issuerFailed(method, { cause }, context)
    })

  return {
    parent: issuer.parent,
    find: (nft) => attempt("find", (signal) => issuer.find(nft, { signal })),
    check: (label) => attempt("check", (signal) => issuer.check(label, { signal })),
    issue: (request) => attempt("issue", (signal) => issuer.issue(request, { signal }))
  }
}

/**
 * The failure of one of the issuer's methods.
 *
 * @internal
 */
export const issuerFailed = (
  method: Method,
  fields: AwakenedError.ReasonFields,
  context: AwakenedError.Context
): NameError.NameError =>
  new NameError.NameError({ reason: new NameError.IssuerFailed({ method, ...fields }), ...context })

/**
 * Runs one of the issuer's methods and checks its answer. What it fails with stays as it is.
 *
 * @internal
 */
export const askIssuer = <A, E>(
  method: Method,
  answer: Effect.Effect<A, E>,
  isValid: (answer: A) => boolean,
  context: AwakenedError.Context
): Effect.Effect<A, E | NameError.NameError> =>
  // An issuer may be plain JavaScript, and a missing field must not read as an answer.
  Effect.filterOrFail(
    answer,
    isValid,
    () => issuerFailed(method, { detail: "its answer has the wrong shape" }, context)
  )

/** @internal */
export const isName = (answer: unknown): answer is string => Predicate.isString(answer) && answer !== ""
