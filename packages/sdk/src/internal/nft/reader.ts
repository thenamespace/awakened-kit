import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as ConfigError from "../../ConfigError.ts"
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
export const nftContext = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  nft: Nft.Nft,
  context: AwakenedError.Context
): Effect.fn.Return<NftContext, ConfigError.ConfigError | InputError.InputError> {
  // An NFT is a plain object, so it may come straight from a form or a URL.
  const checked = yield* Effect.fromResult(Result.mapError(
    Nft.make(nft),
    ({ reason }) => new InputError.InputError({ reason, ...context })
  ))
  yield* Effect.annotateCurrentSpan("awakened.nft", `eip155:${checked.chainId}:${checked.address}/${checked.tokenId}`)
  const { contracts } = yield* Effect.fromResult(deploymentOf(awakened, checked.chainId))
  const main = yield* Effect.fromResult(make(awakened, {}, context))
  const reader = checked.chainId === main.chainId ? main : yield* Effect.fromResult(on(main, checked.chainId))

  return { nft: checked, reader, contracts }
})
