import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { accountRegistryAbi } from "../abis.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"
import { accountArgs, requireSingleOwner, walletAddress } from "./address.ts"

const operation = "NftWallet.create"

const wallets = new WeakMap<Plan.Plan, Address>()

/**
 * Whether one of `plans` creates the wallet, for the writes after it in the same send.
 *
 * @internal
 */
export const createsWallet = (plans: ReadonlyArray<Plan.Plan>, address: Address): boolean =>
  plans.some((plan) => wallets.get(plan) === address)

/**
 * The call that creates the NFT's wallet. On a wallet that exists it changes nothing.
 *
 * @internal
 */
export const createCall = (context: NftContext, options: NftWallet.Selection): Plan.Call => ({
  to: context.contracts.accountRegistry,
  data: encodeFunctionData({
    abi: accountRegistryAbi,
    functionName: "createAccount",
    args: accountArgs(context, options)
  }),
  value: BigInt(0)
})

/** @internal */
export const create = (
  options: NftWallet.Selection
): Write.Write<NftWallet.Created, AwakenedError.AwakenedError> =>
  makeWrite<NftWallet.Created, AwakenedError.AwakenedError>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened }) {
      const context = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation, account }))
      const { nft } = context
      yield* requireSingleOwner(context, yield* readToken(context))
      const address = yield* walletAddress(context, options)
      const plan = makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "createWallet",
          description: `Create the wallet ${address} of ${nft.address} #${nft.tokenId}`,
          calls: [createCall(context, options)]
        }]
      })
      wallets.set(plan, address)

      return plan
    }),
    value: (plan) => {
      const address = wallets.get(plan)
      if (address === undefined) throw new Error("@awakened/sdk: the plan was not made by NftWallet.create")

      return { address }
    }
  })
