import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as Identity from "../../Identity.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { bindingHash } from "./bindingHash.ts"
import { type BoundAgent, findAgents, readFileUrl } from "./find.ts"

/**
 * The identity of the newest of an NFT's agents.
 *
 * @internal
 */
export const readIdentity = Effect.fnUntraced(function*(
  context: NftContext,
  [{ agentId, standard }, ...others]: Arr.NonEmptyReadonlyArray<BoundAgent>
): Effect.fn.Return<Identity.Identity, ReadError> {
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
  const context = yield* nftContext(awakened, options.nft, { operation: "Identity.get" })
  const agents = yield* findAgents(context)

  return Arr.isReadonlyArrayNonEmpty(agents) ? yield* readIdentity(context, agents) : null
})
