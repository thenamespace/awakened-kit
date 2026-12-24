import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as Claim from "../../Claim.ts"
import type * as Indexer from "../../Indexer.ts"
import { bindingHash } from "../identity/bindingHash.ts"
import { tokenStandards } from "../identity/find.ts"
import { callIndexer } from "../indexer/call.ts"
import { nftContext } from "../nft/reader.ts"

/** @internal */
export const get = Effect.fn("Claim.get")(function*(
  awakened: Awakened.Awakened,
  options: Claim.get.Parameters
): Effect.fn.Return<Indexer.IndexedClaim | null, Claim.get.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Claim.get" })
  const { nft, reader } = context
  const claim = yield* callIndexer(awakened, "getClaim", { nft }, nft.chainId, reader.context)

  // A whole contract can be claimed too, as its token 0.
  return claim !== null && Arr.some(tokenStandards, (standard) => bindingHash(context, standard) === claim.ubid)
    ? claim
    : null
})
