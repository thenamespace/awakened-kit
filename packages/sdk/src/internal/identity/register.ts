import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { encodeFunctionData, isAddressEqual, parseEventLogs, type TransactionReceipt } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as EffectIdentity from "../../effect/Identity.ts"
import type * as Identity from "../../Identity.ts"
import type * as Nft from "../../Nft.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { adapterAbi } from "../abis.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken, requireHolder, standardIds } from "../nft/token.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"
import { bindingHash } from "./bindingHash.ts"
import { makeFileUrl } from "./fileUrl.ts"
import { findAgents, nextAgentId } from "./find.ts"

const operation = "Identity.register"

/**
 * An agent a plan registers.
 *
 * @internal
 */
export interface Registration {
  readonly nft: Nft.Nft
  /** What the write returns. The agent ID is a guess until the transaction is mined. */
  readonly value: Identity.Registered
}

const registrations = new WeakMap<Plan.Plan, Registration>()

const isSameNft = (a: Nft.Nft, b: Nft.Nft): boolean =>
  a.chainId === b.chainId && a.tokenId === b.tokenId && isAddressEqual(a.address, b.address)

/**
 * The agent one of `plans` registers for `nft`, for the writes after it in the same send.
 *
 * @internal
 */
export const registrationIn = (plans: ReadonlyArray<Plan.Plan>, nft: Nft.Nft): Registration | undefined => {
  for (const plan of plans) {
    const registration = registrations.get(plan)
    if (registration !== undefined && isSameNft(registration.nft, nft)) return registration
  }

  return undefined
}

// The adapter says which agent it made: another registration can land first and take the ID that was guessed.
const agentIdIn = (receipts: ReadonlyArray<TransactionReceipt>, { contracts, nft }: NftContext): bigint | undefined =>
  // The adapter has more events than these, and one of another write can come first.
  parseEventLogs({
    abi: adapterAbi,
    eventName: "AgentBound",
    args: { boundAddress: nft.address },
    logs: Arr.flatMap(receipts, (receipt) => receipt.logs)
  }).find(({ address, args }) => args.tokenId === nft.tokenId && isAddressEqual(address, contracts.adapter))
    ?.args.agentId

/** @internal */
export const register = <E>(
  options: EffectIdentity.register.Options<E>
): Write.Write<Identity.Registered, E | Identity.register.ErrorType> => {
  const fileUrlFor = makeFileUrl(options)

  return makeWrite<Identity.Registered, E | Identity.register.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender }) {
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { contracts, nft, reader } = context
      const already = (agentId: bigint, detail?: string) =>
        new AgentError.AgentError({
          reason: new AgentError.AlreadyRegistered({ agentId, detail }),
          ...reader.context
        })

      const twice = registrationIn(earlier, nft)
      if (twice !== undefined) return yield* already(twice.value.agentId, "an earlier write of this send registers it")

      const token = yield* readToken(context, options.standard)
      const from = yield* sender(nft.chainId)
      if (from !== undefined) yield* requireHolder(context, token, from)

      const [agent] = yield* findAgents(context)
      if (agent !== undefined) return yield* already(agent.agentId)

      const before = Arr.filter(earlier, (plan) => plan.chainId === nft.chainId && registrations.has(plan)).length
      const fileUrl = yield* fileUrlFor(reader.context)
      const next = yield* nextAgentId(context)
      const plan = makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "register",
          description: `Give ${nft.address} #${nft.tokenId} an agent`,
          calls: [{
            to: contracts.adapter,
            data: encodeFunctionData({
              abi: adapterAbi,
              functionName: "register",
              args: [standardIds[token.standard], nft.address, nft.tokenId, fileUrl]
            }),
            value: BigInt(0)
          }]
        }],
        warnings: fileWarnings(fileUrl)
      })
      registrations.set(plan, {
        nft,
        value: { agentId: next + BigInt(before), ubid: bindingHash(context, standardIds[token.standard]) }
      })

      return plan
    }),
    value: (plan) => registrationOf(plan).value,
    confirmed: Effect.fnUntraced(function*({ plan, reader, receipts, value }) {
      const context = yield* nftContext(reader.awakened, options.nft, { operation })
      const agentId = agentIdIn(receipts, context) ??
        (yield* findAgents(context))[0]?.agentId
      if (agentId !== undefined) return { ...value, agentId }

      return yield* new AgentError.AgentError({
        reason: new AgentError.NotRegistered({ detail: "the transaction landed and the adapter bound no agent" }),
        ...reader.context,
        planId: plan.id
      })
    })
  })
}

// The pipeline asks only for plans this module made.
const registrationOf = (plan: Plan.Plan): Registration => {
  const registration = registrations.get(plan)
  if (registration === undefined) throw new Error("@awakened-fun/sdk: the plan was not made by Identity.register")

  return registration
}

// Above this, an onchain file costs more gas than everything else in the write together.
const largeFileUrl = 2048

/**
 * Warns about a file URL that is expensive to store.
 *
 * @internal
 */
export const fileWarnings = (fileUrl: string): ReadonlyArray<Plan.Warning> =>
  fileUrl.length <= largeFileUrl ? [] : [{
    code: "FILE_URL_LARGE",
    message: `Storing the file's URL onchain takes ${fileUrl.length} bytes, and every byte costs gas.`
  }]
