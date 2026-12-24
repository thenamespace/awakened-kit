import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { type Address as ViemAddress, type Hex as ViemHex, isAddress, isHex } from "viem"

import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"

// Plans and their progress cross process boundaries as JSON (storage, a server preparing for a browser), so their
// shape is checked when read back. bigints are written as decimal strings.

const Address = Schema.String.pipe(
  Schema.refine((s): s is ViemAddress => isAddress(s, { strict: false }), { expected: "an address" })
)
const Hex = Schema.String.pipe(Schema.refine((s): s is ViemHex => isHex(s), { expected: "hex data" }))

const Call = Schema.Struct({ to: Address, data: Hex, value: Schema.BigInt })

const Step = Schema.Struct({
  id: Schema.String,
  description: Schema.String,
  calls: Schema.Array(Call),
  waitFor: Schema.optional(Schema.Struct({ seconds: Schema.BigInt, since: Schema.optional(Schema.BigInt) })),
  from: Schema.optional(Schema.Literal("signer")),
  gas: Schema.optional(Schema.BigInt),
  atomic: Schema.optional(Schema.Literal(true)),
  preconditions: Schema.optional(
    Schema.Array(Schema.Struct({
      description: Schema.String,
      to: Address,
      data: Hex,
      result: Hex,
      skipInBatch: Schema.optional(Schema.Literal(true))
    }))
  )
})

const Requirement = Schema.Union([
  Schema.Struct({
    kind: Schema.Literal("balance"),
    amount: Schema.BigInt,
    token: Schema.optional(Address),
    account: Schema.optional(Address)
  }),
  Schema.Struct({ kind: Schema.Literal("approval"), token: Address, spender: Address, amount: Schema.BigInt }),
  Schema.Struct({
    kind: Schema.Literal("signature"),
    description: Schema.String,
    account: Schema.optional(Address)
  })
])

const PlanSchema = Schema.Struct({
  id: Schema.String,
  operation: Schema.String,
  chainId: Schema.Number,
  account: Schema.optional(Address),
  via: Schema.optional(Schema.String),
  steps: Schema.Array(Step),
  calls: Schema.Array(Call),
  requirements: Schema.Array(Requirement),
  warnings: Schema.Array(Schema.Struct({ code: Schema.String, message: Schema.String }))
})

const ProgressSchema = Schema.Struct({
  plan: PlanSchema,
  status: Schema.Literals(["pending", "completed", "failed"]),
  submitted: Schema.Record(Schema.String, Schema.Array(Hex)),
  bundles: Schema.Record(Schema.String, Schema.String),
  references: Schema.Record(Schema.String, Schema.String),
  safeTransactions: Schema.optional(
    Schema.Record(Schema.String, Schema.Struct({ safeTxHash: Hex, fromBlock: Schema.BigInt }))
  ),
  error: Schema.optional(Schema.String),
  updatedAt: Schema.Number
})

const PlanJson = Schema.fromJsonString(Schema.toCodecJson(PlanSchema))
const ProgressJson = Schema.fromJsonString(Schema.toCodecJson(ProgressSchema))

const invalid = (cause: unknown) =>
  new PlanError.PlanError({ reason: new PlanError.PlanInvalid({ cause }), operation: "Plan.fromJson" })

/**
 * Whether a value has the shape of a plan.
 *
 * @internal
 */
export const isPlan: (u: unknown) => u is Plan.Plan = Schema.is(PlanSchema)

/**
 * A plan or its progress as JSON, bigints as decimal strings.
 *
 * @internal
 */
export const toJson = (value: Plan.Plan | Plan.Progress): string =>
  "plan" in value ? Schema.encodeSync(ProgressJson)(value) : Schema.encodeSync(PlanJson)(value)

// An app shows `calls` and sends `steps`: in text from elsewhere they could differ. Progress is kept by step id.
const consistent = (plan: Plan.Plan): string | undefined => {
  const ids = new Set(plan.steps.map(({ id }) => id))
  if (ids.size !== plan.steps.length) return "two of its steps have one id"
  const calls = plan.steps.flatMap((step) => step.calls)
  const isSame = calls.length === plan.calls.length && calls.every(({ data, to, value }, index) => {
    const call = plan.calls[index]

    return call?.to === to && call.data === data && call.value === value
  })

  return isSame ? undefined : "its calls are not the calls of its steps"
}

const checked = <A>(value: A, plan: Plan.Plan): Result.Result<A, PlanError.PlanError> => {
  const detail = consistent(plan)

  return detail === undefined ? Result.succeed(value) : Result.fail(
    new PlanError.PlanError({ reason: new PlanError.PlanInvalid({ detail }), operation: "Plan.fromJson" })
  )
}

/**
 * The plan `toJson` wrote, or `PlanInvalid`.
 *
 * @internal
 */
export const fromJson = (text: string): Result.Result<Plan.Plan, PlanError.PlanError> =>
  Schema.decodeUnknownResult(PlanJson)(text).pipe(
    Result.mapError(invalid),
    Result.flatMap((plan) => checked(plan, plan))
  )

/**
 * The progress `toJson` wrote, or `PlanInvalid`.
 *
 * @internal
 */
export const progressFromJson = (text: string): Result.Result<Plan.Progress, PlanError.PlanError> =>
  Schema.decodeUnknownResult(ProgressJson)(text).pipe(
    Result.mapError(invalid),
    Result.flatMap((progress) => checked(progress, progress.plan))
  )
