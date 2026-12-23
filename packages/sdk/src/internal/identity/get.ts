import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Identity from "../../Identity.ts"
import { adapterAbi } from "../abis.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readContract } from "../rpc/readContract.ts"
import { bindingHash } from "./bindingHash.ts"
import { findAgents } from "./find.ts"

/**
 * The identity of an NFT's agent, or `null` without one.
 *
 * @internal
 */
export const readIdentity = Effect.fnUntraced(function*(
  context: NftContext
): Effect.fn.Return<Identity.Identity | null, AwakenedError.AwakenedError> {
  const { contracts, reader } = context
  const [agent, ...others] = yield* findAgents(context)
  if (agent === undefined) return null

  const { agentId, standard } = agent
  const fileUrl = yield* readContract(reader, {
    address: contracts.adapter,
    abi: adapterAbi,
    functionName: "tokenURI",
    args: [agentId]
  })

  return {
    agentId,
    ubid: bindingHash(context, standard),
    fileUrl,
    otherAgentIds: Arr.map(others, (other) => other.agentId)
  }
})

/** @internal */
export const get = (
  awakened: Awakened.Awakened,
  options: Identity.get.Parameters
): Effect.Effect<Identity.Identity | null, AwakenedError.AwakenedError> =>
  Effect.flatMap(Effect.fromResult(nftContext(awakened, options.nft, { operation: "Identity.get" })), readIdentity)
