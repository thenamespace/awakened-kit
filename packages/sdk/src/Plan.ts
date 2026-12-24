/**
 * Write plans: the transactions a write sends, step by step, as plain data you can inspect, merge, store and send
 * later.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Result from "effect/Result"
import type * as Types from "effect/Types"
import type { Address, Hex } from "viem"

import type * as AwakenedError from "./AwakenedError.ts"
import * as internal from "./internal/plan/plan.ts"
import * as schema from "./internal/plan/schema.ts"
import * as storage from "./internal/plan/storage.ts"
import type * as PlanError from "./PlanError.ts"

// Only in types: it carries what sending the plan returns, and no plan has it.
const TypeId = "~@awakened-fun/sdk/Plan" as const

/**
 * The transactions a write sends, grouped into steps, with what they need and what they cost. Sending it returns `A`.
 *
 * **Details**
 *
 * A plan is plain data. `Plan.toJson` and `Plan.fromJson` move it between processes, such as a server that prepares
 * and a browser that signs.
 *
 * **Gotchas**
 *
 * Only the plan object `Write.prepare` returned knows its value and can ask for a signature. A copy, such as `{ ...plan }` or a
 * plan read from JSON, sends the same transactions and returns nothing. One that needs a signature fails with `PlanError`
 * (`PlanUnsigned`).
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Plan<out A = void> {
  readonly [TypeId]?: Types.Covariant<A> | undefined
  /** A random id, under which `Plan.Storage` keeps the plan's progress. */
  readonly id: string
  /** The public function that prepared it, such as `"Write.fromCalls"`; merged plans join theirs with `+`. */
  readonly operation: string
  /** The chain its calls are sent on. */
  readonly chainId: number
  /** The account it was prepared for, or `undefined` when any account may send it. */
  readonly account?: Address | undefined
  /** The `id` of the route (`via`) that rewrote its steps, or `undefined` when none did. */
  readonly via?: string | undefined
  readonly steps: ReadonlyArray<Step>
  /** Every step's calls, in order. */
  readonly calls: ReadonlyArray<Call>
  readonly requirements: ReadonlyArray<Requirement>
  readonly warnings: ReadonlyArray<Warning>
}

/**
 * One contract call.
 *
 * @stability stable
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
 * @stability stable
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
 * @stability stable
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
  /**
   * Whether the read only holds once the step before it landed. It is left out when both go in one transaction, where
   * nothing can be read between them.
   */
  readonly skipInBatch?: true | undefined
}

/**
 * What the sender needs before the plan can succeed: a balance, a token approval, or a signature the send asks for.
 *
 * @stability stable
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
  | {
    readonly kind: "signature"
    /** What is signed, for a review screen. */
    readonly description: string
    /** Who signs; the sender when unset. */
    readonly account?: Address | undefined
  }

/**
 * Something the sender should know before sending.
 *
 * @stability stable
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
 * @stability stable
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
 * @stability stable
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
 * @stability stable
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
 * @stability stable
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
 * @stability stable
 * @category guards
 * @since 0.1.0
 */
export const isPlan: (u: unknown) => u is Plan = schema.isPlan

/**
 * Types of `Plan.merge`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace merge {
  /**
   * What `Plan.merge` throws.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = PlanError.PlanError
}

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
 * const merged = Plan.merge([plan("Custom.first"), plan("Custom.second")])
 *
 * merged.operation // => "Custom.first+Custom.second"
 * merged.steps.map((step) => step.id) // => ["0.set", "1.set"]
 * ```
 *
 * @stability stable
 * @category combinators
 * @since 0.1.0
 */
export const merge = (plans: readonly [Plan, ...ReadonlyArray<Plan>]): Plan => Result.getOrThrow(internal.merge(plans))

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
 * Plan.fromJson(Plan.toJson(plan)).requirements // => [{ kind: "balance", amount: 10n }]
 * ```
 *
 * @stability stable
 * @category encoding
 * @since 0.1.0
 */
export const toJson: (value: Plan | Progress) => string = schema.toJson

/**
 * Types of `Plan.fromJson`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace fromJson {
  /**
   * What `Plan.fromJson` throws.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = PlanError.PlanError
}

/**
 * Reads a plan `Plan.toJson` wrote, checking its shape.
 *
 * **Gotchas**
 *
 * - Throws `PlanError` (`PlanInvalid`) when the text is not a plan.
 *
 * **Example** (Reading a stored plan)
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
 *   requirements: [],
 *   warnings: []
 * }
 *
 * Plan.fromJson(Plan.toJson(plan)).operation // => "Custom.first"
 * ```
 *
 * @stability stable
 * @category decoding
 * @since 0.1.0
 */
export const fromJson = (text: string): Plan => Result.getOrThrow(schema.fromJson(text))

/**
 * Types of `Plan.progressFromJson`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace progressFromJson {
  /**
   * What `Plan.progressFromJson` throws.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = PlanError.PlanError
}

/**
 * Reads progress `Plan.toJson` wrote, checking its shape.
 *
 * **Gotchas**
 *
 * - Throws `PlanError` (`PlanInvalid`) when the text is not a plan's progress.
 *
 * **Example** (Reading stored progress)
 *
 * ```ts import.meta.vitest
 * import { Plan } from "@awakened-fun/sdk"
 *
 * const progress: Plan.Progress = {
 *   plan: {
 *     id: "p1",
 *     operation: "Custom.first",
 *     chainId: 1,
 *     steps: [],
 *     calls: [],
 *     requirements: [],
 *     warnings: []
 *   },
 *   status: "pending",
 *   submitted: {},
 *   bundles: {},
 *   references: {},
 *   updatedAt: 0
 * }
 *
 * Plan.progressFromJson(Plan.toJson(progress)).status // => "pending"
 * ```
 *
 * @stability stable
 * @category decoding
 * @since 0.1.0
 */
export const progressFromJson = (text: string): Progress => Result.getOrThrow(schema.progressFromJson(text))

/**
 * Keeps progress in memory, for one process: the default storage.
 *
 * **Details**
 *
 * It keeps the 1,000 last plans that completed or failed, and every one that is pending.
 *
 * **Example** (Sharing one storage between two clients)
 *
 * ```ts
 * import { Awakened, Plan } from "@awakened-fun/sdk"
 * import { base, mainnet } from "viem/chains"
 *
 * const storage = Plan.memoryStorage()
 * const [forEthereum, forBase] = [mainnet, base].map((chain) => Awakened.make({ chain, storage }))
 * ```
 *
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export const memoryStorage: () => Storage = storage.memoryStorage

/**
 * Keeps progress in the browser's `localStorage`, under one key, so a write resumes after a reload.
 *
 * **Details**
 *
 * Every method rejects where `localStorage` is unavailable, such as Node without a storage file. It keeps the 50 last plans
 * that completed, and every other one. `list` leaves out what it cannot read, such as a plan of another version of the SDK.
 *
 * **Example** (Keeping sends across reloads)
 *
 * ```ts
 * import { Awakened, Plan } from "@awakened-fun/sdk"
 * import { mainnet } from "viem/chains"
 *
 * const awakened = Awakened.make({ chain: mainnet, wallet, storage: Plan.localStorage() })
 * ```
 *
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export const localStorage = (key: string = "awakened:plans"): Storage => storage.localStorage(key)
