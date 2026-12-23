import * as Effect from "effect/Effect"
import { encodeFunctionData, erc20Abi, isAddressEqual, isHex, maxUint256, zeroAddress } from "viem"

import type * as InputError from "../../InputError.ts"
import * as JobError from "../../JobError.ts"
import type * as Jobs from "../../Jobs.ts"
import type * as Write from "../../Write.ts"
import { invalidArgument, requireAddress, requireHash } from "../errors/invalidArgument.ts"
import { probeContract, readContract } from "../rpc/readContract.ts"
import { change, type Current } from "./change.ts"
import { jobsAbi, orNoEscrow } from "./contract.ts"

// The time the contract leaves an evaluator after the job's own time is over.
const gracePeriod = 3_600_000

const requireHookData = Effect.fnUntraced(function*(
  { reader }: Current,
  hookData: string = "0x"
) {
  if (isHex(hookData)) return hookData

  return yield* invalidArgument("hookData", hookData, "it is no hex", reader.context)
})

const requirePrice = Effect.fnUntraced(function*(
  { reader }: Current,
  { amount, token }: Jobs.Price
): Effect.fn.Return<void, InputError.InputError> {
  yield* requireAddress("price.token", token, reader.context)
  if (amount < BigInt(0) || amount > maxUint256) {
    return yield* invalidArgument("price.amount", amount, "no token has that amount", reader.context)
  }
})

/** @internal */
export const setProvider = (options: Jobs.setProvider.Options): Write.Write<void, Jobs.setProvider.ErrorType> =>
  change(options, {
    name: "setProvider",
    description: `Give ${options.provider} the`,
    roles: () => ["client"],
    isReady: ({ isLate, job }) => job.status === "open" && !isLate && job.provider === null,
    calls: Effect.fnUntraced(function*({ contract, job, reader }) {
      const { jobId, provider, providerAgentId = BigInt(0) } = options
      yield* requireAddress("provider", provider, reader.context)
      if ([zeroAddress, job.client, job.evaluator].some((address) => isAddressEqual(address, provider))) {
        return yield* invalidArgument(
          "provider",
          provider,
          "it is an account that is neither the client nor the evaluator",
          reader.context
        )
      }

      return [{
        to: contract,
        data: encodeFunctionData({
          abi: jobsAbi,
          functionName: "setProvider",
          args: [jobId, provider, providerAgentId]
        })
      }]
    })
  })

/** @internal */
export const setPrice = (options: Jobs.setPrice.Options): Write.Write<void, Jobs.setPrice.ErrorType> =>
  change(options, {
    name: "setPrice",
    description: "Name the price of",
    roles: () => ["provider"],
    isReady: ({ isLate, job }) => job.status === "open" && !isLate,
    calls: Effect.fnUntraced(function*(current) {
      const { contract, reader } = current
      const { hookData, jobId, price } = options
      yield* requirePrice(current, price)
      const isAllowed = yield* orNoEscrow(
        current,
        probeContract(reader, {
          address: contract,
          abi: jobsAbi,
          functionName: "allowedPaymentTokens",
          args: [price.token]
        })
      )
      if (!isAllowed) {
        return yield* invalidArgument("price.token", price.token, "the contract does not take it", reader.context)
      }

      return [{
        to: contract,
        data: encodeFunctionData({
          abi: jobsAbi,
          functionName: "setBudget",
          args: [jobId, price.token, price.amount, yield* requireHookData(current, hookData)]
        })
      }]
    })
  })

/** @internal */
export const fund = (options: Jobs.fund.Options): Write.Write<void, Jobs.fund.ErrorType> =>
  change(options, {
    name: "fund",
    description: "Pay the price into the escrow of",
    roles: () => ["client"],
    isReady: ({ isLate, job }) => job.status === "open" && !isLate && job.provider !== null,
    calls: Effect.fnUntraced(function*(current) {
      const { contract, job, reader } = current
      const { hookData, jobId, price } = options
      yield* requirePrice(current, price)
      if (job.price === null || !isAddressEqual(job.price.token, price.token) || job.price.amount !== price.amount) {
        return yield* new JobError.JobError({
          reason: new JobError.PriceChanged({
            jobId,
            token: job.price?.token ?? null,
            amount: job.price?.amount ?? BigInt(0)
          }),
          ...reader.context
        })
      }
      const { amount, token } = price
      const allowance = yield* readContract(reader, {
        address: token,
        abi: erc20Abi,
        functionName: "allowance",
        args: [job.client, contract]
      })
      const pay = {
        to: contract,
        data: encodeFunctionData({
          abi: jobsAbi,
          functionName: "fund",
          args: [jobId, token, amount, yield* requireHookData(current, hookData)]
        })
      }

      return allowance >= amount
        ? [pay]
        : [
          { to: token, data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [contract, amount] }) },
          pay
        ]
    })
  })

/** @internal */
export const submit = (options: Jobs.submit.Options): Write.Write<void, Jobs.submit.ErrorType> =>
  change(options, {
    name: "submit",
    description: "Hand in the work of",
    roles: () => ["provider"],
    // Work that costs nothing needs no payment first.
    isReady: ({ isLate, job }) =>
      !isLate && (job.status === "funded" || (job.status === "open" && (job.price?.amount ?? BigInt(0)) === BigInt(0))),
    calls: Effect.fnUntraced(function*(current) {
      const { contract, reader } = current
      const { hookData, jobId } = options

      return [{
        to: contract,
        data: encodeFunctionData({
          abi: jobsAbi,
          functionName: "submit",
          args: [
            jobId,
            yield* requireHash("deliverable", options.deliverable, reader.context),
            yield* requireHookData(current, hookData)
          ]
        })
      }]
    })
  })

const decide = (functionName: "complete" | "reject", { hookData, jobId, reason }: Jobs.complete.Options) =>
  Effect.fnUntraced(function*(current: Current) {
    const { contract, reader } = current

    return [{
      to: contract,
      data: encodeFunctionData({
        abi: jobsAbi,
        functionName,
        args: [
          jobId,
          yield* requireHash("reason", reason, reader.context),
          yield* requireHookData(current, hookData)
        ]
      })
    }]
  })

/** @internal */
export const complete = (options: Jobs.complete.Options): Write.Write<void, Jobs.complete.ErrorType> =>
  change(options, {
    name: "complete",
    description: "Accept the work and pay the provider of",
    roles: () => ["evaluator"],
    isReady: ({ job }) => job.status === "submitted",
    calls: decide("complete", options)
  })

/** @internal */
export const reject = (options: Jobs.reject.Options): Write.Write<void, Jobs.reject.ErrorType> =>
  change(options, {
    name: "reject",
    description: "End without payment",
    roles: ({ status }) => status === "open" ? ["client", "provider"] : ["evaluator"],
    isReady: ({ job }) => ["open", "funded", "submitted"].includes(job.status),
    calls: decide("reject", options)
  })

/** @internal */
export const refund = (options: Jobs.refund.Options): Write.Write<void, Jobs.refund.ErrorType> =>
  change(options, {
    name: "refund",
    description: "Send the client the money of",
    roles: () => [],
    isReady: ({ job }) => ["open", "funded", "submitted"].includes(job.status),
    calls: Effect.fnUntraced(function*({ contract, job, now, reader }) {
      const { jobId } = options
      const date = job.status === "submitted" ? new Date(job.expires.getTime() + gracePeriod) : job.expires
      if (now < date) {
        return yield* new JobError.JobError({
          reason: new JobError.RefundTooEarly({ jobId, date }),
          ...reader.context
        })
      }

      return [{
        to: contract,
        data: encodeFunctionData({ abi: jobsAbi, functionName: "claimRefund", args: [jobId] })
      }]
    })
  })
