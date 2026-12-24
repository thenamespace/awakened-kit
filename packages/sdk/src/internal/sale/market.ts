import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import { isHex, size } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as EffectSale from "../../effect/Sale.ts"
import type * as Sale from "../../Sale.ts"
import * as SaleError from "../../SaleError.ts"
import { isParty } from "./order.ts"

/**
 * The failure of one of the market's methods.
 *
 * @internal
 */
export const marketFailed = (
  method: keyof Sale.Orders,
  fields: AwakenedError.ReasonFields & { readonly status?: number | undefined },
  context: AwakenedError.Context
): SaleError.SaleError =>
  new SaleError.SaleError({ reason: new SaleError.MarketFailed({ method, ...fields }), ...context })

/**
 * A market of effects from one of promises. A `SaleError` it rejects with stays; anything else is the market failing.
 *
 * @internal
 */
export const fromPromise = (
  orders: Sale.Orders,
  context: AwakenedError.Context
): EffectSale.Orders<SaleError.SaleError> => {
  const attempt = <A>(method: keyof Sale.Orders, call: (signal: AbortSignal) => Promise<A>) =>
    Effect.tryPromise({
      try: call,
      catch: (cause) => SaleError.isSaleError(cause) ? cause : marketFailed(method, { cause }, context)
    })

  return {
    getTerms: (request) => attempt("getTerms", (signal) => orders.getTerms(request, { signal })),
    find: (nft) => attempt("find", (signal) => orders.find(nft, { signal })),
    publish: (order) => attempt("publish", (signal) => orders.publish(order, { signal })),
    getSignature: (request) => attempt("getSignature", (signal) => orders.getSignature(request, { signal }))
  }
}

// A market may be plain JavaScript, and a missing field must not read as an answer.
const checked = <A, E>(
  method: keyof Sale.Orders,
  answer: Effect.Effect<A, E>,
  isValid: (answer: A) => boolean,
  context: AwakenedError.Context
): Effect.Effect<A, E | SaleError.SaleError> =>
  Effect.filterOrFail(
    answer,
    isValid,
    () => marketFailed(method, { detail: "its answer has the wrong shape" }, context)
  )

const shareOf = (fees: Sale.Terms["fees"]) => Arr.reduce(fees, 0, (total, { basisPoints }) => total + basisPoints)

const isKey = (key: unknown) => isHex(key) && size(key) === 32

/**
 * What the market wants in an order, once it can be true: its fees leave the seller something.
 *
 * @internal
 */
export const askTerms = <E>(
  orders: EffectSale.Orders<E>,
  request: Sale.TermsRequest,
  context: AwakenedError.Context
): Effect.Effect<Sale.Terms, E | SaleError.SaleError> =>
  checked(
    "getTerms",
    orders.getTerms(request),
    (terms) =>
      Predicate.isObject(terms) && isKey(terms.conduitKey) && (terms.zone === undefined || isParty(terms.zone))
      && Arr.isArray(terms.fees)
      && Arr.every(
        terms.fees,
        ({ basisPoints, recipient }) => isParty(recipient) && Number.isInteger(basisPoints) && basisPoints >= 0
      )
      && shareOf(terms.fees) < 10_000,
    context
  )

/**
 * What a purchase of `listing` by `buyer` needs from the market.
 *
 * @internal
 */
export const askSignature = <E>(
  orders: EffectSale.Orders<E>,
  request: Sale.SignatureRequest,
  context: AwakenedError.Context
): Effect.Effect<Sale.Signature, E | SaleError.SaleError> =>
  checked(
    "getSignature",
    orders.getSignature(request),
    (answer) =>
      Predicate.isObject(answer) && isHex(answer.signature)
      && (answer.extraData === undefined || isHex(answer.extraData)),
    context
  )
