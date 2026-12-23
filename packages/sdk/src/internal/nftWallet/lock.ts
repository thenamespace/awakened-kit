import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, isAddressEqual } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as InputError from "../../InputError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import * as NftWalletError from "../../NftWalletError.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { accountAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { make as makePlan } from "../plan/plan.ts"
import { blockTimestamp, probeContract } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { contextOf, walletAddress } from "./address.ts"
import { nftsAbove, readLock, requireWallet } from "./control.ts"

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

// A contract of the app's own may have no lock, and the call would then do nothing or something else.
const requireLock = Effect.fnUntraced(function*(
  { contracts, reader }: NftContext,
  { implementation = contracts.accountImplementation }: NftWallet.Selection
): Effect.fn.Return<void, NftWalletError.NftWalletError | ReadError> {
  if (isAddressEqual(implementation, contracts.accountImplementation)) return
  const answer = yield* probeContract(reader, {
    address: implementation,
    abi: accountAbi,
    functionName: "lockedUntil"
  })
  if (answer !== undefined) return

  return yield* new NftWalletError.NftWalletError({
    reason: new NftWalletError.NotSupportedByWallet({ feature: operation, implementation }),
    ...reader.context
  })
})

// Accounts the holder allowed can send from the wallet, and only the holder can lock it: the one at the end, when the NFT
// is in the wallet of another NFT.
const requireRoot = Effect.fnUntraced(function*(
  context: NftContext,
  holder: Address | null,
  sender: Address | undefined
): Effect.fn.Return<void, AgentError.AgentError | ReadError> {
  if (holder === null || sender === undefined) return
  const { root } = yield* nftsAbove(context, holder)
  if (isAddressEqual(root, sender)) return

  return yield* new AgentError.AgentError({
    reason: new AgentError.NotHolder({ sender, holder: root, detail: "only the holder can lock the wallet" }),
    ...context.reader.context,
    account: sender
  })
})

/** @internal */
export const lock = (options: NftWallet.lock.Options): Write.Write<NftWallet.Locked, NftWallet.send.ErrorType> =>
  makeWrite<NftWallet.Locked, NftWallet.send.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender }) {
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft, reader } = context
      const until = yield* endOf(options, yield* blockTimestamp(reader), reader.context)
      yield* requireLock(context, options)
      const from = yield* sender(nft.chainId)
      const { address, holder, setup } = yield* requireWallet(context, options, { earlier, sender: from })
      yield* requireRoot(context, holder, from)

      const date = new Date(Number(until) * 1000)
      const plan = makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "lockWallet",
          description: `Lock the wallet of ${nft.address} #${nft.tokenId} until ${date.toISOString()}`,
          calls: [...setup, {
            to: address,
            data: encodeFunctionData({ abi: accountAbi, functionName: "lock", args: [until] }),
            value: BigInt(0)
          }]
        }]
      })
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
