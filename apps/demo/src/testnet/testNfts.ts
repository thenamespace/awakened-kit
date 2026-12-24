/** An NFT on Sepolia that anybody can mint for nothing, so everybody has one to wake. */
import { Awakened } from "@awakened-fun/sdk"
import { NftSource } from "@awakened-fun/widget"
import { erc721Abi, parseAbi } from "viem"
import { multicall } from "viem/actions"
import { sepolia } from "wagmi/chains"

import { drawCharacter } from "./characters.ts"

export const testNfts = {
  chainId: sepolia.id,
  address: "0xA7759aB7F358A845e8f07dBd6B1BB75fFfd7F443",
  abi: parseAbi(["function mint(address to)", "function next() view returns (uint256)"])
} as const

const { abi, address, chainId } = testNfts

/** Asks the contract who holds each token. It has few, and no list of its own. */
export const makeSource = () =>
  NftSource.fromPromise({
    id: "test-nfts",
    chains: [chainId],
    list: async ({ owner }, { awakened }) => {
      const client = Awakened.viemClient(awakened, { chainId })
      const [next] = await multicall(client, {
        allowFailure: false,
        contracts: [{ address, abi, functionName: "next" }]
      })
      const ids = Array.from({ length: Number(next) + 1 }, (_, id) => BigInt(id))
      const holders = await multicall(client, {
        contracts: ids.map((id) => ({ address, abi: erc721Abi, functionName: "ownerOf", args: [id] } as const))
      })

      return {
        items: ids.filter((_, i) => holders[i]?.result === owner).reverse().map((tokenId) => ({
          chainId,
          address,
          tokenId: `${tokenId}`,
          standard: "erc721" as const,
          name: `Test character #${tokenId}`,
          description: "Drawn for trying out the Awakened widget.",
          image: { url: drawCharacter(Number(tokenId)) },
          collection: { name: "Test characters" }
        }))
      }
    }
  })
