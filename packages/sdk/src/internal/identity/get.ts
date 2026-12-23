import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Identity from "../../Identity.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { bindingHash } from "./bindingHash.ts"
import { findAgents, readFileUrl } from "./find.ts"

/**
 * The identity of an NFT's agent, or `null` without one.
 *
 * @internal
 */
export const readIdentity = Effect.fnUntraced(function*(
  context: NftContext
): Effect.fn.Return<Identity.Identity | null, AwakenedError.AwakenedError> {
  const [agent, ...others] = yield* findAgents(context)
  if (agent === undefined) return null

  const { agentId, standard } = agent

  return {
    agentId,
    ubid: bindingHash(context, standard),
    fileUrl: yield* readFileUrl(context, agentId),
    otherAgentIds: Arr.map(others, (other) => other.agentId)
  }
})

/** @internal */
export const get = (
  awakened: Awakened.Awakened,
  options: Identity.get.Parameters
): Effect.Effect<Identity.Identity | null, AwakenedError.AwakenedError> =>
  Effect.flatMap(Effect.fromResult(nftContext(awakened, options.nft, { operation: "Identity.get" })), readIdentity)
