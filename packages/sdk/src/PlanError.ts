/**
 * Failures handling a write plan: prepared for another chain or account, out of date, malformed, or not found.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Predicate from "effect/Predicate"
import type { Address } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/errors/awakenedError.ts"

const TypeId = "~@awakened-fun/sdk/PlanError" as const

/**
 * State the plan depends on changed since it was prepared.
 *
 * **Details**
 *
 * Code `PLAN_STALE`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanStale extends internal.reason("PlanStale")<AwakenedError.ReasonFields> {
  readonly code = "PLAN_STALE"
  readonly isRetryable: boolean = false
  readonly hint: string = "Prepare the plan again."
  override get message(): string {
    return internal.withDetail("The plan no longer matches on-chain state", this.detail)
  }
}

/**
 * Plans being merged are for different chains.
 *
 * **Details**
 *
 * Code `PLAN_CHAIN_MISMATCH`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanChainMismatch extends internal.reason("PlanChainMismatch")<
  AwakenedError.ReasonFields & { readonly expectedChainId: number; readonly actualChainId: number }
> {
  readonly code = "PLAN_CHAIN_MISMATCH"
  readonly isRetryable: boolean = false
  readonly hint: string = "Merge only plans prepared for the same chain."
  override get message(): string {
    return internal.withDetail(`The plan is for chain ${this.expectedChainId}, not ${this.actualChainId}`, this.detail)
  }
}

/**
 * The sending account differs from the plan's.
 *
 * **Details**
 *
 * Code `PLAN_ACCOUNT_MISMATCH`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanAccountMismatch extends internal.reason("PlanAccountMismatch")<
  AwakenedError.ReasonFields & { readonly expected?: Address | undefined; readonly actual?: Address | undefined }
> {
  readonly code = "PLAN_ACCOUNT_MISMATCH"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send it from the account it was prepared for, or prepare it again."
  override get message(): string {
    return internal.withDetail("The plan was prepared for another account", this.detail)
  }
}

/**
 * The plan is malformed: its text does not decode as a plan or its progress, or it has nothing to send.
 *
 * **Details**
 *
 * Code `PLAN_INVALID`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanInvalid extends internal.reason("PlanInvalid")<AwakenedError.ReasonFields> {
  readonly code = "PLAN_INVALID"
  readonly isRetryable: boolean = false
  readonly hint: string = "Pass text `Plan.toJson` wrote, or a plan with at least one call."
  override get message(): string {
    return internal.withDetail("The value is not a serialized plan", this.detail)
  }
}

/**
 * A step was submitted through `via`, and the resume has none.
 *
 * **Details**
 *
 * Code `PLAN_ROUTE_REQUIRED`. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanRouteRequired extends internal.reason("PlanRouteRequired")<AwakenedError.ReasonFields> {
  readonly code = "PLAN_ROUTE_REQUIRED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Resume with the same `via` the plan was sent with."
  override get message(): string {
    return internal.withDetail("Part of this plan was sent through a route, which resuming needs again", this.detail)
  }
}

/**
 * The plan is being sent already, by this process or another tab of the browser. Or another send there registers the same
 * NFT, which must not happen twice.
 *
 * **Details**
 *
 * Code `PLAN_IN_PROGRESS`. Retrying can succeed, once the other send ends.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanInProgress extends internal.reason("PlanInProgress")<AwakenedError.ReasonFields> {
  readonly code = "PLAN_IN_PROGRESS"
  readonly isRetryable: boolean = true
  readonly hint: string = "Wait for the other send. `Write.resume` then sends what is left, if anything is."
  override get message(): string {
    return internal.withDetail("The plan is being sent already", this.detail)
  }
}

/**
 * A custom route (`Write.via`) failed with an error that is not an Awakened error.
 *
 * **Details**
 *
 * Code `ROUTE_FAILED`. `isRetryable` is always `false`: `cause` keeps what the route failed with, and decides whether a
 * retry makes sense.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class RouteFailed extends internal.reason("RouteFailed")<AwakenedError.ReasonFields & { readonly via: string }> {
  readonly code = "ROUTE_FAILED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Read `cause` for the route's own error."
  override get message(): string {
    return internal.withDetail(`The ${JSON.stringify(this.via)} route failed`, this.detail)
  }
}

/**
 * No saved progress has the id, or the client's plan storage failed.
 *
 * **Details**
 *
 * Code `PLAN_NOT_FOUND`. A missing plan fails the same way on retry. A storage failure has `detail` "the plan storage
 * failed" and the storage's error in `cause`, and may succeed on retry. `Write.listProgress` fails this way with `id`
 * `""`.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanNotFound
  extends internal.reason("PlanNotFound")<AwakenedError.ReasonFields & { readonly id: string }>
{
  readonly code = "PLAN_NOT_FOUND"
  readonly isRetryable: boolean = false
  readonly hint: string = "Check the id, and that the client uses the storage the plan was saved in."
  override get message(): string {
    return internal.withDetail(`No saved plan has the id ${JSON.stringify(this.id)}`, this.detail)
  }
}

/**
 * The plan still needs a signature (`requirements`), and only the plan object `Write.prepare` returned can ask for it.
 *
 * **Details**
 *
 * Code `PLAN_UNSIGNED`. It happens to a copy, such as a plan read from JSON or changed by the app. Retrying fails the same way.
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanUnsigned extends internal.reason("PlanUnsigned")<AwakenedError.ReasonFields> {
  readonly code = "PLAN_UNSIGNED"
  readonly isRetryable: boolean = false
  readonly hint: string = "Send the write itself, or the plan object `Write.prepare` returned."
  override get message(): string {
    return internal.withDetail("This copy of the plan cannot ask for the signature it needs", this.detail)
  }
}

/**
 * The reason behind a `PlanError`.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Reason =
  | PlanStale
  | PlanChainMismatch
  | PlanAccountMismatch
  | PlanInvalid
  | PlanRouteRequired
  | PlanInProgress
  | RouteFailed
  | PlanNotFound
  | PlanUnsigned

/**
 * The plan cannot be sent as it is. Prepare it again, or send it with the chain, account and route it was prepared for.
 *
 * **Details**
 *
 * `reason` says which failure it is. Narrow on `reason._tag` (or `code`), or use `Effect.catchReason` in the
 * Effect API. The context fields say where it happened, when known.
 *
 * **Example** (Reading a plan failure)
 *
 * ```ts import.meta.vitest
 * import { PlanError } from "@awakened-fun/sdk"
 *
 * const error = new PlanError.PlanError({ reason: new PlanError.PlanNotFound({ id: "p1" }) })
 *
 * error.shortMessage // => "No saved plan has the id \"p1\""
 * ```
 *
 * @stability stable
 * @category errors
 * @since 0.1.0
 */
export class PlanError extends internal.family("PlanError")<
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
    return internal.docsPath("PlanError")
  }

  get docsUrl(): string {
    return internal.docsUrl("PlanError")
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
 * Checks whether a value is a `PlanError`, from any copy of the package.
 *
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isPlanError = (u: unknown): u is PlanError => Predicate.hasProperty(u, TypeId)
