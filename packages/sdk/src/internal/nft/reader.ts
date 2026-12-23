import * as Result from "effect/Result"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Deployments from "../../Deployments.ts"
import * as InputError from "../../InputError.ts"
import * as Nft from "../../Nft.ts"
import { deploymentOf } from "../awakened/awakened.ts"
import { make, on, type Reader } from "../rpc/reader.ts"

/**
 * A checked NFT, reads on its chain, and the agent contracts there.
 *
 * @internal
 */
export interface NftContext {
  readonly nft: Nft.Nft
  readonly reader: Reader
  readonly contracts: Deployments.Contracts
}

/**
 * The context of a call about `nft`, for the public function `operation`.
 *
 * @internal
 */
export const nftContext = (
  awakened: Awakened.Awakened,
  nft: Nft.Nft,
  context: AwakenedError.Context
): Result.Result<NftContext, AwakenedError.AwakenedError> =>
  Result.gen(function*() {
    // An NFT is a plain object, so it may come straight from a form or a URL.
    const checked = yield* Result.mapError(
      Nft.make(nft),
      ({ reason }) => new InputError.InputError({ reason, ...context })
    )
    const { contracts } = yield* deploymentOf(awakened, checked.chainId)
    const main = yield* make(awakened, {}, context)
    const reader = checked.chainId === main.chainId ? main : yield* on(main, checked.chainId)

    return { nft: checked, reader, contracts }
  })
