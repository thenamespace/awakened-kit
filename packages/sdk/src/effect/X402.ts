/**
 * Paying for web requests with x402, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"

import * as fetching from "../internal/x402/fetch.ts"
import * as reads from "../internal/x402/pay.ts"
import type * as Root from "../X402.ts"
import { Awakened } from "./Awakened.ts"

/**
 * One way to pay a server takes; see `X402.Requirements` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Requirements = Root.Requirements

/**
 * What a server asks for; see `X402.PaymentRequired` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type PaymentRequired = Root.PaymentRequired

/**
 * A payment as a server gets it; see `X402.PaymentPayload` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type PaymentPayload = Root.PaymentPayload

/**
 * The most a payment may cost, and in which token; see `X402.Limit` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Limit = Root.Limit

/**
 * A payment the account signed; see `X402.Payment` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Payment = Root.Payment

/**
 * A payment to send with your own HTTP client; see `X402.SignedPayment` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type SignedPayment = Root.SignedPayment

/**
 * A payment a server took; see `X402.Receipt` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Receipt = Root.Receipt

/**
 * What a server answered, and what it cost; see `X402.Paid` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Paid = Root.Paid

/**
 * Why a way to pay was left out; see `X402.SkipReason` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type SkipReason = Root.SkipReason

/**
 * A way to pay that was left out; see `X402.SkippedOption` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type SkippedOption = Root.SkippedOption

/**
 * Types of `X402.pay`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace pay {
  /**
   * What `X402.pay` fails with; see `X402.pay.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.pay.ErrorType
}

/**
 * Signs a payment a server asks for and sends nothing; see `X402.pay` in the Promise API.
 *
 * @stability unstable
 * @category payments
 * @since 0.1.0
 */
export const pay = (
  options: Root.pay.Parameters
): Effect.Effect<SignedPayment, pay.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.pay(awakened, options))

/**
 * Types of `X402.fetch`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace fetch {
  /**
   * What `X402.fetch` fails with; see `X402.fetch.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.fetch.ErrorType
}

/**
 * Fetches a URL, and pays when the server asks for no more than the limit; see `X402.fetch` in the Promise API.
 *
 * @stability unstable
 * @category payments
 * @since 0.1.0
 */
export const fetch = (
  options: Root.fetch.Parameters
): Effect.Effect<Paid, fetch.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => fetching.fetch(awakened, options))

/**
 * Types of `X402.wasUsed`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace wasUsed {
  /**
   * What `X402.wasUsed` fails with; see `X402.wasUsed.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.wasUsed.ErrorType
}

/**
 * Reads whether somebody took a payment; see `X402.wasUsed` in the Promise API.
 *
 * @stability unstable
 * @category reading
 * @since 0.1.0
 */
export const wasUsed = (
  options: Root.wasUsed.Parameters
): Effect.Effect<boolean, wasUsed.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => reads.wasUsed(awakened, options))
