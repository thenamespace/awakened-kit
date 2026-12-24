/**
 * Write plans: the transactions a write sends, step by step, as plain data. The same as the Promise API, except that the
 * functions that can fail return a `Result` instead of throwing.
 *
 * @stability stable
 * @since 0.1.0
 */
import type * as Result from "effect/Result"

import * as internal from "../internal/plan/plan.ts"
import * as schema from "../internal/plan/schema.ts"
import type * as Root from "../Plan.ts"
import type * as PlanError from "../PlanError.ts"

export * from "../Plan.ts"

/**
 * Merges plans into one that sends them in order; see `Plan.merge` in the Promise API, which throws.
 *
 * @stability stable
 * @category combinators
 * @since 0.1.0
 */
export const merge: (
  plans: readonly [Root.Plan, ...ReadonlyArray<Root.Plan>]
) => Result.Result<Root.Plan, PlanError.PlanError> = internal.merge

/**
 * Reads a plan `Plan.toJson` wrote; see `Plan.fromJson` in the Promise API, which throws.
 *
 * @stability stable
 * @category decoding
 * @since 0.1.0
 */
export const fromJson: (text: string) => Result.Result<Root.Plan, PlanError.PlanError> = schema.fromJson

/**
 * Reads progress `Plan.toJson` wrote; see `Plan.progressFromJson` in the Promise API, which throws.
 *
 * @stability stable
 * @category decoding
 * @since 0.1.0
 */
export const progressFromJson: (text: string) => Result.Result<Root.Progress, PlanError.PlanError> =
  schema.progressFromJson
