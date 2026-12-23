import * as Effect from "effect/Effect"
import { type Address, isAddressEqual, maxUint256, parseAbi, zeroAddress } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import type * as InputError from "../../InputError.ts"
import * as JobError from "../../JobError.ts"
import type * as Jobs from "../../Jobs.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { probeContract } from "../rpc/readContract.ts"
import { type Reader, readerOn } from "../rpc/reader.ts"

/**
 * The contract the authors of ERC-8183 publish (`erc-8183/base-contracts`). Its functions differ from the ERC's older text.
 *
 * @internal
 */
export const jobsAbi = parseAbi([
  "struct Job { address client; uint8 status; address provider; uint48 expiredAt; address evaluator; uint48 submittedAt; uint256 budget; address hook; address paymentToken; uint256 providerAgentId; string description; uint256 settledAmount; address payoutReceiver; }",
  "function createJob(address provider, address evaluator, uint48 expiredAt, string description, address hook, uint256 providerAgentId) returns (uint256 jobId)",
  "function setProvider(uint256 jobId, address provider, uint256 agentId)",
  "function setBudget(uint256 jobId, address token, uint256 amount, bytes optParams)",
  "function fund(uint256 jobId, address expectedToken, uint256 expectedBudget, bytes optParams)",
  "function submit(uint256 jobId, bytes32 deliverable, bytes optParams)",
  "function complete(uint256 jobId, bytes32 reason, bytes optParams)",
  "function reject(uint256 jobId, bytes32 reason, bytes optParams)",
  "function claimRefund(uint256 jobId)",
  "function getJob(uint256 jobId) view returns (Job)",
  "function jobCounter() view returns (uint256)",
  "function allowedPaymentTokens(address token) view returns (bool)",
  "function whitelistedHooks(address hook) view returns (bool)",
  "event JobCreated(uint256 indexed jobId, address indexed client, address indexed provider, address evaluator, uint48 expiredAt, address hook)"
])

// In the contract's order.
const statuses = ["open", "funded", "submitted", "completed", "rejected", "expired"] as const

/**
 * Reads on the chain of an escrow contract, and its address.
 *
 * @internal
 */
export interface Escrow {
  readonly reader: Reader
  readonly contract: Address
}

/** @internal */
export const escrowOf = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  { chainId = awakened.chain.id, contract }: { readonly chainId?: number | undefined; readonly contract: Address },
  where: AwakenedError.Context
): Effect.fn.Return<Escrow, ConfigError.ConfigError | InputError.InputError> {
  const reader = yield* readerOn(awakened, chainId, where)
  yield* requireAddress("contract", contract, reader.context)

  return { reader, contract }
})

/**
 * The answer of a contract that should be one of ERC-8183's.
 *
 * @internal
 */
export const orNoEscrow = <A>(
  { contract, reader }: Escrow,
  read: Effect.Effect<A | undefined, ReadError>
): Effect.Effect<A, ReadError> =>
  Effect.flatMap(read, (answer) =>
    answer === undefined
      ? Effect.fail(
        new ConfigError.ConfigError({
          reason: new ConfigError.ContractNotDeployed({ address: contract, detail: "it is no ERC-8183 contract" }),
          ...reader.context
        })
      )
      : Effect.succeed(answer))

const orNull = (address: Address): Address | null => isAddressEqual(address, zeroAddress) ? null : address

const toDate = (seconds: number) => new Date(seconds * 1000)

/** @internal */
export const readJob = Effect.fnUntraced(function*(
  escrow: Escrow,
  jobId: bigint
): Effect.fn.Return<Jobs.Job, InputError.InputError | JobError.JobError | ReadError> {
  const { contract, reader } = escrow
  if (jobId < BigInt(0) || jobId > maxUint256) {
    return yield* invalidArgument("jobId", jobId, "it is a number the contract gave", reader.context)
  }
  const job = yield* orNoEscrow(
    escrow,
    probeContract(reader, { address: contract, abi: jobsAbi, functionName: "getJob", args: [jobId] })
  )
  const status = statuses[job.status]
  // The contract answers with zeros for a job nobody made.
  if (status === undefined || isAddressEqual(job.client, zeroAddress)) {
    return yield* new JobError.JobError({ reason: new JobError.JobNotFound({ jobId }), ...reader.context })
  }

  const token = orNull(job.paymentToken)

  return {
    chainId: reader.chainId,
    contract,
    jobId,
    status,
    client: job.client,
    provider: orNull(job.provider),
    providerAgentId: job.providerAgentId === BigInt(0) ? null : job.providerAgentId,
    evaluator: job.evaluator,
    price: token === null ? null : { token, amount: job.budget },
    description: job.description,
    expires: toDate(job.expiredAt),
    submitted: job.submittedAt === 0 ? null : toDate(job.submittedAt),
    hook: orNull(job.hook)
  }
})
