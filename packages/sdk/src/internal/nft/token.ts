import * as Effect from "effect/Effect"
import { type Address, isAddressEqual, keccak256, stringToBytes, zeroAddress } from "viem"

import * as AgentError from "../../AgentError.ts"
import type * as Nft from "../../Nft.ts"
import { delegateRegistryAbi, nftAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { failUnlessWrongChain } from "../rpc/chain.ts"
import { probeContract, readContract } from "../rpc/readContract.ts"
import type { NftContext } from "./reader.ts"

/**
 * What the chain says about an NFT.
 *
 * @internal
 */
export interface Token {
  readonly standard: Nft.Standard
  /** The holder, or `null` for a token that can have many. */
  readonly holder: Address | null
}

/**
 * The adapter's number of each standard.
 *
 * @internal
 */
export const standardIds = { erc721: 0, erc1155: 1, erc6909: 2 } as const satisfies Record<Nft.Standard, number>

const interfaceIds = [["erc721", "0x80ac58cd"], ["erc1155", "0xd9b67a26"], ["erc6909", "0x0f632fb3"]] as const

/**
 * The rights a delegate has on delegate.xyz: the adapter asks for exactly these.
 *
 * @internal
 */
export const delegateRights = keccak256(stringToBytes("adapter8004.manage"))

/**
 * The standard the contract says it has (ERC-165), or `undefined` when it says nothing.
 *
 * @internal
 */
export const standardOf = Effect.fnUntraced(function*(
  { nft: { address }, reader }: NftContext
): Effect.fn.Return<Nft.Standard | undefined, ReadError> {
  // One request each, not one for all: an old contract burns all the gas of a call it does not know.
  for (const [standard, interfaceId] of interfaceIds) {
    const parameters = { address, abi: nftAbi, functionName: "supportsInterface", args: [interfaceId] } as const
    if ((yield* probeContract(reader, parameters)) === true) return standard
  }

  return undefined
})

/**
 * Reads what an NFT is and who holds it.
 *
 * **Details**
 *
 * The contract says what it is (ERC-165). One that says nothing and answers `ownerOf` is an ERC-721 token: collections
 * older than ERC-165, such as CryptoKitties, are. `ownerOf` alone proves nothing, because ENS's wrapped names answer
 * it and are ERC-1155.
 *
 * @internal
 */
export const readToken = Effect.fnUntraced(function*(
  context: NftContext,
  given?: Nft.Standard
): Effect.fn.Return<Token, AgentError.AgentError | ReadError> {
  const { nft: { address, tokenId }, reader } = context
  const standard = given ?? (yield* standardOf(context))
  if (standard === "erc1155" || standard === "erc6909") return { standard, holder: null }

  const holder = yield* probeContract(reader, { address, abi: nftAbi, functionName: "ownerOf", args: [tokenId] })
  if (holder !== undefined && holder !== zeroAddress) return { standard: "erc721", holder }

  return yield* failUnlessWrongChain(
    reader,
    new AgentError.AgentError({
      reason: standard === "erc721" || holder === zeroAddress
        ? new AgentError.TokenNotFound({ tokenId })
        : new AgentError.TokenNotSupported({ address }),
      ...reader.context,
      contract: address
    })
  )
})

/**
 * Fails with `NotHolder` unless `sender` may give the NFT an agent, by the adapter's rules: the holder or its delegate for
 * ERC-721, and anybody with a balance for the others.
 *
 * @internal
 */
export const requireHolder = Effect.fnUntraced(function*(
  { contracts, nft, reader }: NftContext,
  token: Token,
  sender: Address
): Effect.fn.Return<void, AgentError.AgentError | ReadError> {
  const { address, tokenId } = nft
  if (token.holder !== null && isAddressEqual(token.holder, sender)) return

  const allowed = token.holder === null
    ? (yield* readContract(reader, { address, abi: nftAbi, functionName: "balanceOf", args: [sender, tokenId] }))
      > BigInt(0)
    : contracts.delegateRegistry !== undefined && (yield* readContract(reader, {
      address: contracts.delegateRegistry,
      abi: delegateRegistryAbi,
      functionName: "checkDelegateForERC721",
      args: [sender, token.holder, address, tokenId, delegateRights]
    }))
  if (allowed) return

  return yield* new AgentError.AgentError({
    reason: new AgentError.NotHolder({ sender, holder: token.holder ?? undefined }),
    ...reader.context,
    account: sender
  })
})
