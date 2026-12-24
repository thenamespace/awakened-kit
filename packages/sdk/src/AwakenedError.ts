/**
 * The union of every error the SDK raises, and what all of them share.
 *
 * **Details**
 *
 * There is one error class per failure family (`ChainError`, `WalletError`, …), each with a tagged `reason` for
 * the specific failure. Promise functions reject with these errors, and Effect functions fail with the same
 * instances. This module holds the union, the fields every family shares with viem's `BaseError`, the context
 * fields, and a guard that recognises every family.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type { Address } from "viem"

import type { AgentError } from "./AgentError.ts"
import type { ChainError } from "./ChainError.ts"
import type { ConfigError } from "./ConfigError.ts"
import type { IndexerError } from "./IndexerError.ts"
import type { InputError } from "./InputError.ts"
import * as internal from "./internal/errors/awakenedError.ts"
import type { JobError } from "./JobError.ts"
import type { NameError } from "./NameError.ts"
import type { NftWalletError } from "./NftWalletError.ts"
import type { PaymentError } from "./PaymentError.ts"
import type { PlanError } from "./PlanError.ts"
import type { SaleError } from "./SaleError.ts"
import type { SkillError } from "./SkillError.ts"
import type { ToolError } from "./ToolError.ts"
import type { WalletError } from "./WalletError.ts"

/**
 * Marks every Awakened error, whichever copy of the package created it.
 *
 * **Details**
 *
 * The marker is a string rather than a symbol, so errors from a duplicate copy of `@awakened-fun/sdk` (two versions in
 * one dependency tree) are still recognised.
 *
 * @stability unstable
 * @category type IDs
 * @since 0.1.0
 */
export const TypeId: "~@awakened-fun/sdk/AwakenedError" = internal.TypeId

/**
 * Any error the SDK raises.
 *
 * **Details**
 *
 * Narrow it on the family's `_tag` and the reason's `_tag`, with the family guards (`ChainError.isChainError`), or
 * with `Effect.catchTag` and `Effect.catchReason` in the Effect API. Tags and codes only change in a breaking release.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type AwakenedError =
  | AgentError
  | ChainError
  | ConfigError
  | IndexerError
  | InputError
  | JobError
  | NameError
  | NftWalletError
  | PaymentError
  | PlanError
  | SaleError
  | SkillError
  | ToolError
  | WalletError

/**
 * The stable code of every reason, such as `"USER_REJECTED"`: what logs, analytics and documentation key on.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Code = AwakenedError["code"]

/**
 * The fields every Awakened error shares with viem's `BaseError`, so code written for viem errors reads Awakened
 * errors the same way, plus what to do about it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Fields {
  /** The reason's stable code, such as `"RPC_TIMEOUT"`. */
  readonly code: string
  /** What to do about it. */
  readonly hint: string
  /** Whether the same call can succeed when retried, such as after a timeout. */
  readonly isRetryable: boolean
  /** One sentence saying what failed. */
  readonly shortMessage: string
  /** The message of the underlying cause, such as viem's, with URLs redacted. */
  readonly details: string | undefined
  /** The path of the file that documents the error, in the repository. */
  readonly docsPath: string
  /** The full URL of that file. */
  readonly docsUrl: string
  /** The lines under the summary: the hint, the code, where it happened, the docs page and the version. */
  readonly metaMessages: ReadonlyArray<string>
  /** The package and version that raised the error, as `@awakened-fun/sdk@<version>`. */
  readonly version: string
}

/**
 * Where an error happened, as far as the call knows. Every family accepts these fields.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Context {
  /** The public function that failed, such as `"Write.send"`. */
  readonly operation?: string | undefined
  /** The chain the failing request went to. */
  readonly chainId?: number | undefined
  /** The account that signed or was checked. */
  readonly account?: Address | undefined
  /** The contract that reverted or was called. */
  readonly contract?: Address | undefined
  /** The contract function that reverted or was called. */
  readonly functionName?: string | undefined
  /** The saved plan a failed write belongs to; pass it to `Write.resume`. */
  readonly planId?: string | undefined
  /** The plan step that failed. */
  readonly step?: string | undefined
}

/**
 * The fields every reason accepts besides its own: a detail appended to its message, and the failure behind it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface ReasonFields {
  /** More about this occurrence, appended to the reason's summary. */
  readonly detail?: string | undefined
  /** The failure behind it, such as viem's error. */
  readonly cause?: unknown
}

/**
 * Checks whether a value is an Awakened error of any family.
 *
 * **Details**
 *
 * Works across duplicate copies of the package, where `instanceof` would fail.
 *
 * **Example** (Recognising an Awakened error)
 *
 * ```ts import.meta.vitest
 * import { AwakenedError, ChainError } from "@awakened-fun/sdk"
 *
 * const timeout = new ChainError.ChainError({ reason: new ChainError.RpcTimeout({}) })
 *
 * AwakenedError.isAwakenedError(timeout) // => true
 * AwakenedError.isAwakenedError(new Error("boom")) // => false
 * ```
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isAwakenedError: (u: unknown) => u is AwakenedError = internal.isAwakenedError
