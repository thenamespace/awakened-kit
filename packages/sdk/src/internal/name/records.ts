import * as Effect from "effect/Effect"
import * as Result from "effect/Result"

import type * as Awakened from "../../Awakened.ts"
import type * as InputError from "../../InputError.ts"
import type * as Name from "../../Name.ts"
import type * as Nft from "../../Nft.ts"
import type * as Plan from "../../Plan.ts"
import { textsOf } from "../endpoints/endpoints.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { type BoundAgent, requireAgent } from "../identity/find.ts"
import { encode } from "../interopAddress/interopAddress.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { isWalletCreated, walletAddress } from "../nftWallet/address.ts"
import { createsWallet } from "../nftWallet/create.ts"

/**
 * The text record that confirms an agent on its name (ENSIP-25).
 *
 * @internal
 */
export const confirmationKey = ({ contracts, nft }: NftContext, agentId: bigint): string => {
  // The chain ID and the registry's address were both checked before.
  const registry = Result.getOrThrow(encode({ chainId: nft.chainId, address: contracts.identityRegistry }))

  return `agent-registration[${registry}][${agentId}]`
}

/**
 * The coin type of a chain's addresses (ENSIP-11): Ethereum has its own, and other EVM chains a bit set.
 *
 * @internal
 */
export const coinTypeOf = (chainId: number): number => chainId === 1 ? 60 : (0x80000000 | chainId) >>> 0

// The adapter's numbers. ENSIP-12 has no form for the other standards.
const avatarNamespaces: Readonly<Record<number, string>> = { 0: "erc721", 1: "erc1155" }

const avatarOf = (nft: Nft.Nft, standard: number): string | undefined => {
  const namespace = avatarNamespaces[standard]

  return namespace === undefined ? undefined : `eip155:${nft.chainId}/${namespace}:${nft.address}/${nft.tokenId}`
}

/**
 * What belongs on the name of `agent`, once the plans of `earlier` were sent.
 *
 * @internal
 */
export const recordsOf = Effect.fnUntraced(function*(
  context: NftContext,
  { agentId, standard }: BoundAgent,
  given: Name.Additions,
  earlier: ReadonlyArray<Plan.Plan> = []
): Effect.fn.Return<Name.Records, InputError.InputError | ReadError> {
  const { nft } = context
  const texts = yield* Effect.fromResult(textsOf(given, context.reader.context))
  const wallet = yield* walletAddress(context, { nft })
  // A token with many holders has no wallet, whoever created an account at its address.
  const hasWallet = standard === 0 && (createsWallet(earlier, wallet) || (yield* isWalletCreated(context, wallet)))
  const avatar = avatarOf(nft, standard)

  return {
    texts: { [confirmationKey(context, agentId)]: "1", ...(avatar === undefined ? {} : { avatar }), ...texts },
    addresses: hasWallet ? [{ coinType: coinTypeOf(nft.chainId), address: wallet }] : []
  }
})

/** @internal */
export const getRecords = Effect.fn("Name.getRecords")(function*(
  awakened: Awakened.Awakened,
  options: Name.getRecords.Parameters
): Effect.fn.Return<Name.Records, Name.getRecords.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation: "Name.getRecords" })

  return yield* recordsOf(context, yield* requireAgent(context, options.agentId), options)
})
