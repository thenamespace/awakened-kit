import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as Identity from "../../Identity.ts"
import type * as IndexerError from "../../IndexerError.ts"
import type { ReadError } from "../errors/fromViem.ts"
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
): Effect.fn.Return<Identity.Identity | null, IndexerError.IndexerError | ReadError> {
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
export const get = Effect.fn("Identity.get")(function*(
  awakened: Awakened.Awakened,
  options: Identity.get.Parameters
): Effect.fn.Return<Identity.Identity | null, Identity.get.ErrorType> {
  return yield* readIdentity(yield* nftContext(awakened, options.nft, { operation: "Identity.get" }))
})
