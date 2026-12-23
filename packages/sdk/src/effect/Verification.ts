/**
 * What `Agent.verify` answers; see `Verification` in the Promise API.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as Root from "../Verification.ts"

/**
 * The checks together; see `Verification.Verdict` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Verdict = Root.Verdict

/**
 * How one check ended; see `Verification.Outcome` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Outcome = Root.Outcome

/**
 * What is checked; see `Verification.CheckId` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type CheckId = Root.CheckId

/**
 * One check and how it ended; see `Verification.Check` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Check = Root.Check

/**
 * An agent, checked; see `Verification.Verification` in the Promise API.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Verification = Root.Verification
