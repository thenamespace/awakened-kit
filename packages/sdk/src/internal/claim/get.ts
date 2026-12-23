import * as Effect from "effect/Effect"

import type * as Awakened from "../../Awakened.ts"
import type * as Claim from "../../Claim.ts"
import type * as Indexer from "../../Indexer.ts"
import { callIndexer } from "../indexer/call.ts"
import { nftContext } from "../nft/reader.ts"

/** @internal */
export const get = Effect.fn("Claim.get")(function*(
  awakened: Awakened.Awakened,
  options: Claim.get.Parameters
): Effect.fn.Return<Indexer.IndexedClaim | null, Claim.get.ErrorType> {
  const { nft, reader } = yield* nftContext(awakened, options.nft, { operation: "Claim.get" })

  return yield* callIndexer(awakened, "getClaim", { nft }, nft.chainId, reader.context)
})
