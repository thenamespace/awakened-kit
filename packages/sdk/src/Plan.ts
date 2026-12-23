/**
 * Write plans: the transactions a write sends, step by step, as plain data you can inspect, merge, store and send
 * later.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Result from "effect/Result"
import type { Address, Hex } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/plan/plan.ts"
import * as schema from "./internal/plan/schema.ts"
import * as storage from "./internal/plan/storage.ts"
import type * as PlanError from "./PlanError.ts"

/**
 * The transactions a write sends, grouped into steps, with what they need and what they cost.
 *
 * **Details**
 *
 * A plan is plain data. `Plan.toJson` and `Plan.fromJson` move it between processes, such as a server that prepares
 * and a browser that signs.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Plan {
  /** A random id, under which `Plan.Storage` keeps the plan's progress. */
  readonly id: string
  /** The public function that prepared it, such as `"Write.fromCalls"`; merged plans join theirs with `+`. */
  readonly operation: string
  /** The chain its calls are sent on. */
  readonly chainId: number
  /** The account it was prepared for, or `undefined` when any account may send it. */
  readonly account?: Address | undefined
  readonly steps: ReadonlyArray<Step>
  /** Every step's calls, in order. */
  readonly calls: ReadonlyArray<Call>
  readonly requirements: ReadonlyArray<Requirement>
  readonly warnings: ReadonlyArray<Warning>
}

/**
 * One contract call.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Call {
  readonly to: Address
  readonly data: Hex
  /** Wei sent with the call. */
  readonly value: bigint
}

/**
 * Calls sent together: in one transaction each, or in one batch when the wallet supports it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Step {
  /** Unique within the plan. */
  readonly id: string
  /** What the step does, for a progress display. */
  readonly description: string
  readonly calls: ReadonlyArray<Call>
  /** Chain time the step waits for before it is sent, such as a delay another contract asks for. */
  readonly waitFor?: {
    readonly seconds: bigint
    /** The block timestamp the wait counts from; the previous step's confirmation when unset. */
    readonly since?: bigint | undefined
  } | undefined
  /** `"signer"` when the step must be sent by the signer itself, not by a route acting for it. */
  readonly from?: "signer" | undefined
  /** A gas limit for the step's transaction, when the planner knows better than an estimate. */
  readonly gas?: bigint | undefined
  /**
   * `true` when the step's calls must land together, because the state between them must never be mined alone: it
   * is sent as one atomic EIP-5792 bundle, or through a route. A wallet without atomic bundles fails before sending.
   */
  readonly atomic?: true | undefined
  /** Reads the step was planned against. Sending checks them right before the step, and fails if one changed. */
  readonly preconditions?: ReadonlyArray<Precondition> | undefined
}

/**
 * A read a step was planned against: `data` called on `to`, on the plan's chain, returned `result`.
 *
 * **Details**
 *
 * Sending runs the read right before the step and fails with `PlanError` (`PlanStale`) when it returns something
 * else, such as another holder after the plan was prepared. A step submitted before a resume is not checked again.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Precondition {
  /** What the read checks, for the `PlanStale` error. */
  readonly description: string
  readonly to: Address
  readonly data: Hex
  /** The return data the step needs. */
  readonly result: Hex
}

/**
 * What the sender needs before the plan can succeed: a balance, or a token approval.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Requirement =
  | {
    readonly kind: "balance"
    readonly amount: bigint
    /** The ERC-20 token, or ETH when unset. */
    readonly token?: Address | undefined
    /** Whose balance; the sender's when unset. */
    readonly account?: Address | undefined
  }
  | { readonly kind: "approval"; readonly token: Address; readonly spender: Address; readonly amount: bigint }

/**
 * Something the sender should know before sending.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Warning {
  /** Stable, unlike the message: what an app tells warnings apart by. */
  readonly code: string
  readonly message: string
}

/**
 * How far a sent plan got: the steps submitted, with their transaction hashes, and how it ended.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Progress {
  readonly plan: Plan
  readonly status: "pending" | "completed" | "failed"
  /** Transaction hashes by step id. */
  readonly submitted: Readonly<Record<string, ReadonlyArray<Hex>>>
  /** Wallet batch ids (EIP-5792) by step id. */
  readonly bundles: Readonly<Record<string, string>>
  /** What a route (`Write.via`) returned for each step it sent, by step id. */
  readonly references: Readonly<Record<string, string>>
  /**
   * The Safe transactions sent for each step whose owners had not executed them yet, by step id: the `safeTxHash` they
   * sign, and the block its execution is looked for from. A step leaves this once its execution is found.
   */
  readonly safeTransactions?:
    | Readonly<Record<string, { readonly safeTxHash: Hex; readonly fromBlock: bigint }>>
    | undefined
  /** The failure's message, when `status` is `"failed"`. */
  readonly error?: string | undefined
  /** When the progress last changed, in milliseconds since the epoch. */
  readonly updatedAt: number
}

/**
 * The outcome of simulating every step of a plan, without sending it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Simulation {
  /** Whether every step would succeed. */
  readonly ok: boolean
  readonly plan: Plan
  readonly steps: ReadonlyArray<{
    readonly id: string
    readonly ok: boolean
    /** Why the step would fail. */
    readonly error?: AwakenedError.AwakenedError | undefined
  }>
}

/**
 * The gas and value sending a plan takes.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Estimate {
  readonly plan: Plan
  /** Gas for every step, with the headroom each call is sent with. */
  readonly gas: bigint
  /** Wei the calls send. */
  readonly value: bigint
}

/**
 * Where sent plans keep their progress, so a write interrupted by a reload resumes instead of sending twice.
 *
 * **Details**
 *
 * A Promise interface, so any store fits: `localStorage`, a `fetch` API, a database client. Sending saves progress
 * best effort: a store that fails never fails the write.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Storage {
  readonly get: (id: string) => Promise<Progress | undefined>
  readonly set: (progress: Progress) => Promise<void>
  readonly delete: (id: string) => Promise<void>
  readonly list: () => Promise<ReadonlyArray<Progress>>
}

/**
 * Checks whether a value has the shape of a plan.
 *
 * @stability unstable
 * @category guards
 * @since 0.1.0
 */
export const isPlan: (u: unknown) => u is Plan = schema.isPlan

/**
 * Merges plans into one that sends them in order, so a wallet can batch them.
 *
 * **Details**
 *
 * Step ids are prefixed with the plan's position (`"0.calls"`), and `operation` joins the plans' operations with
 * `+`. The merged plan has a new id.
 *
 * **Gotchas**
 *
 * - Fails with `PlanError` (`PlanChainMismatch`) when the plans are for different chains.
 * - Fails with `PlanError` (`PlanAccountMismatch`) when they are for different accounts.
 *
 * **Example** (Merging two plans)
 *
 * ```ts import.meta.vitest
 * import { Plan } from "@awakened-fun/sdk"
 * import { Result } from "effect"
 *
 * const plan = (operation: string): Plan.Plan => ({
 *   id: operation,
 *   operation,
 *   chainId: 1,
 *   steps: [{ id: "set", description: operation, calls: [] }],
 *   calls: [],
 *   requirements: [],
 *   warnings: []
 * })
 *
 * const merged = Result.getOrThrow(Plan.merge([plan("Custom.first"), plan("Custom.second")]))
 *
 * merged.operation // => "Custom.first+Custom.second"
 * merged.steps.map((step) => step.id) // => ["0.set", "1.set"]
 * Result.isFailure(Plan.merge([plan("Custom.first"), { ...plan("Custom.second"), chainId: 10 }])) // => true
 * ```
 *
 * @see mergeUnsafe
 * @stability unstable
 * @category combinators
 * @since 0.1.0
 */
export const merge = (plans: readonly [Plan, ...ReadonlyArray<Plan>]): Result.Result<Plan, PlanError.PlanError> =>
  internal.merge(plans)

/**
 * Merges plans into one that sends them in order, throwing when they cannot be merged.
 *
 * **Gotchas**
 *
 * - Throws `PlanError` (`PlanChainMismatch`) when the plans are for different chains.
 * - Throws `PlanError` (`PlanAccountMismatch`) when they are for different accounts.
 *
 * **Example** (Merging two plans)
 *
 * ```ts import.meta.vitest
 * import { Plan } from "@awakened-fun/sdk"
 *
 * const plan = (operation: string): Plan.Plan => ({
 *   id: operation,
 *   operation,
 *   chainId: 1,
 *   steps: [{ id: "set", description: operation, calls: [] }],
 *   calls: [],
 *   requirements: [],
 *   warnings: []
 * })
 *
 * Plan.mergeUnsafe([plan("Custom.first"), plan("Custom.second")]).operation // => "Custom.first+Custom.second"
 * ```
 *
 * @see merge
 * @stability unstable
 * @category combinators
 * @since 0.1.0
 */
export const mergeUnsafe = (plans: readonly [Plan, ...ReadonlyArray<Plan>]): Plan => Result.getOrThrow(merge(plans))

/**
 * Writes a plan or its progress as JSON, bigints as decimal strings.
 *
 * **Example** (A plan as JSON)
 *
 * ```ts import.meta.vitest
 * import { Plan } from "@awakened-fun/sdk"
 *
 * const plan: Plan.Plan = {
 *   id: "p1",
 *   operation: "Custom.first",
 *   chainId: 1,
 *   steps: [],
 *   calls: [],
 *   requirements: [{ kind: "balance", amount: 10n }],
 *   warnings: []
 * }
 *
 * Plan.fromJsonUnsafe(Plan.toJson(plan)).requirements // => [{ kind: "balance", amount: 10n }]
 * ```
 *
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const toJson: (value: Plan | Progress) => string = schema.toJson

/**
 * Reads a plan `Plan.toJson` wrote, checking its shape.
 *
 * **Gotchas**
 *
 * - Fails with `PlanError` (`PlanInvalid`) when the text is not a plan.
 *
 * **Example** (Reading a stored plan)
 *
 * ```ts import.meta.vitest
 * import { Plan } from "@awakened-fun/sdk"
 * import { Result } from "effect"
 *
 * const plan: Plan.Plan = {
 *   id: "p1",
 *   operation: "Custom.first",
 *   chainId: 1,
 *   steps: [],
 *   calls: [],
 *   requirements: [],
 *   warnings: []
 * }
 *
 * Result.getOrThrow(Plan.fromJson(Plan.toJson(plan))).operation // => "Custom.first"
 * Result.isFailure(Plan.fromJson("{}")) // => true
 * ```
 *
 * @see fromJsonUnsafe
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const fromJson: (text: string) => Result.Result<Plan, PlanError.PlanError> = schema.fromJson

/**
 * Reads a plan `Plan.toJson` wrote, throwing when the text is not one.
 *
 * **Gotchas**
 *
 * - Throws `PlanError` (`PlanInvalid`) when the text is not a plan.
 *
 * @see fromJson
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const fromJsonUnsafe = (text: string): Plan => Result.getOrThrow(fromJson(text))

/**
 * Reads progress `Plan.toJson` wrote, checking its shape.
 *
 * **Gotchas**
 *
 * - Fails with `PlanError` (`PlanInvalid`) when the text is not a plan's progress.
 *
 * **Example** (Rejecting text that is not progress)
 *
 * ```ts import.meta.vitest
 * import { Plan } from "@awakened-fun/sdk"
 * import { Result } from "effect"
 *
 * Result.isFailure(Plan.progressFromJson("{}")) // => true
 * ```
 *
 * @see progressFromJsonUnsafe
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const progressFromJson: (text: string) => Result.Result<Progress, PlanError.PlanError> = schema.progressFromJson

/**
 * Reads progress `Plan.toJson` wrote, throwing when the text is not a plan's progress.
 *
 * **Gotchas**
 *
 * - Throws `PlanError` (`PlanInvalid`) when the text is not a plan's progress.
 *
 * @see progressFromJson
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const progressFromJsonUnsafe = (text: string): Progress => Result.getOrThrow(progressFromJson(text))

/**
 * Keeps progress in memory, for one process: the default storage.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const memoryStorage: () => Storage = storage.memoryStorage

/**
 * Keeps progress in the browser's `localStorage`, under one key, so a write resumes after a reload.
 *
 * **Details**
 *
 * Every method rejects where `localStorage` is unavailable, such as Node without a storage file.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const localStorage = (key: string = "awakened:plans"): Storage => storage.localStorage(key)
