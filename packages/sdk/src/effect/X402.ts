/**
 * Paying for web requests with x402, and getting paid, with the client read from the `Awakened` service and failures in the
 * error channel.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import type * as Result from "effect/Result"

import type * as AgentFile from "../AgentFile.ts"
import type * as InputError from "../InputError.ts"
import * as charging from "../internal/x402/charge.ts"
import * as fetching from "../internal/x402/fetch.ts"
import * as internal from "../internal/x402/pay.ts"
import * as payees from "../internal/x402/payee.ts"
import * as Root from "../X402.ts"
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
 * An agent, by its ID in ERC-8004's registry on a chain; see `X402.Agent` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Agent = Root.Agent

/**
 * Who a payment goes to, in the words of ERC-8478; see `X402.PayeeOutcome` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type PayeeOutcome = Root.PayeeOutcome

/**
 * The rules a delegation has to keep, in ERC-8478's order; see `X402.DelegationRule` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type DelegationRule = Root.DelegationRule

/**
 * What did not answer when the outcome is `"not-read"`; see `X402.UnreadPart` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type UnreadPart = Root.UnreadPart

/**
 * What a check of the payee found (ERC-8478); see `X402.PayeeCheck` in the Promise API.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type PayeeCheck = Root.PayeeCheck

/**
 * The payment address's permission to pay an agent somewhere else (ERC-8478); see `X402.Delegation` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Delegation = Root.Delegation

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
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type SkipReason = Root.SkipReason

/**
 * A way to pay that was left out; see `X402.SkippedOption` in the Promise API.
 *
 * @stability stable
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
  Effect.flatMap(Awakened, (awakened) => internal.pay(awakened, options))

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
 * Types of `X402.verifyPayee`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace verifyPayee {
  /**
   * What `X402.verifyPayee` fails with; see `X402.verifyPayee.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.verifyPayee.ErrorType
}

/**
 * Checks whether the money would go to the agent a server names, before you pay (ERC-8478); see `X402.verifyPayee` in the Promise API.
 *
 * @stability experimental
 * @category payments
 * @since 0.1.0
 */
export const verifyPayee = (
  options: Root.verifyPayee.Parameters
): Effect.Effect<PayeeCheck, verifyPayee.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => payees.verifyPayee(awakened, options))

/**
 * What something costs; see `X402.Price` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Price = Root.Price

/**
 * What a server answers with status 402; see `X402.Charge` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Charge = Root.Charge

/**
 * Types of `X402.requirePayment`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace requirePayment {
  /**
   * What `X402.requirePayment` fails with; see `X402.requirePayment.ErrorType` in the Promise API.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.requirePayment.ErrorType
}

/**
 * Makes the answer of a server that wants money; see `X402.requirePayment` in the Promise API.
 *
 * @stability unstable
 * @category selling
 * @since 0.1.0
 */
export const requirePayment = (
  options: Root.requirePayment.Parameters
): Effect.Effect<Charge, requirePayment.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => charging.requirePayment(awakened, options))

/**
 * Types of `X402.delegatePayee`.
 *
 * @stability experimental
 * @since 0.1.0
 */
export declare namespace delegatePayee {
  /**
   * What `X402.delegatePayee` fails with; see `X402.delegatePayee.ErrorType` in the Promise API.
   *
   * @stability experimental
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = Root.delegatePayee.ErrorType
}

/**
 * Lets an agent be paid at another address, such as a treasury or on another chain (ERC-8478); see `X402.delegatePayee` in the Promise API.
 *
 * @stability experimental
 * @category selling
 * @since 0.1.0
 */
export const delegatePayee = (
  options: Root.delegatePayee.Parameters
): Effect.Effect<Delegation, delegatePayee.ErrorType, Awakened> =>
  Effect.flatMap(Awakened, (awakened) => charging.delegatePayee(awakened, options))

/**
 * Writes where an agent sells as a service of its file, for `AgentFile.make`; see `X402.toService` in the Promise API.
 *
 * @stability unstable
 * @category selling
 * @since 0.1.0
 */
export const toService: (options: Root.toService.Options) => Result.Result<AgentFile.Service, InputError.InputError> =
  Root.toService

/**
 * Writes where an agent sells as a service of its file, throwing for a URL that is not `https:`; see `X402.toServiceUnsafe` in the Promise API.
 *
 * @stability unstable
 * @category selling
 * @since 0.1.0
 */
export const toServiceUnsafe: (options: Root.toService.Options) => AgentFile.Service = Root.toServiceUnsafe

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
  Effect.flatMap(Awakened, (awakened) => internal.wasUsed(awakened, options))
