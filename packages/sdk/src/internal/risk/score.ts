import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as Risk from "../../Risk.ts"
import { riskAbi } from "../abis.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { findAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { readContractOrUndefined } from "../rpc/readContract.ts"

const maxScore = 100

// ERC-8126's names, each with the highest score it has.
const tiers = [["low", 20], ["moderate", 40], ["elevated", 60], ["high", 80], ["critical", maxScore]] as const

/** @internal */
export const getScore = Effect.fn("Risk.getScore")(function*(
  awakened: Awakened.Awakened,
  options: Risk.getScore.Parameters
): Effect.fn.Return<Risk.Score | null, Risk.getScore.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Risk.getScore" })
  const { reader } = context
  const { provider } = options
  yield* requireAddress("provider", provider, reader.context)
  const agent = yield* findAgent(context, options.agentId)
  if (agent === undefined) return null

  // A provider reverts for an agent it has not scored.
  const value = yield* readContractOrUndefined(reader, {
    address: provider,
    abi: riskAbi,
    functionName: "getLatestRiskScore",
    args: [agent.agentId]
  })
  if (value === undefined) return null

  const [tier] = tiers.find(([, highest]) => value <= highest) ?? []

  return tier === undefined
    ? yield* invalidArgument(
      "provider",
      provider,
      `it answered ${value}, and a score is ${maxScore} at most`,
      reader.context
    )
    : { value, tier }
})
