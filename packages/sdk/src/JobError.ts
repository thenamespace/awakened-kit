/**
 * Failures about a job whose money is in escrow (ERC-8183). Kept out of the barrel with `Jobs`: import
 * `@awakened-fun/sdk/JobError`.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Data from "effect/Data"
import * as Predicate from "effect/Predicate"
import type { Address } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"
import type * as Jobs from "./Jobs.ts"

const TypeId = "~@awakened-fun/sdk/JobError" as const

/**
 * The contract has no job with this ID.
 *
 * **Details**
 *
 * Code `JOB_NOT_FOUND`. Retrying fails the same way.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class JobNotFound extends Data.TaggedError("JobNotFound")<
  AwakenedError.ReasonFields & { readonly jobId?: bigint | undefined }
> {
  readonly code = "JOB_NOT_FOUND"
  readonly isRetryable: boolean = false
  readonly hint: string = "Check the job's ID, its contract and its chain."
  override get message(): string {
    return internal.withDetail(
      this.jobId === undefined ? "The contract has no such job" : `The contract has no job ${this.jobId}`,
      this.detail
    )
  }
}

/**
 * The job is not at the point where this can be done, such as paying for one that is paid. Nothing was sent.
 *
 * **Details**
 *
 * Code `JOB_NOT_READY`. Retrying fails the same way. `status` is where the job is, and `isLate` says that its time is over.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class JobNotReady extends Data.TaggedError("JobNotReady")<
  AwakenedError.ReasonFields & { readonly jobId: bigint; readonly status: Jobs.Status; readonly isLate: boolean }
> {
  readonly code = "JOB_NOT_READY"
  readonly isRetryable: boolean = false
  readonly hint: string =
    "Read the job with `Jobs.get`. When its time is over, `Jobs.refund` gives the client the money back."
  override get message(): string {
    return internal.withDetail(
      `Job ${this.jobId} is ${this.status}${this.isLate ? ", and its time is over" : ""}`,
      this.detail
    )
  }
}

/**
 * Somebody else has to do this for the job. Nothing was sent.
 *
 * **Details**
 *
 * Code `NOT_JOB_ROLE`. Retrying fails the same way. `role` is who can do it, and `address` is their account.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class NotJobRole extends Data.TaggedError("NotJobRole")<
  AwakenedError.ReasonFields & {
    readonly jobId: bigint
    readonly role: Jobs.Role
    readonly address: Address
    readonly sender: Address
  }
> {
  readonly code = "NOT_JOB_ROLE"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send from that account. When it is an NFT's wallet, send with `NftWallet.via`."
  override get message(): string {
    return internal.withDetail(
      `Only the ${this.role} of job ${this.jobId}, ${this.address}, can do this, not ${this.sender}`,
      this.detail
    )
  }
}

/**
 * The job has another price than the one you agreed to pay. Nothing was sent.
 *
 * **Details**
 *
 * Code `PRICE_CHANGED`. Retrying fails the same way. `token` and `amount` are the price now, and `token` is `null` when the provider named none.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class PriceChanged extends Data.TaggedError("PriceChanged")<
  AwakenedError.ReasonFields & { readonly jobId: bigint; readonly token: Address | null; readonly amount: bigint }
> {
  readonly code = "PRICE_CHANGED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Show the new price, and pay it only when the client agrees."
  override get message(): string {
    return internal.withDetail(
      this.token === null
        ? `Job ${this.jobId} has no price yet`
        : `Job ${this.jobId} costs ${this.amount} units of ${this.token} now`,
      this.detail
    )
  }
}

/**
 * The provider or the evaluator still has time, so the money stays where it is. Nothing was sent.
 *
 * **Details**
 *
 * Code `REFUND_TOO_EARLY`. The same call works from `date` on.
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class RefundTooEarly extends Data.TaggedError("RefundTooEarly")<
  AwakenedError.ReasonFields & { readonly jobId: bigint; readonly date: Date }
> {
  readonly code = "REFUND_TOO_EARLY"
  readonly isRetryable: boolean = false
  readonly hint: string = "Wait until then. The evaluator can end the job before, with `Jobs.reject`."
  override get message(): string {
    return internal.withDetail(
      `The money of job ${this.jobId} can go back from ${this.date.toISOString()}`,
      this.detail
    )
  }
}

/**
 * Why a `JobError` failed.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Reason = JobNotFound | JobNotReady | NotJobRole | PriceChanged | RefundTooEarly

/**
 * A failure about a job whose money is in escrow.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Saying when a client can have the money back)
 *
 * ```ts import.meta.vitest
 * import { JobError, RefundTooEarly } from "@awakened-fun/sdk/JobError"
 *
 * const reason = new RefundTooEarly({ jobId: 7n, date: new Date("2027-01-02") })
 *
 * const error = new JobError({ reason })
 *
 * error.shortMessage // => "The money of job 7 can go back from 2027-01-02T00:00:00.000Z"
 * ```
 *
 * @stability unstable
 * @category errors
 * @since 0.1.0
 */
export class JobError extends Data.TaggedError("JobError")<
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
    return internal.docsPath("JobError")
  }

  get docsUrl(): string {
    return internal.docsUrl("JobError")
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
 * Checks whether a value is a `JobError`, from any copy of the package.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isJobError = (u: unknown): u is JobError => Predicate.hasProperty(u, TypeId)
