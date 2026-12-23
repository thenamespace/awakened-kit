import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import { type Address, getAbiItem, maxUint256, toFunctionSelector } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Nft from "../../Nft.ts"
import { adapterAbi, nftAbi } from "../abis.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { probeContract, readContractOrUndefined } from "../rpc/readContract.ts"
import type { Explainer } from "../write/explain.ts"
import type { PlanContext } from "../write/write.ts"
import { confirm, findAgents } from "./find.ts"
import { registrationIn } from "./register.ts"

/**
 * What a write that changes an agent is planned against.
 *
 * @internal
 */
export interface PlannedAgent {
  readonly context: NftContext
  readonly agentId: bigint
}

const notHolder = Effect.fnUntraced(function*({ nft, reader }: NftContext, sender: Address) {
  // Only to say who does: a token with many holders names none.
  const holder = yield* probeContract(reader, {
    address: nft.address,
    abi: nftAbi,
    functionName: "ownerOf",
    args: [nft.tokenId]
  })

  return yield* new AgentError.AgentError({
    reason: new AgentError.NotHolder({ sender, holder }),
    ...reader.context,
    account: sender
  })
})

/**
 * The agent a write changes, once its sender may: one an earlier write of the same send registers, the given one, or
 * the NFT's newest. Fails with `NotRegistered` or `NotHolder`.
 *
 * @internal
 */
export const planAgent = Effect.fnUntraced(function*(
  { account, awakened, earlier, sender }: PlanContext,
  options: { readonly nft: Nft.Nft; readonly agentId?: bigint | undefined },
  operation: string
): Effect.fn.Return<PlannedAgent, AwakenedError.AwakenedError> {
  const context = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation, account }))
  const { contracts, nft, reader } = context
  const given = options.agentId
  // Nothing to check yet: the adapter does not know the agent, and the registration checked the sender.
  const registration = given === undefined ? registrationIn(earlier, nft) : undefined
  if (registration !== undefined) return { context, agentId: registration.value.agentId }

  const [agent] = yield* given === undefined ? findAgents(context) : confirm(context, [given])
  if (agent === undefined) {
    return yield* new AgentError.AgentError({
      reason: new AgentError.NotRegistered({ agentId: given }),
      ...reader.context
    })
  }

  const { agentId } = agent
  const from = yield* sender(nft.chainId)
  if (from === undefined) return { context, agentId }

  const controls = yield* readContractOrUndefined(reader, {
    address: contracts.adapter,
    abi: adapterAbi,
    functionName: "isController",
    args: [agentId, from]
  })

  return controls === true ? { context, agentId } : yield* notHolder(context, from)
})

const registerSelector = toFunctionSelector(getAbiItem({ abi: adapterAbi, name: "register" }))

/**
 * Explains why a send that registers an agent and changes it was refused: the adapter knows the guessed ID as somebody
 * else's agent, or not at all.
 *
 * @internal
 */
export const explainGuess: Explainer<AgentError.AgentError> = ({ context, error, plan, revert }) => {
  const registers = plan.calls.some((call) => call.data.startsWith(registerSelector))
  // The adapter refuses a registration itself with the highest ID, since there is none yet.
  const isGuess = revert.errorName === "UnknownAgent"
    || (revert.errorName === "NotController" && revert.args?.[1] !== maxUint256)

  return Effect.succeed(
    registers && isGuess
      ? Option.some(new AgentError.AgentError({ reason: new AgentError.AgentIdTaken({ cause: error }), ...context }))
      : Option.none()
  )
}
