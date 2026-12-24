import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as ConfigError from "../../ConfigError.ts"
import type * as Deployments from "../../Deployments.ts"
import * as InputError from "../../InputError.ts"
import type * as Nft from "../../Nft.ts"
import { deploymentOf } from "../awakened/awakened.ts"
import { make, on, type Reader } from "../rpc/reader.ts"
import { make as makeNft } from "./nft.ts"

/**
 * Reads on one chain, and the agent contracts there.
 *
 * @internal
 */
export interface ChainContext {
  readonly reader: Reader
  readonly contracts: Deployments.Contracts
}

/**
 * A checked NFT, reads on its chain, and the agent contracts there.
 *
 * @internal
 */
export interface NftContext extends ChainContext {
  readonly nft: Nft.Nft
}

/**
 * The context of a call about the chain `chainId`, for the public function `operation`.
 *
 * @internal
 */
export const chainContext = (
  awakened: Awakened.Awakened,
  chainId: number,
  context: AwakenedError.Context
): Result.Result<ChainContext, ConfigError.ConfigError> =>
  Result.gen(function*() {
    const { contracts } = yield* deploymentOf(awakened, chainId)
    const main = yield* make(awakened, {}, context)

    return { reader: chainId === main.chainId ? main : yield* on(main, chainId), contracts }
  })

/**
 * The context of a call about `nft`, for the public function `operation`.
 *
 * @internal
 */
export const nftContext = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  nft: Nft.Nft,
  context: AwakenedError.Context
): Effect.fn.Return<NftContext, ConfigError.ConfigError | InputError.InputError> {
  // An NFT is a plain object, so it may come straight from a form or a URL.
  const checked = yield* Effect.fromResult(Result.mapError(
    makeNft(nft),
    ({ reason }) => new InputError.InputError({ reason, ...context })
  ))
  yield* Effect.annotateCurrentSpan("awakened.nft", `eip155:${checked.chainId}:${checked.address}/${checked.tokenId}`)

  return { nft: checked, ...yield* Effect.fromResult(chainContext(awakened, checked.chainId, context)) }
})
