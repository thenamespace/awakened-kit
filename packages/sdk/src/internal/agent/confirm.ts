import * as Effect from "effect/Effect"
import { type Address, isAddressEqual, zeroAddress } from "viem"

import type * as Agent from "../../Agent.ts"
import type * as Indexer from "../../Indexer.ts"
import type * as Nft from "../../Nft.ts"
import { adapterAbi, nftAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { bindingHash } from "../identity/bindingHash.ts"
import { readFileUrl } from "../identity/find.ts"
import type { ChainContext, NftContext } from "../nft/reader.ts"
import { probeContract, readContractOrUndefined } from "../rpc/readContract.ts"
import { withPicture } from "./profile.ts"

// The adapter's number of each standard. ERC-1155 and ERC-6909 have a second one each, for tokens with one holder. The
// adapter also binds accounts and whole contracts, which are no NFTs.
const standards: Readonly<Record<number, Nft.Standard>> = {
  0: "erc721",
  1: "erc1155",
  2: "erc6909",
  3: "erc1155",
  4: "erc6909"
}

/**
 * What an agent is bound to.
 *
 * @internal
 */
export interface Binding {
  readonly nft: Nft.Nft
  readonly standard: Nft.Standard
  /** The adapter's number of the standard. */
  readonly number: number
}

/**
 * The NFT the adapter's answer is about, or `undefined` when it is about none.
 *
 * @internal
 */
export const bindingFrom = (
  chainId: number,
  { boundAddress, standard: number, tokenId }: {
    readonly boundAddress: Address
    readonly standard: number
    readonly tokenId: bigint
  }
): Binding | undefined => {
  const standard = standards[number]

  return standard === undefined || boundAddress === zeroAddress
    ? undefined
    : { nft: { chainId, address: boundAddress, tokenId }, standard, number }
}

/**
 * The NFT an agent belongs to, or `undefined` for an agent that does not exist or belongs to no NFT.
 *
 * @internal
 */
export const readBinding = (
  { contracts, reader }: ChainContext,
  agentId: bigint
): Effect.Effect<Binding | undefined, ReadError> =>
  Effect.map(
    readContractOrUndefined(reader, {
      address: contracts.adapter,
      abi: adapterAbi,
      functionName: "bindingOf",
      args: [agentId]
    }),
    (binding) => binding === undefined ? undefined : bindingFrom(reader.chainId, binding)
  )

// Who holds the NFT, or `undefined` when nobody does, or not `expected`.
const readHolder = Effect.fnUntraced(function*(
  { nft: { address, tokenId }, reader }: NftContext,
  standard: Nft.Standard,
  expected: Address | undefined
): Effect.fn.Return<Address | null | undefined, ReadError> {
  if (standard === "erc721") {
    const holder = yield* probeContract(reader, { address, abi: nftAbi, functionName: "ownerOf", args: [tokenId] })
    if (holder === undefined || holder === zeroAddress) return undefined

    return expected === undefined || isAddressEqual(holder, expected) ? holder : undefined
  }
  if (expected === undefined) return null

  const balance = yield* probeContract(reader, {
    address,
    abi: nftAbi,
    functionName: "balanceOf",
    args: [expected, tokenId]
  })

  return balance === undefined || balance === BigInt(0) ? undefined : null
})

/**
 * What the chain says about an agent somebody named. `undefined` when it is not the NFT's, when its NFT is gone, and with
 * `holder` when that account does not hold the NFT.
 *
 * @internal
 */
export const confirmAgent = Effect.fnUntraced(function*(
  chain: ChainContext,
  { agentId, nft: named, profile }: {
    readonly agentId: bigint
    readonly nft?: Nft.Nft | undefined
    readonly profile: Indexer.Profile | null
  },
  holder?: Address | undefined
): Effect.fn.Return<Agent.Found | undefined, ReadError> {
  const bound = yield* readBinding(chain, agentId)
  if (bound === undefined) return undefined

  const { nft, number, standard } = bound
  if (named !== undefined && !(named.tokenId === nft.tokenId && isAddressEqual(named.address, nft.address))) {
    return undefined
  }

  const context = { ...chain, nft }
  const [current, fileUrl] = yield* Effect.all([
    readHolder(context, standard, holder),
    readFileUrl(context, agentId)
  ], { concurrency: "unbounded" })

  return current === undefined
    ? undefined
    : {
      nft,
      standard,
      holder: current,
      agentId,
      ubid: bindingHash(context, number),
      fileUrl,
      profile: profile === null ? null : withPicture(profile, chain.reader.awakened.config.gateways)
    }
})
