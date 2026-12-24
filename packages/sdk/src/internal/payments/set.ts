import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import {
  type Address,
  decodeFunctionData,
  encodeFunctionData,
  getAbiItem,
  isAddress,
  isAddressEqual,
  toFunctionSelector,
  zeroAddress
} from "viem"

import * as AgentError from "../../AgentError.ts"
import * as InputError from "../../InputError.ts"
import type * as Payments from "../../Payments.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi } from "../abis.ts"
import { explainGuess, planAgent } from "../identity/planAgent.ts"
import type { NftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { isWalletCreated, requireSingleOwner, walletAddress } from "../nftWallet/address.ts"
import { createCall, createsWallet } from "../nftWallet/create.ts"
import { make as makePlan } from "../plan/plan.ts"
import type { Explainer } from "../write/explain.ts"
import { make as makeWrite, type PlanContext } from "../write/write.ts"
import { askPermission, type Permission, unsignedPermission } from "./signature.ts"

const operation = "Payments.set"

interface Request {
  readonly context: NftContext
  readonly agentId: bigint
  readonly to: Address
  readonly isWallet: boolean
  /** The step, once `to` allowed it. */
  readonly stepWith: (permission: Permission) => Plan.Step
}

const requests = new WeakMap<Plan.Plan, Request>()

// The pipeline asks only for plans this module made.
const requestOf = (plan: Plan.Plan): Request => {
  const request = requests.get(plan)
  if (request === undefined) throw new Error("@awakened-fun/sdk: the plan was not made by Payments.set")

  return request
}

// Who receives, whether that is the NFT's own wallet, and the call that creates the wallet when it does not exist: the
// registry asks the wallet itself whether the holder's signature counts.
const receiverOf = Effect.fnUntraced(function*(context: NftContext, options: Payments.set.Options, plan: PlanContext) {
  const { nft, reader } = context
  const { to } = options
  if (to !== undefined && (!isAddress(to) || isAddressEqual(to, zeroAddress))) {
    return yield* new InputError.InputError({
      reason: new InputError.InvalidArgument({
        argument: "to",
        input: to,
        detail: "`Payments.clear` removes the payment address"
      }),
      ...reader.context
    })
  }

  const wallet = walletAddress(context, { nft })
  if (to !== undefined && !isAddressEqual(to, wallet)) return { address: to, isWallet: false, calls: [] }

  yield* requireSingleOwner(context, yield* readToken(context))
  const exists = createsWallet(plan.earlier, wallet) || (yield* isWalletCreated(context, wallet))

  return { address: wallet, isWallet: true, calls: exists ? [] : [createCall(context, { nft })] }
})

const setSelector = toFunctionSelector(getAbiItem({ abi: adapterAbi, name: "setAgentWallet" }))

// The address the plan sets, unless it sets several: the revert does not say which one it is about.
const receiverIn = (plan: Plan.Plan): Address | undefined => {
  const addresses = Arr.flatMap(plan.calls, ({ data }) => {
    if (!data.startsWith(setSelector)) return []
    const { args, functionName } = decodeFunctionData({ abi: adapterAbi, data })

    return functionName === "setAgentWallet" ? [args[1]] : []
  })

  return addresses.length === 1 ? addresses[0] : undefined
}

// The registry reverts with text for both.
const explainSignature: Explainer<AgentError.AgentError> = ({ context, error, plan, revert }) => {
  const message = revert.errorName === "Error" ? revert.args?.[0] : undefined
  const reason = message === "expired"
    ? new AgentError.SignatureExpired({ cause: error })
    : message === "invalid wallet sig"
    ? new AgentError.SignatureRequired({ address: receiverIn(plan), cause: error })
    : undefined

  return Effect.succeed(
    reason === undefined ? Option.none() : Option.some(new AgentError.AgentError({ reason, ...context }))
  )
}

/** @internal */
export const set = (
  options: Payments.set.Options
): Write.Write<Payments.Receiver, Payments.set.ErrorType> =>
  makeWrite<Payments.Receiver, Payments.set.ErrorType>({
    operation,
    options,
    explain: [explainGuess, explainSignature],
    plan: Effect.fnUntraced(function*(planContext) {
      const { account } = planContext
      const { agentId, context, preconditions } = yield* planAgent(planContext, options, operation)
      const { contracts, nft, reader } = context
      const receiver = yield* receiverOf(context, options, planContext)
      const to = receiver.address
      const signsItself = receiver.isWallet || account === undefined || isAddressEqual(to, account)
      if (options.signer === undefined && !signsItself) {
        return yield* new AgentError.AgentError({
          reason: new AgentError.SignatureRequired({ address: to }),
          ...reader.context
        })
      }

      const stepWith = ({ deadline, signature }: Permission): Plan.Step => ({
        id: "setPaymentAddress",
        description: `Send the payments of agent ${agentId} to ${to}`,
        preconditions,
        calls: [...receiver.calls, {
          to: contracts.adapter,
          data: encodeFunctionData({
            abi: adapterAbi,
            functionName: "setAgentWallet",
            args: [agentId, to, deadline, signature]
          }),
          value: BigInt(0)
        }]
      })
      const plan = makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [stepWith(yield* unsignedPermission(reader))],
        requirements: [{
          kind: "signature",
          description: `Allow agent ${agentId} to send its payments to ${to}`,
          account: receiver.isWallet ? account : to
        }]
      })
      requests.set(plan, { context, agentId, to, isWallet: receiver.isWallet, stepWith })

      return plan
    }),
    sign: Effect.fnUntraced(function*(plan, wallet) {
      const { context, stepWith, ...request } = requestOf(plan)
      const step = stepWith(yield* askPermission(context, { ...request, signer: options.signer, wallet }))

      return { ...plan, steps: [step], calls: step.calls }
    }),
    value: (plan) => ({ address: requestOf(plan).to })
  })
