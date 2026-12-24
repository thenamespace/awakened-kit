/**
 * Failures about selling and buying an NFT with its agent. Kept out of the barrel with `Sale`: import
 * `@awakened-fun/sdk/SaleError`.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"
import type { Address, Hex } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"
import type * as Sale from "./Sale.ts"

const TypeId = "~@awakened-fun/sdk/SaleError" as const

/**
 * An order is not the plain sale of this NFT that it should be: another NFT, several currencies, a price that changes with
 * time, or not what the listing says. Nothing was sent.
 *
 * **Details**
 *
 * Code `ORDER_MISMATCH`. Retrying fails the same way. `detail` says what is wrong.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class OrderMismatch extends Data.TaggedError("OrderMismatch")<AwakenedError.ReasonFields> {
  readonly code = "ORDER_MISMATCH"
  readonly isRetryable: boolean = false
  readonly hint: string =
    "Do not buy it. Read the listing again with `Sale.getListing`, and ask the market when it stays wrong."
  override get message(): string {
    return internal.withDetail("The order is not the sale it should be", this.detail)
  }
}

/**
 * Nobody can buy this listing now. Nothing was sent.
 *
 * **Details**
 *
 * Code `ORDER_NOT_ACTIVE`. Retrying fails the same way, unless `status` is `"early"`.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class OrderNotActive extends Data.TaggedError("OrderNotActive")<
  AwakenedError.ReasonFields & { readonly hash: Hex; readonly status: Sale.InactiveStatus }
> {
  readonly code = "ORDER_NOT_ACTIVE"
  readonly isRetryable: boolean = false
  readonly hint: string = "Look for another listing with `Sale.getListing`."
  override get message(): string {
    const why = {
      cancelled: "the seller cancelled it",
      early: "it has not started",
      expired: "its time is over",
      moved: "the seller does not hold the NFT any more",
      sold: "it was bought",
      unapproved: "the seller took the market's approval back"
    }[this.status]

    return internal.withDetail(`Nobody can buy this listing: ${why}`, this.detail)
  }
}

/**
 * The NFT's wallet does not hold what the buyer expects, so the purchase was not made.
 *
 * **Details**
 *
 * Code `CONTENT_GONE`. Retrying fails the same way until the seller puts it back. `token` is what is missing: an ERC-20 token, a
 * collection when `tokenId` is set, or `null` for the chain's own money.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class ContentGone extends Data.TaggedError("ContentGone")<
  AwakenedError.ReasonFields & {
    readonly token: Address | null
    readonly tokenId?: bigint | undefined
    readonly expected: bigint
    readonly available: bigint
  }
> {
  readonly code = "CONTENT_GONE"
  readonly isRetryable: boolean = false
  readonly hint: string = "Show the buyer a new `Sale.getReport`, and ask again."
  override get message(): string {
    const { available, expected, token, tokenId } = this

    return internal.withDetail(
      tokenId === undefined
        ? `The NFT's wallet has ${available} units of ${token ?? "the chain's money"}, not the expected ${expected}`
        : `The NFT's wallet does not hold ${token} #${tokenId} any more`,
      this.detail
    )
  }
}

/**
 * Only the seller can cancel a listing. Nothing was sent.
 *
 * **Details**
 *
 * Code `NOT_SELLER`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class NotSeller extends Data.TaggedError("NotSeller")<
  AwakenedError.ReasonFields & { readonly seller: Address; readonly sender: Address }
> {
  readonly code = "NOT_SELLER"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send from the account that made the listing."
  override get message(): string {
    return internal.withDetail(`Only the seller ${this.seller} can cancel the listing, not ${this.sender}`, this.detail)
  }
}

/**
 * The market refused, could not be reached, or answered with something the SDK cannot read. Its own error is the `cause`.
 *
 * **Details**
 *
 * Code `MARKET_FAILED`. Retrying can succeed, unless the market refused: `isRetryable` says which. `status` is its HTTP status,
 * when it answered. When it fails to `publish`, the NFT is not listed, and what the write sent before stays, such as the
 * approval.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class MarketFailed extends Data.TaggedError("MarketFailed")<
  AwakenedError.ReasonFields & {
    readonly method: "getTerms" | "find" | "publish" | "getSignature"
    readonly status?: number | undefined
  }
> {
  readonly code = "MARKET_FAILED"
  // A 4xx says the same again, but for a timeout and too many requests.
  readonly isRetryable: boolean = this.status === undefined || this.status >= 500
    || this.status === 408 || this.status === 429
  readonly hint: string = "Look at `detail` and `cause`: they are the market's own words."
  override get message(): string {
    return internal.withDetail(
      `The market failed in ${this.method}${this.status === undefined ? "" : ` with status ${this.status}`}`,
      this.detail
    )
  }
}

/**
 * Why a `SaleError` failed.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Reason = ContentGone | MarketFailed | NotSeller | OrderMismatch | OrderNotActive

/**
 * A failure about selling or buying an NFT with its agent.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Saying what is gone)
 *
 * ```ts import.meta.vitest
 * import * as SaleError from "@awakened-fun/sdk/SaleError"
 *
 * const reason = new SaleError.ContentGone({ token: null, expected: 5n, available: 0n })
 * const error = new SaleError.SaleError({ reason })
 *
 * error.shortMessage // => "The NFT's wallet has 0 units of the chain's money, not the expected 5"
 * ```
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class SaleError extends internal.family("SaleError")<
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
    return internal.docsPath("SaleError")
  }

  get docsUrl(): string {
    return internal.docsUrl("SaleError")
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
 * Checks whether a value is a `SaleError`, from any copy of the package.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isSaleError = (u: unknown): u is SaleError => Predicate.hasProperty(u, TypeId)
