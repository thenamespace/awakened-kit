import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { type Address, type Hex, isAddressEqual } from "viem"

import type * as InputError from "../../InputError.ts"
import * as JobError from "../../JobError.ts"
import type * as Jobs from "../../Jobs.ts"
import type * as Write from "../../Write.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { make as makePlan } from "../plan/plan.ts"
import { blockTimestamp } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { type Escrow, escrowOf, readJob } from "./contract.ts"

/**
 * A job at the time of the latest block.
 *
 * @internal
 */
export interface Current extends Escrow {
  readonly job: Jobs.Job
  readonly now: Date
  readonly isLate: boolean
  /** The failure of a call the job is not ready for. */
  readonly notReady: (detail?: string) => JobError.JobError
}

interface Call {
  readonly to: Address
  readonly data: Hex
}

/**
 * How a job changes, and who can change it.
 *
 * @internal
 */
export interface Change {
  /** What the function does, without the `Jobs.` in front. */
  readonly name: "complete" | "fund" | "refund" | "reject" | "setPrice" | "setProvider" | "submit"
  readonly description: string
  /** Who can, for the job as it is. Anybody, when there is none. */
  readonly roles: (job: Jobs.Job) => ReadonlyArray<Jobs.Role>
  readonly isReady: (current: Current) => boolean
  readonly calls: (
    current: Current
  ) => Effect.Effect<ReadonlyArray<Call>, InputError.InputError | JobError.JobError | ReadError>
}

/** @internal */
export const change = (
  options: { readonly contract: Address; readonly jobId: bigint; readonly chainId?: number | undefined },
  { calls, description, isReady, name, roles }: Change
): Write.Write<void, Jobs.setPrice.ErrorType> => {
  const operation = `Jobs.${name}`

  return makeWrite<void, Jobs.setPrice.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, sender }) {
      const { jobId } = options
      const escrow = yield* escrowOf(awakened, options, { operation, account })
      const { reader } = escrow
      const [job, seconds] = yield* Effect.all([readJob(escrow, jobId), blockTimestamp(reader)], {
        concurrency: "unbounded"
      })
      const now = new Date(Number(seconds) * 1000)
      const isLate = now >= job.expires
      const notReady = (detail?: string) =>
        new JobError.JobError({
          reason: new JobError.JobNotReady({ jobId, status: job.status, isLate, detail }),
          ...reader.context
        })
      const current: Current = { ...escrow, job, now, isLate, notReady }
      if (!isReady(current)) return yield* notReady()

      const allowed = roles(job)
      const from = yield* sender(reader.chainId)
      if (from !== undefined && Arr.isReadonlyArrayNonEmpty(allowed)) yield* requireRole(current, allowed, from)

      return makePlan({
        operation,
        chainId: reader.chainId,
        account,
        steps: [{
          id: `${name}Job`,
          description: `${description} job ${jobId}`,
          calls: Arr.map(yield* calls(current), (call) => ({ ...call, value: BigInt(0) }))
        }]
      })
    }),
    value: () => undefined
  })
}

const requireRole = Effect.fnUntraced(function*(
  { job, notReady, reader }: Current,
  [role, ...others]: Arr.NonEmptyReadonlyArray<Jobs.Role>,
  sender: Address
): Effect.fn.Return<void, JobError.JobError> {
  const isSender = (address: Address | null) => address !== null && isAddressEqual(address, sender)
  if (isSender(job[role]) || others.some((other) => isSender(job[other]))) return

  const address = job[role]
  if (address === null) return yield* notReady("it has no provider yet")

  return yield* new JobError.JobError({
    reason: new JobError.NotJobRole({
      jobId: job.jobId,
      role,
      address,
      sender,
      detail: others.length === 0 ? undefined : `or its ${others.join(" or ")}`
    }),
    ...reader.context
  })
})
