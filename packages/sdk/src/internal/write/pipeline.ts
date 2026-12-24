import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import { type Address, isAddressEqual } from "viem"
import { waitForTransactionReceipt } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { clientOf } from "../awakened/awakened.ts"
import { fromViem } from "../errors/fromViem.ts"
import { make as makeReader, on } from "../rpc/reader.ts"
import { explain } from "./explain.ts"
import { withPlanLock } from "./planLock.ts"
import { getProgress } from "./progress.ts"
import type { IfMissing } from "./recorded.ts"
import { context as routeContext, routeOf } from "./route.ts"
import { sendPlan } from "./send.ts"
import { resolveSigner } from "./signer.ts"
import { estimatePlan, simulatePlan, type Target } from "./simulate.ts"
import { accountOf, type Input, planInput, type PlanOptions, type Prepared, remember } from "./tuple.ts"

/**
 * How `send` and `resume` send.
 *
 * @internal
 */
export interface SendOptions extends PlanOptions {
  readonly simulate?: boolean | undefined
  readonly confirmations?: number | undefined
  readonly timeout?: number | undefined
  readonly safeTimeout?: number | undefined
  readonly onStep?: ((event: Write.Write.Event) => void) | undefined
  readonly mode?: Write.Write.Mode | undefined
  readonly maxBundleCalls?: number | undefined
  readonly paymaster?: Write.Write.Paymaster | undefined
  readonly ifMissing?: IfMissing | undefined
}

const targetOf = (awakened: Awakened.Awakened, plan: Plan.Plan, account: Address | undefined) =>
  Effect.fromResult(
    Result.all({
      client: clientOf(awakened, plan.chainId),
      reader: Result.flatMap(makeReader(awakened, {}, { operation: plan.operation, account }), (reader) =>
        on(reader, plan.chainId))
    })
  ).pipe(
    Effect.map(({ client, reader }) => ({
      reader,
      target: { client, chainId: plan.chainId, account, operation: plan.operation } satisfies Target
    }))
  )

/**
 * The plan of a write or of writes merged in order, as the route (`via`) rewrites it.
 *
 * @internal
 */
export const prepare = (
  awakened: Awakened.Awakened,
  input: Input,
  options: PlanOptions
): Effect.Effect<Plan.Plan, AwakenedError.AwakenedError> =>
  planInput(awakened, input, options).pipe(Effect.map(remember), Effect.withSpan("Write.prepare"))

// Nobody has signed the plan yet, and that is all this failure says: the contract checked everything before it.
const isUnsigned = (error: AwakenedError.AwakenedError, plan: Plan.Plan): boolean =>
  error.reason._tag === "SignatureRequired" && plan.requirements.some(({ kind }) => kind === "signature")

/**
 * Simulates a write or a plan without sending it. A failing step's error is explained as a send's would be.
 *
 * @internal
 */
export const simulate = Effect.fn("Write.simulate")(function*(
  awakened: Awakened.Awakened,
  input: Input,
  options: PlanOptions
): Effect.fn.Return<Plan.Simulation, AwakenedError.AwakenedError> {
  const account = accountOf(awakened, options)
  const { explanation, plan } = yield* planInput(awakened, input, options)
  const { reader, target } = yield* targetOf(awakened, plan, account ?? plan.account)
  const simulation = yield* simulatePlan(target, plan)
  const steps = yield* Effect.forEach(
    simulation.steps,
    (step): Effect.Effect<Plan.Simulation["steps"][number]> =>
      step.error === undefined
        ? Effect.succeed(step)
        : Effect.map(
          explain(step.error, plan, reader, explanation),
          (error) => isUnsigned(error, plan) ? { id: step.id, ok: true } : { ...step, error }
        )
  )

  return { ok: steps.every(({ ok }) => ok), plan, steps }
})

/**
 * The gas and value sending a write or a plan takes.
 *
 * @internal
 */
export const estimateGas = Effect.fn("Write.estimateGas")(function*(
  awakened: Awakened.Awakened,
  input: Input,
  options: PlanOptions
): Effect.fn.Return<Plan.Estimate, AwakenedError.AwakenedError> {
  const account = accountOf(awakened, options)
  const { explanation, plan } = yield* planInput(awakened, input, options)
  const { reader, target } = yield* targetOf(awakened, plan, account ?? plan.account)

  return yield* estimatePlan(
    target,
    plan,
    (error) =>
      Effect.flatMap(
        explain(error, plan, reader, explanation),
        (error) => isUnsigned(error, plan) ? Effect.void : Effect.fail(error)
      )
  )
})

const sendPrepared = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  prepared: Prepared,
  options: SendOptions,
  resumed?: Plan.Progress
): Effect.fn.Return<Write.Write.Result<unknown>, AwakenedError.AwakenedError> {
  const { mayBeEmpty = false, plan: unsigned, sign } = prepared
  const context = { operation: unsigned.operation, chainId: unsigned.chainId, planId: unsigned.id }
  yield* Effect.annotateCurrentSpan({
    "awakened.operation": unsigned.operation,
    "awakened.chain_id": unsigned.chainId,
    "awakened.plan_id": unsigned.id
  })
  if (sign === undefined && unsigned.requirements.some(({ kind }) => kind === "signature")) {
    return yield* new PlanError.PlanError({ reason: new PlanError.PlanUnsigned({}), ...context })
  }
  const withoutSending = Effect.fnUntraced(function*({ confirm, plan, value }: Prepared) {
    const { reader } = yield* targetOf(awakened, plan, plan.account)

    return {
      value: confirm === undefined ? value : yield* confirm({ receipts: [], reader }),
      plan,
      hash: "0x",
      hashes: [],
      receipts: []
    } as const
  })
  if (unsigned.calls.length === 0 && mayBeEmpty && sign === undefined) return yield* withoutSending(prepared)
  if (unsigned.calls.length === 0 && !mayBeEmpty) {
    return yield* new PlanError.PlanError({
      reason: new PlanError.PlanInvalid({ detail: "the plan has nothing to send" }),
      ...context
    })
  }

  // Steps a route sent are known only to that route; its plan's account may be the route's too.
  if (resumed !== undefined && options.via === undefined && Object.keys(resumed.references).length > 0) {
    return yield* new PlanError.PlanError({ reason: new PlanError.PlanRouteRequired({}), ...context })
  }

  const via = options.via === undefined ? undefined : routeOf(options.via)
  // The route puts its account in when a plan is prepared: too late now, and the calls would come from the signer.
  if (via?.prepare !== undefined && unsigned.via !== via.id) {
    return yield* new PlanError.PlanError({
      reason: new PlanError.PlanInvalid({
        detail: `the plan was not prepared with \`via\` "${via.id}": prepare it again`
      }),
      ...context
    })
  }

  const signer = yield* resolveSigner(awakened, unsigned.chainId, options.account)
  // A route that acts as another account (`sender`, such as the NFT's own wallet) prepares plans for that account.
  const sender = via?.sender
  const routedAs = unsigned.account === undefined || sender === undefined
      || isAddressEqual(unsigned.account, signer.address)
    ? undefined
    : yield* Effect.flatMap(
      routeContext(awakened, unsigned.chainId, signer.address),
      (viaContext) => sender(viaContext, awakened)
    )
  if (
    unsigned.account !== undefined && !isAddressEqual(unsigned.account, signer.address) &&
    (routedAs === undefined || !isAddressEqual(unsigned.account, routedAs))
  ) {
    return yield* new PlanError.PlanError({
      reason: new PlanError.PlanAccountMismatch({ expected: unsigned.account, actual: signer.address }),
      ...context
    })
  }

  const ready = sign === undefined ? prepared : yield* sign(signer)
  if (ready.plan.calls.length === 0) return yield* withoutSending(ready)

  const { confirm, explanation, plan, value } = ready
  const { reader, target } = yield* targetOf(awakened, plan, signer.address)
  const send = via?.send
  const route = options.via === undefined || send === undefined ? undefined : {
    via: options.via,
    context: yield* routeContext(awakened, plan.chainId, signer.address),
    send
  }
  const sent = yield* sendPlan(awakened, target, reader, signer, plan, {
    simulate: options.simulate ?? awakened.config.simulate,
    confirmations: options.confirmations ?? 1,
    timeout: options.timeout,
    // Owners of a multisig sign when they can: a day, and `Write.resume` waits again after that.
    safeTimeout: options.safeTimeout ?? 86_400_000,
    onStep: options.onStep,
    mode: options.mode ?? "auto",
    // MetaMask's limit; other wallets take more, which `maxBundleCalls` allows.
    maxBundleCalls: options.maxBundleCalls ?? 10,
    paymaster: options.paymaster,
    ifMissing: options.ifMissing ?? "wait",
    route
  }, resumed).pipe(
    Effect.catch((error) => Effect.flatMap(explain(error, plan, reader, explanation), Effect.fail))
  )

  // Only the last transaction of each group was waited for; a value read from receipts needs every one.
  const confirmed = confirm === undefined ? value : yield* Effect.flatMap(
    Effect.forEach(sent.hashes, (hash) => {
      const known = sent.receipts.find((receipt) => receipt.transactionHash === hash)

      return known === undefined
        ? Effect.tryPromise({
          try: (signal) => waitForTransactionReceipt(target.client, { hash, signal }),
          catch: (cause) => fromViem(cause, { ...context, functionName: "eth_getTransactionReceipt" })
        })
        : Effect.succeed(known)
    }),
    (receipts) => confirm({ receipts, reader })
  )

  return {
    value: confirmed,
    plan,
    // A route without `status` never says which transactions it sent.
    hash: sent.hashes.at(-1) ?? "0x",
    hashes: sent.hashes,
    receipts: sent.receipts,
    bundleId: sent.bundleId
  }
})

/**
 * Prepares, simulates and sends a write, writes merged in order, or a plan.
 *
 * @internal
 */
export const send = (
  awakened: Awakened.Awakened,
  input: Input,
  options: SendOptions
): Effect.Effect<Write.Write.Result<unknown>, AwakenedError.AwakenedError> =>
  planInput(awakened, input, options).pipe(
    Effect.flatMap((prepared) => {
      const context = { operation: "Write.send", planId: prepared.plan.id }

      return Arr.reduce(
        [context.planId, ...prepared.exclusive ?? []],
        sendPrepared(awakened, prepared, options),
        (effect, name) => withPlanLock(name, context, effect)
      )
    }),
    Effect.withSpan("Write.send")
  )

/**
 * Continues a plan sent before from its saved progress: confirms the steps it submitted and sends the rest. Steps a
 * route sent need the same route (`via`), or it fails with `PlanRouteRequired`.
 *
 * @internal
 */
export const resume = Effect.fn("Write.resume")(function*(
  awakened: Awakened.Awakened,
  target: { readonly id: string } | Plan.Progress,
  options: SendOptions
): Effect.fn.Return<Write.Write.Result<void>, AwakenedError.AwakenedError> {
  const operation = "Write.resume"
  const id = "plan" in target ? target.plan.id : target.id
  const result = yield* withPlanLock(
    id,
    { operation, planId: id },
    Effect.gen(function*() {
      // Another send may have moved on since the app read its progress.
      const saved = "plan" in target
        ? yield* Effect.orElseSucceed(getProgress(awakened, id, operation), () => target)
        : yield* getProgress(awakened, id, operation)
      const progress = "plan" in target && target.updatedAt >= saved.updatedAt ? target : saved

      return yield* sendPrepared(
        awakened,
        { plan: progress.plan, value: undefined, explanation: { explainers: [] } },
        options,
        progress
      )
    })
  )

  return { ...result, value: undefined }
})
