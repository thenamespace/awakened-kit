import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import { type Address, decodeFunctionData, isAddressEqual } from "viem"

import type * as Nft from "../../Nft.ts"
import * as NftWalletError from "../../NftWalletError.ts"
import type * as Plan from "../../Plan.ts"
import { tokenTransferAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { walletAddress } from "./address.ts"
import { nftsAbove } from "./control.ts"

interface Transfer {
  readonly nft: Nft.Nft
  readonly to: Address
}

const isSame = (a: Nft.Nft, b: Nft.Nft) =>
  a.chainId === b.chainId && a.tokenId === b.tokenId && isAddressEqual(a.address, b.address)

// A token that many can hold has no wallet to be stuck in. An amount of an ERC-20 token reads as an ID here, and no
// wallet belongs to it.
const transferIn = (chainId: number, { data, to: address }: Plan.Call): ReadonlyArray<Transfer> => {
  const decoded = Result.getOrUndefined(Result.try(() => decodeFunctionData({ abi: tokenTransferAbi, data })))
  if (decoded === undefined) return []

  const { args } = decoded
  if (args.length === 2) return [{ nft: { chainId, address, tokenId: args[1] }, to: args[0] }]

  return typeof args[1] === "string" && args.length !== 5
    ? [{ nft: { chainId, address, tokenId: args[2] }, to: args[1] }]
    : []
}

/**
 * Fails with `OwnershipCycle` when one of `calls` would send an NFT into its own wallet, or into the wallet of another
 * NFT that it holds itself.
 *
 * @internal
 */
export const refuseCycle = Effect.fnUntraced(function*(
  context: NftContext,
  calls: ReadonlyArray<Plan.Call>
): Effect.fn.Return<void, NftWalletError.NftWalletError | ReadError> {
  const { nft: { chainId }, reader } = context
  yield* Effect.forEach(
    Arr.flatMap(calls, (call) => transferIn(chainId, call)),
    Effect.fnUntraced(function*({ nft, to }) {
      const [{ nfts, root }, own] = yield* Effect.all([
        nftsAbove(context, to),
        // A wallet that was not created does not say whose it is, so the chain of holders ends there.
        walletAddress({ ...context, nft }, { nft })
      ], { concurrency: "unbounded" })
      if (!isAddressEqual(own, root) && !nfts.some((above) => isSame(above, nft))) return

      return yield* new NftWalletError.NftWalletError({
        reason: new NftWalletError.OwnershipCycle({ nft, to }),
        ...reader.context,
        contract: nft.address
      })
    }),
    { concurrency: "unbounded", discard: true }
  )
})
