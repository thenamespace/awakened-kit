import { Deployments } from "@awakened/sdk"
import { Chain, Devnet } from "devnet/effect"
import { capture } from "devnet/modules/capture"
import { type Address, encodeFunctionData, zeroHash } from "viem"
import { getCode, readContract } from "viem/actions"

import { agentAbi, nft } from "./agentContracts.ts"

const { contracts } = Deployments.ethereum
// Where the captured transfer sends the NFT. Any account with none gives the same slots.
const receiver: Address = "0x00000000000000000000000000000000000000aa"

/**
 * The chain `node scripts/bin.ts devnet-capture` copies Ethereum into: the agent contracts and one NFT at their real
 * addresses, with the state that making an agent of that NFT touches. Tests never start it; they start `Local`, from
 * the committed copy. The URL is read only when capturing, and is never part of the copy.
 *
 * @internal
 */
export class CaptureSource extends Devnet.make("awakened-capture-source").add({
  // The pinned block's time, so what was valid there is valid on the copy.
  ethereum: Chain.ethereum({ chainId: 1, anvil: { chain: { genesisTimestamp: 1_798_043_351n } } })
}).enable(
  capture({
    chains: ["ethereum"],
    fork: {
      url: process.env["AWAKENED_ETHEREUM_RPC_URL"] ?? "https://ethereum.reth.rs/rpc",
      blockNumber: 26_694_283n
    },
    samples: async ({ client }) => {
      const holder = await readContract(client, {
        address: nft.address,
        abi: agentAbi,
        functionName: "ownerOf",
        args: [nft.tokenId]
      })
      const account = [contracts.accountImplementation, zeroHash, 1n, nft.address, nft.tokenId] as const

      return [
        {
          label: "ownerOf",
          to: nft.address,
          data: encodeFunctionData({ abi: agentAbi, functionName: "ownerOf", args: [nft.tokenId] })
        },
        {
          label: "transferFrom",
          from: holder,
          to: nft.address,
          data: encodeFunctionData({
            abi: agentAbi,
            functionName: "transferFrom",
            args: [holder, receiver, nft.tokenId]
          })
        },
        {
          label: "register",
          from: holder,
          to: contracts.adapter,
          data: encodeFunctionData({
            abi: agentAbi,
            functionName: "register",
            args: [0, nft.address, nft.tokenId, "https://example.com/agent.json"]
          })
        },
        {
          label: "account",
          to: contracts.accountRegistry,
          data: encodeFunctionData({ abi: agentAbi, functionName: "account", args: account })
        },
        {
          label: "createAccount",
          from: holder,
          to: contracts.accountRegistry,
          data: encodeFunctionData({ abi: agentAbi, functionName: "createAccount", args: account })
        }
      ]
    },
    // Making an account never calls its implementation, so nothing above copies its code.
    reads: ({ client }) => getCode(client, { address: contracts.accountImplementation }),
    contracts: {
      identityRegistry: { address: contracts.identityRegistry, abi: agentAbi },
      adapter: { address: contracts.adapter, abi: agentAbi },
      accountRegistry: { address: contracts.accountRegistry, abi: agentAbi },
      accountImplementation: { address: contracts.accountImplementation, abi: agentAbi }
    }
  })
) {}
