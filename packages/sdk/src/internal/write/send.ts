import * as Arr from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { type Hex, isHash, type TransactionReceipt } from "viem"
import { getTransaction } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ChainError from "../../ChainError.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { withRevertOf } from "../errors/revert.ts"
import { checkPreconditions } from "../plan/precondition.ts"
import type { Reader } from "../rpc/reader.ts"
import { group } from "./bundle.ts"
import { follow, type Route } from "./route.ts"
import { type Proposal, safeOf } from "./safe.ts"
import { checkSendable } from "./sendChecks.ts"
import type { Signer } from "./signer.ts"
import { simulatableSteps, simulatePlan, simulateStep, type Target } from "./simulate.ts"
import {
  executionOf,
  followBundle,
  proposalBlock,
  receiptsOf,
  sendBundle,
  sendSequential,
  type Transport
} from "./transport.ts"
import { waitFor } from "./wait.ts"

/**
 * How a plan is sent.
 *
 * @internal
 */
export interface SendOptions {
  readonly simulate: boolean
  readonly confirmations: number
  readonly timeout?: number | undefined
  /** How long a Safe's owners have to execute each Safe transaction, in milliseconds. */
  readonly safeTimeout: number
  readonly onStep?: ((event: Write.Write.Event) => void) | undefined
  readonly mode: Write.Write.Mode
  readonly maxBundleCalls: number
  readonly paymaster?: Write.Write.Paymaster | undefined
  /** The route that sends the steps (one with `send`), and what it sees of the write. */
  readonly route?:
    | {
      readonly via: Write.Write.Via<unknown>
      readonly context: Write.Write.Via.Context
      readonly send: NonNullable<Route<AwakenedError.AwakenedError>["send"]>
    }
    | undefined
}

/**
 * What sending a plan produced.
 *
 * @internal
 */
export interface Sent {
  readonly hashes: ReadonlyArray<Hex>
  readonly receipts: ReadonlyArray<TransactionReceipt>
  /** The last EIP-5792 bundle's id, when steps went as bundles. */
  readonly bundleId: string | undefined
}

/**
 * Sends a plan's steps in order and saves its progress after every submission, so `resume` continues it.
 *
 * **Details**
 *
 * - Every step is simulated before the wallet prompt unless `simulate` is off: the steps before the first wait up
 *   front, each later one right before it is sent.
 * - Steps are sent in the groups `bundle.ts` forms: an EIP-5792 bundle when the wallet sends atomic bundles (`auto`),
 *   when `mode` is `"batch"`, or through a paymaster; otherwise one transaction per call. Only a wallet with atomic
 *   bundles groups several steps, and only a bundle of several calls asks it for atomicity: through a paymaster, a
 *   wallet without atomic bundles gets each step as a bundle of its own, and a step that must land as one batch fails
 *   before the wallet is asked. A route that sends sends each step itself, except `from: "signer"` steps.
 * - Each group waits for the previous one's receipts, so it can depend on them. A step's `waitFor` counts chain time
 *   from the block that confirmed the previous step, or from its `since`.
 * - A step's preconditions are read right before it is sent; one that changed since planning fails `PlanStale`.
 * - A holder who refuses the account upgrade a bundle needs (EIP-5792 error 5750) did not refuse the write: with `auto`
 *   the steps then go one transaction per call. A plan with a step that must land as one batch fails instead.
 * - From a Safe, the wallet answers a send with a `safeTxHash`. The step is reported `awaiting-signatures` and saved
 *   with it, and its transaction is the one that executed it, found in the Safe's logs.
 * - Resuming (`resumed`), a step submitted before is confirmed instead of sent again, unless its transactions
 *   vanished, its bundle failed, or its route reports it failed before landing. A transaction that landed as a
 *   speed-up is saved under its replacement's hash, since the node forgets the original. A Safe transaction is
 *   waited for again, never proposed twice.
 * - Saving progress is best effort: storage that is unavailable must not stop a write.
 *
 * @internal
 */
export const sendPlan = Effect.fnUntraced(
  function*(
    awakened: Awakened.Awakened,
    target: Target,
    reader: Reader,
    signer: Signer,
    plan: Plan.Plan,
    options: SendOptions,
    resumed?: Plan.Progress
  ): Effect.fn.Return<Sent, AwakenedError.AwakenedError> {
    const context = { operation: plan.operation, chainId: plan.chainId, account: signer.address, planId: plan.id }
    const { route } = options
    // A route sends as itself; only the wallet's own account can be a Safe that answers with a `safeTxHash`.
    const safe = route === undefined ? yield* safeOf(reader, signer.address) : undefined
    const transport: Transport = {
      client: target.client,
      signer,
      chainId: plan.chainId,
      context,
      timeout: options.timeout,
      safe: safe === undefined ? undefined : { account: safe, timeout: options.safeTimeout }
    }
    const emit = (event: Omit<Write.Write.Event, "planId">) =>
      Effect.sync(() => options.onStep?.({ planId: plan.id, ...event }))

    const capabilities = yield* checkSendable(transport, plan, options, resumed)
    let { atomic } = capabilities
    const maySendApart = options.mode === "auto" && options.paymaster === undefined
      && !plan.steps.some((step) => step.atomic === true && step.calls.length > 1)
    // A bundle of one call is a bundle only when asked for: otherwise a plain transaction is one prompt too.
    const asBundle = (calls: number) =>
      (atomic || options.paymaster !== undefined) &&
      (calls > 1 || options.mode === "batch" || options.paymaster !== undefined)

    let progress: Plan.Progress = resumed ?? {
      plan,
      status: "pending",
      submitted: {},
      bundles: {},
      references: {},
      updatedAt: yield* Clock.currentTimeMillis
    }
    const save = (update: Partial<Plan.Progress>) =>
      Effect.flatMap(Clock.currentTimeMillis, (updatedAt) => {
        progress = { ...progress, ...update, updatedAt }
        const saved = progress

        return Effect.ignore(Effect.tryPromise(() => awakened.config.storage.set(saved)))
      })
    const saveSubmitted = (steps: ReadonlyArray<Plan.Step>, hashes: ReadonlyArray<Hex>) =>
      save({
        submitted: { ...progress.submitted, ...Object.fromEntries(steps.map((step) => [step.id, hashes])) },
        // Hashes are saved once a step's Safe transaction executed: the transaction that executed it replaces it.
        ...(progress.safeTransactions === undefined ? {} : {
          safeTransactions: Object.fromEntries(
            Object.entries(progress.safeTransactions).filter(([id]) => !steps.some((step) => step.id === id))
          )
        })
      })
    // The owners of a Safe sign a proposal before it becomes a transaction: saved so a resume waits for it.
    const proposed = (steps: ReadonlyArray<Plan.Step>, proposal: Proposal) =>
      Effect.andThen(
        save({
          safeTransactions: {
            ...progress.safeTransactions,
            ...Object.fromEntries(steps.map((step) => [step.id, proposal]))
          }
        }),
        Effect.forEach(
          steps,
          (step) =>
            emit({ step, status: "awaiting-signatures", safeTxHash: proposal.safeTxHash, threshold: safe?.threshold }),
          { discard: true }
        )
      )

    // A resumed plan is simulated step by step: its earlier steps already changed the state.
    if (options.simulate && resumed === undefined) {
      const simulation = yield* simulatePlan(target, plan)
      const failed = simulation.steps.find((step) => !step.ok)
      if (failed?.error !== undefined) return yield* Effect.fail(failed.error)
    }
    const simulatedUpFront = resumed === undefined && options.simulate ? simulatableSteps(plan).length : 0
    yield* save({ status: "pending" })

    // What a step submitted before became: its transactions, or `undefined` when it has to be sent again.
    const resumedHashes = Effect.fnUntraced(function*(step: Plan.Step) {
      const proposal = progress.safeTransactions?.[step.id]
      const bundle = progress.bundles[step.id]
      if (proposal !== undefined && bundle === undefined && transport.safe !== undefined) {
        yield* proposed([step], proposal)

        return [...(progress.submitted[step.id] ?? []), yield* executionOf(transport, proposal)]
      }

      const submitted = progress.submitted[step.id]
      if (submitted !== undefined && submitted.length > 0) {
        const known = yield* Effect.forEach(
          submitted,
          (hash) =>
            Effect.tryPromise(() => getTransaction(target.client, { hash })).pipe(
              Effect.as(true),
              Effect.orElseSucceed(() => false)
            )
        )

        return known.every(Boolean) ? submitted : undefined
      }

      const reference = progress.references[step.id]
      if (reference !== undefined && route !== undefined) {
        return yield* follow(route.via, route.context, awakened, reference)
      }

      return bundle === undefined ? undefined : yield* followBundle(transport, bundle, proposal)
    })
    const recorded = (step: Plan.Step) =>
      progress.submitted[step.id] !== undefined || progress.bundles[step.id] !== undefined
      || progress.references[step.id] !== undefined || progress.safeTransactions?.[step.id] !== undefined

    const hashes: Array<Hex> = []
    const receipts: Array<TransactionReceipt> = []
    let bundleId: string | undefined
    let previous: { readonly steps: ReadonlyArray<Plan.Step>; readonly hashes: ReadonlyArray<Hex> } | undefined
    let current: ReadonlyArray<Plan.Step> = []
    // Neither a receipt nor a wallet's bundle status says why a transaction failed: its calls run again say it, for the
    // write's explainers.
    const failed = (error: AwakenedError.AwakenedError, step: Plan.Step, calls: ReadonlyArray<Plan.Call>) =>
      Effect.flatMap(simulateStep(target, { ...step, calls }), (cause) => Effect.fail(withRevertOf(error, cause)))
    const confirmPrevious = Effect.fnUntraced(function*(confirmations: number) {
      if (previous === undefined || previous.hashes.length === 0) return undefined

      const { steps, hashes: last } = previous
      const confirmed = yield* receiptsOf(transport, last, confirmations).pipe(
        Effect.catchReason("ChainError", "TransactionReverted", (_, error) => {
          const step = steps.at(-1)

          return step === undefined ? Effect.fail(error) : failed(error, step, step.calls.slice(-1))
        })
      )
      receipts.push(...confirmed)
      // A sped-up transaction lands under its replacement's hash, and the node forgets the original: saving the
      // replacement lets a resume find the step landed instead of sending it again.
      const landedAs = new Map(Arr.zip(last, confirmed.map((receipt) => receipt.transactionHash)))
      const relabel = (sent: ReadonlyArray<Hex>) => sent.map((hash) => landedAs.get(hash) ?? hash)
      if (last.some((hash) => landedAs.get(hash) !== hash)) {
        hashes.splice(0, hashes.length, ...relabel(hashes))
        yield* save({
          submitted: {
            ...progress.submitted,
            ...Object.fromEntries(steps.map((step) => [step.id, relabel(progress.submitted[step.id] ?? last)]))
          }
        })
      }
      for (const step of steps) yield* emit({ step, status: "confirmed", hashes: relabel(last) })
      previous = undefined

      return confirmed.at(-1)
    })
    const landed = (steps: ReadonlyArray<Plan.Step>, sent: ReadonlyArray<Hex>) => {
      hashes.push(...sent)
      // Only the last transaction needs a receipt: the ones before it were mined first.
      previous = { steps, hashes: sent.slice(-1) }
    }

    // Whether the bundle went out: `false` when the wallet cannot bundle after all and the steps may go apart.
    const sendAsBundle = Effect.fnUntraced(function*(
      members: ReadonlyArray<Plan.Step>,
      first: Plan.Step,
      calls: ReadonlyArray<Plan.Call>
    ) {
      const fromBlock = yield* proposalBlock(transport)
      const id = yield* sendBundle(transport, calls, {
        atomic: atomic && calls.length > 1,
        paymaster: options.paymaster
      }).pipe(
        Effect.catchReason(
          "WalletError",
          "WalletBatchUnsupported",
          (_, error) => maySendApart ? Effect.undefined : Effect.fail(error)
        )
      )
      if (id === undefined) return false

      bundleId = id
      yield* save({ bundles: { ...progress.bundles, ...Object.fromEntries(members.map((step) => [step.id, id])) } })
      // A Safe's wallet answers `wallet_sendCalls` with the `safeTxHash` of one Safe transaction for the bundle.
      const proposal = fromBlock !== undefined && isHash(id) ? { safeTxHash: id, fromBlock } : undefined
      if (proposal !== undefined) yield* proposed(members, proposal)
      const bundle = yield* followBundle(transport, id, proposal).pipe(
        Effect.catchReason("ChainError", "TransactionReverted", (_, error) => failed(error, first, calls))
      )
      if (bundle === undefined) {
        return yield* failed(
          new ChainError.ChainError({
            reason: new ChainError.ContractReverted({ detail: `bundle ${id} failed before any transaction landed` }),
            ...context,
            step: first.id
          }),
          first,
          calls
        )
      }

      yield* saveSubmitted(members, bundle)
      for (const step of members) yield* emit({ step, status: "submitted", hashes: bundle, bundleId: id })
      landed(members, bundle)

      return true
    })

    const run = Effect.gen(function*() {
      let remaining = plan.steps
      for (;;) {
        const [members = []] = group(remaining, {
          maxCalls: options.maxBundleCalls,
          bundled: atomic,
          alone: recorded
        })
        const [first] = members
        if (first === undefined) break

        current = members
        remaining = remaining.slice(members.length)

        if (recorded(first)) {
          const before = yield* resumedHashes(first)
          if (before !== undefined) {
            yield* confirmPrevious(1)
            yield* saveSubmitted(members, before)
            // Calls sent one at a time save each hash as it goes: a step that stopped part way sends the rest.
            const sentOneByOne = progress.bundles[first.id] === undefined
              && progress.references[first.id] === undefined
            const rest = sentOneByOne ? Arr.flatMap(members, (step) => step.calls).slice(before.length) : []
            if (rest.length === 0) {
              landed(members, before)
              continue
            }

            hashes.push(...before)
            receipts.push(...yield* receiptsOf(transport, before.slice(-1), 1))
            if (options.simulate) {
              const error = yield* simulateStep(target, { ...first, calls: rest })
              if (error !== undefined) return yield* Effect.fail(error)
            }
            const sent = yield* sendSequential(
              transport,
              rest,
              undefined,
              (submitted) => saveSubmitted(members, [...before, ...submitted]),
              (proposal) => proposed(members, proposal)
            )
            receipts.push(...sent.receipts)
            for (const step of members) yield* emit({ step, status: "submitted", hashes: [...before, ...sent.hashes] })
            landed(members, sent.hashes)
            continue
          }
        }

        const confirmed = yield* confirmPrevious(1)
        if (first.waitFor !== undefined) {
          yield* emit({ step: first, status: "waiting" })
          yield* waitFor(target.client, first.waitFor, confirmed?.blockNumber, context)
        }

        yield* checkPreconditions(reader, members, context)
        const calls = Arr.flatMap(members, (step) => step.calls)
        if (options.simulate && plan.steps.indexOf(first) >= simulatedUpFront && calls.length > 0) {
          const error = yield* simulateStep(target, { ...first, calls })
          if (error !== undefined) return yield* Effect.fail(error)
        }

        if (route !== undefined && first.from !== "signer") {
          const reference = yield* route.send(first, route.context, awakened)
          yield* save({ references: { ...progress.references, [first.id]: reference } })
          yield* emit({ step: first, status: "submitted", reference })
          const routed = yield* follow(route.via, route.context, awakened, reference)
          if (routed === undefined) {
            return yield* new PlanError.PlanError({
              reason: new PlanError.RouteFailed({ via: route.via.id, detail: "the step failed before it landed" }),
              ...context,
              step: first.id
            })
          }

          yield* saveSubmitted(members, routed)
          landed(members, routed)
          continue
        }

        if (asBundle(calls.length)) {
          if (yield* sendAsBundle(members, first, calls)) continue

          // The upgrade was refused: the wallet is not asked for it again, and the steps go one by one from here.
          atomic = false
          remaining = [...members.slice(1), ...remaining]
          current = [first]
        }

        const alone = current
        const sent = yield* sendSequential(
          transport,
          Arr.flatMap(alone, (step) => step.calls),
          alone.length === 1 ? first.gas : undefined,
          (submitted) => saveSubmitted(alone, submitted),
          (proposal) => proposed(alone, proposal)
        )
        receipts.push(...sent.receipts)
        for (const step of alone) yield* emit({ step, status: "submitted", hashes: sent.hashes })
        landed(alone, sent.hashes)
      }

      if (options.confirmations > 0) yield* confirmPrevious(options.confirmations)
    })

    yield* run.pipe(
      Effect.tapError((error) =>
        Effect.andThen(
          Effect.forEach(current, (step) => emit({ step, status: "failed", error }), { discard: true }),
          save({ status: "failed", error: error.shortMessage })
        )
      )
    )
    yield* save({ status: "completed", error: undefined })

    return { hashes, receipts, bundleId }
  }
)
