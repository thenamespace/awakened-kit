import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as InputError from "../../InputError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { accountAbi } from "../abis.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { make as makePlan } from "../plan/plan.ts"
import { blockTimestamp } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { contextOf, walletAddress } from "./address.ts"
import { readLock, requireFeature, requireRoot, requireWallet } from "./control.ts"

const operation = "NftWallet.lock"
const day = 86_400
const maxDays = 365

const dates = new WeakMap<Plan.Plan, Date>()

// The end of the lock, in seconds. The wallet counts its year from the block the transaction lands in, which is later.
const endOf = Effect.fnUntraced(function*(
  { days, until }: NftWallet.lock.Options,
  now: bigint,
  context: AwakenedError.Context
) {
  const seconds = until === undefined ? Math.floor(days * day) : Math.floor(until.getTime() / 1000) - Number(now)
  if (seconds > 0 && seconds <= maxDays * day) return now + BigInt(seconds)

  return yield* new InputError.InputError({
    reason: new InputError.InvalidArgument({
      argument: until === undefined ? "days" : "until",
      input: until ?? days,
      detail: `a lock ends in the future, at most ${maxDays} days from now`
    }),
    ...context
  })
})

/**
 * The step that locks the NFT's wallet, once its sender may.
 *
 * @internal
 */
export const lockStep = Effect.fnUntraced(function*(
  context: NftContext,
  options: NftWallet.lock.Options,
  plan: { readonly earlier: ReadonlyArray<Plan.Plan>; readonly sender: Address | undefined }
): Effect.fn.Return<{ readonly date: Date; readonly step: Plan.Step }, NftWallet.send.ErrorType> {
  const { nft, reader } = context
  const until = yield* endOf(options, yield* blockTimestamp(reader), reader.context)
  yield* requireFeature(context, options, { feature: operation, probe: "lockedUntil" })
  const { address, holder, setup } = yield* requireWallet(context, options, plan)
  yield* requireRoot(context, holder, plan.sender)
  const date = new Date(Number(until) * 1000)

  return {
    date,
    step: {
      id: "lockWallet",
      description: `Lock the wallet of ${nft.address} #${nft.tokenId} until ${date.toISOString()}`,
      calls: [...setup, {
        to: address,
        data: encodeFunctionData({ abi: accountAbi, functionName: "lock", args: [until] }),
        value: BigInt(0)
      }]
    }
  }
})

/** @internal */
export const lock = (options: NftWallet.lock.Options): Write.Write<NftWallet.Locked, NftWallet.send.ErrorType> =>
  makeWrite<NftWallet.Locked, NftWallet.send.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender }) {
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { chainId } = context.nft
      const { date, step } = yield* lockStep(context, options, { earlier, sender: yield* sender(chainId) })
      const plan = makePlan({ operation, chainId, account, steps: [step] })
      dates.set(plan, date)

      return plan
    }),
    value: (plan) => {
      const until = dates.get(plan)
      if (until === undefined) throw new Error("@awakened-fun/sdk: the plan was not made by NftWallet.lock")

      return { until }
    }
  })

/** @internal */
export const getLock = Effect.fn("NftWallet.getLock")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.Selection
): Effect.fn.Return<Date | null, NftWallet.ErrorType> {
  const context = yield* contextOf(awakened, options, "NftWallet.getLock")
  const until = yield* readLock(context, yield* walletAddress(context, options))

  return until ?? null
})
