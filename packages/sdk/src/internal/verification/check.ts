import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Verification from "../../Verification.ts"

/**
 * What a check found, once it could read everything it needs.
 *
 * @internal
 */
export interface Finding {
  readonly outcome: Exclude<Verification.Outcome, "unknown">
  readonly message: string
}

/** @internal */
export const passed = (message: string): Finding => ({ outcome: "passed", message })

/** @internal */
export const failed = (message: string): Finding => ({ outcome: "failed", message })

/** @internal */
export const warning = (message: string): Finding => ({ outcome: "warning", message })

/** @internal */
export const skipped = (message: string): Finding => ({ outcome: "skipped", message })

/**
 * Runs a check. One that cannot be read is `unknown`, and never says anything about the agent.
 *
 * @internal
 */
export const check = (
  id: Verification.CheckId,
  finding: Effect.Effect<Finding, NonNullable<Verification.Check["error"]>>
): Effect.Effect<Verification.Check> =>
  Effect.match(finding, {
    onFailure: (error) => ({ id, outcome: "unknown", message: error.shortMessage, error }),
    onSuccess: (found) => ({ id, ...found, error: null })
  })

// The checks about facts of the chain. The rest is what somebody wrote, or left as it was.
const canFail: ReadonlyArray<Verification.CheckId> = ["identity.bound", "wallet.address", "name.record"]

/** @internal */
export const verdictOf = (checks: ReadonlyArray<Verification.Check>): Verification.Verdict =>
  Arr.some(checks, ({ outcome }) => outcome === "failed")
    ? "invalid"
    : Arr.some(checks, ({ id, outcome }) => outcome === "unknown" && canFail.includes(id))
    ? "unknown"
    : "valid"
