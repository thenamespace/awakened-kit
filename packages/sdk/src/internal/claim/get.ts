import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Claim from "../../Claim.ts"
import type * as Indexer from "../../Indexer.ts"
import { callIndexer } from "../indexer/call.ts"
import { nftContext } from "../nft/reader.ts"

/** @internal */
export const get = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: Claim.get.Parameters
): Effect.fn.Return<Indexer.IndexedClaim | null, AwakenedError.AwakenedError> {
  const { nft, reader } = yield* Effect.fromResult(nftContext(awakened, options.nft, { operation: "Claim.get" }))

  return yield* callIndexer(awakened, "getClaim", { nft }, nft.chainId, reader.context)
})
