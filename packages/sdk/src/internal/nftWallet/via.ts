import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as NftWallet from "../../NftWallet.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { preconditionsOf } from "../plan/precondition.ts"
import { make as makeRoute, type Route } from "../write/route.ts"
import { contextOf, walletAddress } from "./address.ts"
import { type ControlledWallet, requireWallet } from "./control.ts"
import { refuseCycle } from "./cycle.ts"
import { batches, executeCalls, explainExecution } from "./execute.ts"

// The wallet has the same address on every chain, and only the NFT's chain knows the holder it obeys.
const requireChain = ({ nft, reader }: NftContext, chainId: number) =>
  nft.chainId === chainId ? Effect.void : Effect.fail(
    new PlanError.PlanError({
      reason: new PlanError.PlanChainMismatch({ expectedChainId: nft.chainId, actualChainId: chainId }),
      ...reader.context
    })
  )

// Steps in a row that the wallet can run in one execution. One that waits starts its own, and so does one the signer
// sends itself.
const grouped = (steps: ReadonlyArray<Plan.Step>): ReadonlyArray<Arr.NonEmptyReadonlyArray<Plan.Step>> => {
  const groups: Array<Arr.NonEmptyArray<Plan.Step>> = []
  for (const step of steps) {
    const last = groups.at(-1)
    if (last === undefined || step.waitFor !== undefined || step.from !== last[0].from) groups.push([step])
    else last.push(step)
  }

  return groups
}

const executionOf = (
  context: NftContext,
  options: NftWallet.Selection,
  address: ControlledWallet["address"],
  steps: Arr.NonEmptyReadonlyArray<Plan.Step>
): Plan.Step => {
  const { nft } = context
  const [first] = steps
  const calls = executeCalls(context, options, address, Arr.flatMap(steps, (step) => step.calls))
  const preconditions = Arr.map(preconditionsOf(steps), ({ precondition }) => precondition)

  return {
    id: Arr.join(Arr.map(steps, (step) => step.id), "+"),
    description: `${
      Arr.join(Arr.map(steps, (step) => step.description), ", ")
    }, from the wallet of ${nft.address} #${nft.tokenId}`,
    calls,
    waitFor: first.waitFor,
    // One call lands or fails as a whole by itself.
    atomic: calls.length > 1 && steps.some((step) => step.atomic === true) ? true : undefined,
    preconditions: preconditions.length === 0 ? undefined : preconditions
  }
}

/**
 * How the route `id` makes a write come from the NFT's wallet: it puts the calls of the plan into executions the holder can
 * send. A route that sends them itself adds its own `send`.
 *
 * @internal
 */
export const throughWallet = (id: string, options: NftWallet.Selection) =>
  ({
    id,
    explain: [explainExecution],
    sender: Effect.fnUntraced(function*({ chainId }, awakened: Awakened.Awakened) {
      const context = yield* contextOf(awakened, options, id)
      yield* requireChain(context, chainId)

      return walletAddress(context, options)
    }),
    prepare: Effect.fnUntraced(function*(plan, { account }, awakened: Awakened.Awakened) {
      const context = yield* nftContext(awakened, options.nft, { operation: plan.operation, account })
      yield* requireChain(context, plan.chainId)
      const { address, setup } = yield* requireWallet(context, options, { earlier: [], sender: account })
      const fromWallet = plan.steps.filter((step) => step.from !== "signer")
      yield* refuseCycle(context, Arr.flatMap(fromWallet, (step) => step.calls))

      let isReady = false
      const groups = batches(context, options) ? grouped(plan.steps) : Arr.map(plan.steps, Arr.of)
      const steps = Arr.flatMap(groups, (group): ReadonlyArray<Plan.Step> => {
        if (group[0].from === "signer") return group
        const step = executionOf(context, options, address, group)
        if (isReady) return [step]
        isReady = true

        return [{ ...step, calls: [...setup, ...step.calls] }]
      })

      return {
        ...plan,
        steps,
        calls: Arr.flatMap(steps, (step) => step.calls),
        requirements: Arr.map(
          plan.requirements,
          (requirement) =>
            requirement.kind === "balance" ? { ...requirement, account: requirement.account ?? address } : requirement
        )
      }
    })
  }) satisfies Route<NftWallet.via.ErrorType>

/** @internal */
export const via = (options: NftWallet.Selection): Write.Write.Via<NftWallet.via.ErrorType> =>
  makeRoute<NftWallet.via.ErrorType>(throughWallet("NftWallet.via", options))
