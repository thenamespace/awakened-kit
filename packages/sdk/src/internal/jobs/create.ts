import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, isAddressEqual, parseEventLogs, zeroAddress } from "viem"

import type * as Awakened from "../../Awakened.ts"
import * as JobError from "../../JobError.ts"
import type * as Jobs from "../../Jobs.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { make as makePlan } from "../plan/plan.ts"
import { blockTimestamp, probeContract } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { escrowOf, jobsAbi, orNoEscrow, readJob } from "./contract.ts"

const operation = "Jobs.create"

// The contract takes no shorter job.
const shortest = 300_000
// Its dates have 48 bits. A `Date` ends before that.
const latest = 8_640_000_000_000_000

interface Creation {
  readonly contract: Address
  readonly chainId: number
  readonly client: Address | undefined
  /** How many jobs this send makes in the same contract before this one. */
  readonly before: number
  readonly value: Jobs.Created
}

const creations = new WeakMap<Plan.Plan, Creation>()

// The pipeline asks only for plans this module made.
const creationOf = (plan: Plan.Plan): Creation => {
  const creation = creations.get(plan)
  if (creation === undefined) throw new Error("@awakened-fun/sdk: the plan was not made by Jobs.create")

  return creation
}

/** @internal */
export const create = (options: Jobs.create.Options): Write.Write<Jobs.Created, Jobs.create.ErrorType> =>
  makeWrite<Jobs.Created, Jobs.create.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender }) {
      const {
        contract,
        description,
        evaluator,
        expires,
        hook = zeroAddress,
        provider = zeroAddress,
        providerAgentId = BigInt(0)
      } = options
      const escrow = yield* escrowOf(awakened, options, { operation, account })
      const { reader } = escrow
      const { chainId, context } = reader
      yield* Effect.forEach(
        [["provider", provider], ["evaluator", evaluator], ["hook", hook]] as const,
        ([argument, address]) => requireAddress(argument, address, context),
        { discard: true }
      )
      const client = yield* sender(chainId)
      if (provider !== zeroAddress && client !== undefined && isAddressEqual(client, provider)) {
        return yield* invalidArgument("provider", provider, "nobody works for themselves here", context)
      }
      if (isAddressEqual(evaluator, zeroAddress) || isAddressEqual(evaluator, provider)) {
        return yield* invalidArgument("evaluator", evaluator, "it is an account other than the provider's", context)
      }
      if (options.providerAgentId !== undefined && options.provider === undefined) {
        return yield* invalidArgument("providerAgentId", providerAgentId, "it needs a `provider`", context)
      }

      const [counter, isHookAllowed, now] = yield* Effect.all([
        orNoEscrow(escrow, probeContract(reader, { address: contract, abi: jobsAbi, functionName: "jobCounter" })),
        orNoEscrow(
          escrow,
          probeContract(reader, { address: contract, abi: jobsAbi, functionName: "whitelistedHooks", args: [hook] })
        ),
        blockTimestamp(reader)
      ], { concurrency: "unbounded" })
      if (!isHookAllowed) return yield* invalidArgument("hook", hook, "the contract does not take it", context)
      const time = expires.getTime()
      // A date that is none is not more than anything.
      if (!(time > Number(now) * 1000 + shortest && time <= latest)) {
        return yield* invalidArgument("expires", expires, "it is more than 5 minutes from now", context)
      }

      const before = Arr.filter(earlier, (plan) => {
        const creation = creations.get(plan)

        return creation?.chainId === chainId && isAddressEqual(creation.contract, contract)
      }).length
      const plan = makePlan({
        operation,
        chainId,
        account,
        steps: [{
          id: "createJob",
          description: "Create a job",
          calls: [{
            to: contract,
            data: encodeFunctionData({
              abi: jobsAbi,
              functionName: "createJob",
              args: [provider, evaluator, Math.floor(time / 1000), description, hook, providerAgentId]
            }),
            value: BigInt(0)
          }]
        }],
        warnings: client !== undefined && isAddressEqual(client, evaluator)
          ? [{
            code: "EVALUATOR_IS_CLIENT",
            message: "The client decides alone whether the work is paid. A provider may want somebody else to decide."
          }]
          : []
      })
      creations.set(plan, { contract, chainId, client, before, value: { jobId: counter + BigInt(before + 1) } })

      return plan
    }),
    value: (plan) => creationOf(plan).value,
    // Somebody else can create one first and take the ID that was guessed.
    confirmed: Effect.fnUntraced(function*({ plan, reader, receipts }) {
      const { before, client } = creationOf(plan)
      const event = parseEventLogs({
        abi: jobsAbi,
        eventName: "JobCreated",
        logs: Arr.flatMap(receipts, (receipt) => receipt.logs)
      }).filter(({ address, args }) =>
        isAddressEqual(address, options.contract) && (client === undefined || isAddressEqual(args.client, client))
      )[before]
      if (event !== undefined) return { jobId: event.args.jobId }

      return yield* new JobError.JobError({
        reason: new JobError.JobNotFound({ detail: "the transaction landed and the contract made no job" }),
        ...reader.context,
        planId: plan.id
      })
    })
  })

/** @internal */
export const get = Effect.fn("Jobs.get")(function*(
  awakened: Awakened.Awakened,
  options: Jobs.get.Parameters
): Effect.fn.Return<Jobs.Job, Jobs.get.ErrorType> {
  return yield* readJob(yield* escrowOf(awakened, options, { operation: "Jobs.get" }), options.jobId)
})
