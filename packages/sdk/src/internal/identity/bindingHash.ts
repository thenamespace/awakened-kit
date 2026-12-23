import * as Result from "effect/Result"
import { encodeAbiParameters, type Hex, keccak256 } from "viem"

import { encode } from "../interopAddress/interopAddress.ts"
import type { NftContext } from "../nft/reader.ts"

/**
 * The UBID of an NFT's agent (ERC-8217): the hash of the adapter's ERC-7930 address and the binding, with the standard
 * as the adapter's number. The adapter computes the same in `hashBinding`.
 *
 * @internal
 */
export const bindingHash = ({ contracts, nft }: NftContext, standard: number): Hex =>
  keccak256(
    encodeAbiParameters(
      [{ type: "bytes" }, { type: "uint8" }, { type: "address" }, { type: "uint256" }],
      [
        // The chain ID and the adapter's address were both checked before.
        Result.getOrThrow(encode({ chainId: nft.chainId, address: contracts.adapter })),
        standard,
        nft.address,
        nft.tokenId
      ]
    )
  )
