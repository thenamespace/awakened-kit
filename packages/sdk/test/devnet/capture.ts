import { Deployments } from "@awakened/sdk"
import { Chain, Devnet } from "devnet/effect"
import { capture, type Sample } from "devnet/modules/capture"
import {
  type Address,
  encodeFunctionData,
  type EncodeFunctionDataParameters,
  type Hex,
  keccak256,
  toBytes,
  zeroHash
} from "viem"
import { getCode, readContract } from "viem/actions"

import {
  agentAbi,
  awakenedKitty,
  identityRegistryAbi,
  kitty,
  moreTokenIds,
  nft,
  punk,
  twiceRegisteredName,
  wrappedName
} from "./agentContracts.ts"

const { contracts } = Deployments.ethereum
// Where the captured transfers send the NFTs. Any account with none gives the same slots.
const receiver: Address = "0x00000000000000000000000000000000000000aa"

type Call = EncodeFunctionDataParameters<typeof agentAbi>

const sample = (to: Address, call: Call, from?: Address): Sample => {
  const data = encodeFunctionData(call)

  // The capture tells samples apart by their label.
  return { label: `${call.functionName} ${keccak256(data + to.slice(2) as Hex).slice(0, 10)}`, from, to, data }
}

const accountOf = (token: { readonly address: Address; readonly tokenId: bigint }) =>
  [contracts.accountImplementation, zeroHash, 1n, token.address, token.tokenId] as const

/**
 * The chain `node scripts/bin.ts devnet-capture` copies Ethereum into: the agent contracts and a few NFTs at their real
 * addresses, with the state that making agents of those NFTs touches. Tests never start it; they start `Local`, from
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
      const abi = agentAbi
      const holderOf = (token: { readonly address: Address; readonly tokenId: bigint }) =>
        readContract(client, { address: token.address, abi, functionName: "ownerOf", args: [token.tokenId] })
      const fileUrl = "https://example.com/agent.json"

      const apes = [nft, ...moreTokenIds.map((tokenId) => ({ ...nft, tokenId }))]
      const holder = await holderOf(nft)
      const apeSamples = await Promise.all(apes.map(async (ape) => {
        const from = await holderOf(ape)

        return [
          sample(ape.address, { abi, functionName: "ownerOf", args: [ape.tokenId] }),
          sample(ape.address, { abi, functionName: "transferFrom", args: [from, receiver, ape.tokenId] }, from),
          sample(
            contracts.adapter,
            { abi, functionName: "register", args: [0, ape.address, ape.tokenId, fileUrl] },
            from
          ),
          sample(contracts.accountRegistry, { abi, functionName: "account", args: accountOf(ape) }),
          sample(contracts.accountRegistry, { abi, functionName: "createAccount", args: accountOf(ape) }, from)
        ]
      }))

      const kittyHolder = await holderOf(kitty)
      const awakenedHolder = await holderOf(awakenedKitty)
      const nameHolder = await holderOf(wrappedName)
      const agentId = 57013n
      const helper = keccak256(toBytes("adapter8004.manage"))

      return [
        ...apeSamples.flat(),
        // What each contract says it is. The punk contract answers none of them.
        ...[nft, kitty, wrappedName, punk].flatMap(({ address, tokenId }) => [
          ...(["0x80ac58cd", "0xd9b67a26", "0x0f632fb3"] as const).map((interfaceId) =>
            sample(address, { abi, functionName: "supportsInterface", args: [interfaceId] })
          ),
          sample(address, { abi, functionName: "ownerOf", args: [tokenId] })
        ]),
        sample(kitty.address, { abi, functionName: "transfer", args: [receiver, kitty.tokenId] }, kittyHolder),
        sample(
          contracts.adapter,
          { abi, functionName: "register", args: [0, kitty.address, kitty.tokenId, fileUrl] },
          kittyHolder
        ),
        sample(wrappedName.address, {
          abi,
          functionName: "safeTransferFrom",
          args: [nameHolder, receiver, wrappedName.tokenId, 1n, "0x"]
        }, nameHolder),
        sample(wrappedName.address, { abi, functionName: "balanceOf", args: [nameHolder, wrappedName.tokenId] }),
        sample(
          contracts.adapter,
          { abi, functionName: "register", args: [1, wrappedName.address, wrappedName.tokenId, fileUrl] },
          nameHolder
        ),
        // The agents that were registered on Ethereum, and every change to one.
        ...[agentId, 55641n, 55642n].flatMap((id) => [
          sample(contracts.adapter, { abi, functionName: "bindingOf", args: [id] }),
          sample(contracts.adapter, { abi, functionName: "tokenURI", args: [id] }),
          sample(contracts.adapter, { abi, functionName: "getAgentWallet", args: [id] })
        ]),
        sample(twiceRegisteredName.address, { abi, functionName: "ownerOf", args: [twiceRegisteredName.tokenId] }),
        sample(
          awakenedKitty.address,
          { abi, functionName: "transfer", args: [receiver, awakenedKitty.tokenId] },
          awakenedHolder
        ),
        sample(contracts.adapter, { abi, functionName: "isController", args: [agentId, awakenedHolder] }),
        sample(contracts.adapter, { abi, functionName: "setAgentURI", args: [agentId, fileUrl] }, awakenedHolder),
        sample(
          contracts.adapter,
          { abi, functionName: "setMetadata", args: [agentId, "mood", "0x01"] },
          awakenedHolder
        ),
        sample(contracts.adapter, {
          abi,
          functionName: "setMetadataBatch",
          args: [agentId, [{ metadataKey: "mood", metadataValue: "0x01" }]]
        }, awakenedHolder),
        sample(contracts.adapter, { abi, functionName: "getMetadata", args: [agentId, "mood"] }),
        // The signature is wrong, so this reverts, after it read everything a right one needs.
        sample(contracts.adapter, {
          abi,
          functionName: "setAgentWallet",
          args: [agentId, receiver, 1_798_043_400n, `0x${"11".repeat(64)}1b`]
        }, awakenedHolder),
        sample(contracts.adapter, { abi, functionName: "unsetAgentWallet", args: [agentId] }, awakenedHolder),
        sample(contracts.adapter, {
          abi,
          functionName: "counterfactualRegister",
          args: [0, nft.address, nft.tokenId, fileUrl]
        }, holder),
        // The next agent ID, and an agent that belongs to no NFT.
        {
          label: "registry register",
          from: receiver,
          to: contracts.identityRegistry,
          data: encodeFunctionData({ abi: identityRegistryAbi, functionName: "register" })
        },
        sample(contracts.delegateRegistry, {
          abi,
          functionName: "delegateERC721",
          args: [receiver, nft.address, nft.tokenId, helper, true]
        }, holder),
        sample(contracts.delegateRegistry, {
          abi,
          functionName: "checkDelegateForERC721",
          args: [receiver, holder, nft.address, nft.tokenId, helper]
        })
      ]
    },
    // Making an account never calls its implementation, so nothing above copies its code.
    reads: ({ client }) => getCode(client, { address: contracts.accountImplementation }),
    contracts: {
      identityRegistry: { address: contracts.identityRegistry, abi: agentAbi },
      adapter: { address: contracts.adapter, abi: agentAbi },
      accountRegistry: { address: contracts.accountRegistry, abi: agentAbi },
      accountImplementation: { address: contracts.accountImplementation, abi: agentAbi },
      delegateRegistry: { address: contracts.delegateRegistry, abi: agentAbi }
    }
  })
) {}
