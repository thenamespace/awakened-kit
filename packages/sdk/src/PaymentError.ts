/**
 * Failures of a payment over x402: before anything is signed, and after.
 *
 * **Details**
 *
 * `PaymentRefused` and `PaymentUnclear` come after the signature. The others mean that nothing was paid.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"
import type { Address, Hash, Hex } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"
import type * as X402 from "./X402.ts"

const TypeId = "~@awakened-fun/sdk/PaymentError" as const

/**
 * The server asks for a payment the SDK cannot make within the limit. `options` has each way it takes, with why it was left out.
 *
 * **Details**
 *
 * Code `NO_PAYMENT_OPTION`. Nothing was signed. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NoPaymentOption extends Data.TaggedError("NoPaymentOption")<
  AwakenedError.ReasonFields & {
    readonly options: ReadonlyArray<X402.SkippedOption>
  }
> {
  readonly code = "NO_PAYMENT_OPTION"
  readonly isRetryable: boolean = false
  readonly hint: string = "Look at `options`. The limit names one token on one chain, and the server may take others."
  override get message(): string {
    return internal.withDetail("The server takes no payment that can be made here", this.detail)
  }
}

/**
 * The server asks for more than the limit.
 *
 * **Details**
 *
 * Code `OVER_LIMIT`. Nothing was signed. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class OverLimit extends Data.TaggedError("OverLimit")<
  AwakenedError.ReasonFields & {
    readonly token: Address
    readonly amount: bigint
    readonly limit: bigint
  }
> {
  readonly code = "OVER_LIMIT"
  readonly isRetryable: boolean = false
  readonly hint: string = "Ask the user before you raise the limit."
  override get message(): string {
    return internal.withDetail(
      `The server asks for ${this.amount}, more than the limit of ${this.limit}`,
      this.detail
    )
  }
}

/**
 * The name and version the server gave for the token are not the token's own, so no signature would be valid.
 *
 * **Details**
 *
 * Code `TOKEN_MISMATCH`. Nothing was signed. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class TokenMismatch extends Data.TaggedError("TokenMismatch")<
  AwakenedError.ReasonFields & {
    readonly token: Address
  }
> {
  readonly code = "TOKEN_MISMATCH"
  readonly isRetryable: boolean = false
  readonly hint: string = "The server describes the token wrongly. Tell its owner."
  override get message(): string {
    return internal.withDetail("The server describes another token than the one it asks for", this.detail)
  }
}

/**
 * The token takes no payments by signature (ERC-3009), or does not say under which name and version it checks them.
 *
 * **Details**
 *
 * Code `TOKEN_NOT_PAYABLE`. Nothing was signed. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class TokenNotPayable extends Data.TaggedError("TokenNotPayable")<
  AwakenedError.ReasonFields & { readonly token: Address }
> {
  readonly code = "TOKEN_NOT_PAYABLE"
  readonly isRetryable: boolean = false
  readonly hint: string = "Use a token with ERC-3009, such as USDC."
  override get message(): string {
    return internal.withDetail(`The token ${this.token} takes no payments by signature`, this.detail)
  }
}

/**
 * The agent has no payment address, so nobody can be paid for it.
 *
 * **Details**
 *
 * Code `NO_PAYMENT_ADDRESS`. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NoPaymentAddress extends Data.TaggedError("NoPaymentAddress")<AwakenedError.ReasonFields> {
  readonly code = "NO_PAYMENT_ADDRESS"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send `Payments.set` first."
  override get message(): string {
    return internal.withDetail("The agent has no payment address", this.detail)
  }
}

/**
 * The money would not go to an agent for certain, and the call pays verified payees only (ERC-8478).
 *
 * **Details**
 *
 * Code `PAYEE_NOT_VERIFIED`. Nothing was signed. `check.outcome` says why. Retrying can help for `"not-read"` alone.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class PayeeNotVerified extends Data.TaggedError("PayeeNotVerified")<
  AwakenedError.ReasonFields & { readonly check: X402.PayeeCheck }
> {
  readonly code = "PAYEE_NOT_VERIFIED"
  readonly isRetryable: boolean = this.check.outcome === "not-read"
  readonly hint: string = "Look at `check`. Do not pay, unless you trust the server for another reason."
  override get message(): string {
    return internal.withDetail(
      `The payee ${internal.describeInput(this.check.payTo)} is not verified: ${this.check.outcome}`,
      this.detail
    )
  }
}

/**
 * The server did not answer the first request, so it was not paid.
 *
 * **Details**
 *
 * Code `REQUEST_FAILED`. Nothing was signed. Retrying can succeed.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class RequestFailed extends Data.TaggedError("RequestFailed")<
  AwakenedError.ReasonFields & {
    readonly url: string
  }
> {
  readonly code = "REQUEST_FAILED"
  readonly isRetryable: boolean = true
  readonly hint: string = "Try again. In a browser, the server has to allow your origin (CORS)."
  override get message(): string {
    return internal.withDetail("The server did not answer", this.detail)
  }
}

/**
 * The server refused the payment. It was not sent again.
 *
 * **Details**
 *
 * Code `PAYMENT_REFUSED`. The server can still take it until `expires`. After that, `X402.wasUsed` says for good whether it did.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class PaymentRefused extends Data.TaggedError("PaymentRefused")<
  AwakenedError.ReasonFields & {
    /** Why, in the words of x402, such as `"insufficient_funds"`. */
    readonly errorReason?: string | undefined
    readonly token: Address
    readonly payer: Address
    /** The payment's number, for `X402.wasUsed`. */
    readonly nonce: Hex
    /** From when on the payment cannot be taken. */
    readonly expires: Date
  }
> {
  readonly code = "PAYMENT_REFUSED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Before you pay again, wait until `expires` and ask `X402.wasUsed`."
  override get message(): string {
    return internal.withDetail(
      this.errorReason === undefined
        ? "The server refused the payment"
        : `The server refused the payment: ${internal.describeInput(this.errorReason)}`,
      this.detail
    )
  }
}

/**
 * The payment was sent and the server gave no clear answer, such as after a lost connection. It may have been taken.
 *
 * **Details**
 *
 * Code `PAYMENT_UNCLEAR`. Do not retry: a second request is a second payment.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class PaymentUnclear extends Data.TaggedError("PaymentUnclear")<
  AwakenedError.ReasonFields & {
    /** The transaction that may still land, when the server named one. */
    readonly transaction?: Hash | undefined
    readonly token: Address
    readonly payer: Address
    /** The payment's number, for `X402.wasUsed`. */
    readonly nonce: Hex
    /** From when on the payment cannot be taken. */
    readonly expires: Date
  }
> {
  readonly code = "PAYMENT_UNCLEAR"
  readonly isRetryable: boolean = false
  readonly hint: string = "Ask `X402.wasUsed` before you pay again. Its answer is final after `expires`."
  override get message(): string {
    return internal.withDetail("It is not known whether the payment was taken", this.detail)
  }
}

/**
 * The reason behind a `PaymentError`.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reason =
  | NoPaymentOption
  | OverLimit
  | TokenMismatch
  | TokenNotPayable
  | NoPaymentAddress
  | PayeeNotVerified
  | RequestFailed
  | PaymentRefused
  | PaymentUnclear

/**
 * An x402 payment was not made, or it is not known whether it was. `isRetryable` says whether the same call can succeed later.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Telling the user that it costs too much)
 *
 * ```ts import.meta.vitest
 * import { PaymentError } from "@awakened-fun/sdk"
 *
 * const error = new PaymentError.PaymentError({
 *   reason: new PaymentError.OverLimit({
 *     token: "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48",
 *     amount: BigInt(200_000),
 *     limit: BigInt(100_000)
 *   })
 * })
 *
 * error.code // => "OVER_LIMIT"
 * error.shortMessage // => "The server asks for 200000, more than the limit of 100000"
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class PaymentError extends Data.TaggedError("PaymentError")<
  { readonly reason: Reason } & AwakenedError.Context
> implements AwakenedError.Fields {
  readonly [TypeId]: typeof TypeId = TypeId
  readonly [internal.TypeId]: typeof internal.TypeId = internal.TypeId

  override readonly cause: Reason = this.reason

  get code(): Reason["code"] {
    return this.reason.code
  }

  get hint(): string {
    return this.reason.hint
  }

  get isRetryable(): boolean {
    return this.reason.isRetryable
  }

  get shortMessage(): string {
    return this.reason.message
  }

  get details(): string | undefined {
    return internal.details(this.reason)
  }

  get docsPath(): string {
    return internal.docsPath("PaymentError")
  }

  get docsUrl(): string {
    return internal.docsUrl("PaymentError")
  }

  get metaMessages(): ReadonlyArray<string> {
    return internal.metaMessages(this)
  }

  get version(): string {
    return internal.version
  }

  override get message(): string {
    return internal.render(this)
  }
}

/**
 * Checks whether a value is a `PaymentError`, from any copy of the package.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isPaymentError = (u: unknown): u is PaymentError => Predicate.hasProperty(u, TypeId)
