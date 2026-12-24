import { Deployments } from "@awakened-fun/sdk"
import { Chain, Devnet } from "devnet/effect"
import { capture, type Sample } from "devnet/modules/capture"
import {
  type Address,
  encodeFunctionData,
  type EncodeFunctionDataParameters,
  type Hex,
  keccak256,
  parseAbi,
  toBytes,
  toHex,
  zeroHash
} from "viem"
import { getCode, readContract } from "viem/actions"
import { namehash, packetToBytes } from "viem/ens"

import {
  agentAbi,
  awakenedKitty,
  ensAbi,
  ensName,
  ensV2Abi,
  ensV2Name,
  identityRegistryAbi,
  kitty,
  moreTokenIds,
  nft,
  openSeaConduit,
  punk,
  reputationAbi,
  seaportAbi,
  toolAbi,
  twiceRegisteredName,
  usdc,
  usdcAbi,
  validationAbi,
  validationRegistry,
  wrappedName
} from "./agentContracts.ts"
import { delegationAbi, delegationContracts } from "./delegation.ts"

const { contracts } = Deployments.ethereum
const collectionAbi = parseAbi([
  "function name() view returns (string)",
  "function symbol() view returns (string)",
  "function tokenURI(uint256 tokenId) view returns (string)",
  "function uri(uint256 id) view returns (string)"
])
// Where the captured transfers send the NFTs. Any account with none gives the same slots.
const receiver: Address = "0x00000000000000000000000000000000000000aa"

type Call = EncodeFunctionDataParameters<typeof agentAbi>

const sample = (to: Address, call: Call, from?: Address): Sample => {
  const data = encodeFunctionData(call)

  // The capture tells samples apart by their label.
  return { label: `${call.functionName} ${keccak256(data + to.slice(2) as Hex).slice(0, 10)}`, from, to, data }
}

const ensSample = (to: Address, call: EncodeFunctionDataParameters<typeof ensAbi>, from?: Address): Sample => {
  const data = encodeFunctionData(call)

  return { label: `ens ${call.functionName} ${keccak256(data + to.slice(2) as Hex).slice(0, 10)}`, from, to, data }
}

// Reading the records of a name.
const ensSamples = (name: string): ReadonlyArray<Sample> => {
  const abi = ensAbi
  const dns = toHex(packetToBytes(name))
  const node = namehash(name)
  const reads = [
    encodeFunctionData({ abi, functionName: "text", args: [node, "avatar"] }),
    encodeFunctionData({ abi, functionName: "addr", args: [node, 2147492101n] })
  ]

  return [
    ensSample(contracts.universalResolver, { abi, functionName: "findResolver", args: [dns] }),
    ensSample(contracts.ensRegistry, { abi, functionName: "resolver", args: [node] }),
    ...reads.map((data) =>
      ensSample(contracts.universalResolver, {
        abi,
        functionName: "resolveWithGateways",
        args: [dns, data, ["x-batch-gateway:true"]]
      })
    )
  ]
}

// The two setters differ in how they name a name: by its hash in ENSv1, and written out in ENSv2.
const ensWrites = ({ name, owner, resolver }: typeof ensName | typeof ensV2Name): ReadonlyArray<Sample> => {
  const abi = ensAbi
  const dns = toHex(packetToBytes(name))
  const node = namehash(name)
  const isV2 = name === ensV2Name.name
  const data = isV2
    ? [
      encodeFunctionData({ abi: ensV2Abi, functionName: "setText", args: [dns, "avatar", "1"] }),
      encodeFunctionData({ abi: ensV2Abi, functionName: "setAddress", args: [dns, 2147492101n, receiver] })
    ]
    : [
      encodeFunctionData({ abi, functionName: "setText", args: [node, "avatar", "1"] }),
      encodeFunctionData({ abi, functionName: "setAddr", args: [node, 2147492101n, receiver] })
    ]

  return [
    ensSample(resolver, { abi, functionName: "supportsInterface", args: ["0xb4436dde"] }),
    ensSample(resolver, { abi, functionName: "multicall", args: [data] }, owner),
    // Somebody without the right to change the records.
    { ...ensSample(resolver, { abi, functionName: "multicall", args: [data] }, receiver), label: `ens refused ${name}` }
  ]
}

const seaportSample = (to: Address, call: EncodeFunctionDataParameters<typeof seaportAbi>, from?: Address): Sample => ({
  label: `seaport ${call.functionName}`,
  from,
  to,
  data: encodeFunctionData(call)
})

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
      const rights = keccak256(toBytes("adapter8004.manage"))

      return [
        ...apeSamples.flat(),
        // What each contract says it is. The punk contract answers none of them.
        ...[nft, kitty, wrappedName, punk].flatMap(({ address, tokenId }) => [
          ...(["0x80ac58cd", "0xd9b67a26", "0x0f632fb3"] as const).map((interfaceId) =>
            sample(address, { abi, functionName: "supportsInterface", args: [interfaceId] })
          ),
          sample(address, { abi, functionName: "ownerOf", args: [tokenId] })
        ]),
        // What a list of somebody's NFTs reads.
        ...[nft, kitty].map(({ address }) =>
          sample(address, { abi, functionName: "supportsInterface", args: ["0x780e9d63"] })
        ),
        ...(["name", "symbol"] as const).map((functionName) => ({
          label: `apes ${functionName}`,
          to: nft.address,
          data: encodeFunctionData({ abi: collectionAbi, functionName })
        })),
        ...([[nft, "tokenURI"], [wrappedName, "uri"]] as const).map(([{ address, tokenId }, functionName]) => ({
          label: `metadata ${functionName}`,
          to: address,
          data: encodeFunctionData({ abi: collectionAbi, functionName, args: [tokenId] })
        })),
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
          args: [receiver, nft.address, nft.tokenId, rights, true]
        }, holder),
        sample(contracts.delegateRegistry, {
          abi,
          functionName: "checkDelegateForERC721",
          args: [receiver, holder, nft.address, nft.tokenId, rights]
        }),
        ...[ensName.name, ensV2Name.name, "nobody-registered-this-name.eth"].flatMap(ensSamples),
        // A name nobody made, which the parent's resolver answers for.
        ensSample(contracts.universalResolver, {
          abi: ensAbi,
          functionName: "findResolver",
          args: [toHex(packetToBytes(`agent.${ensV2Name.name}`))]
        }),
        ...[ensName, ensV2Name].flatMap(ensWrites),
        ...(["paused", "getDomainHash"] as const).map((functionName) => ({
          label: `delegation ${functionName}`,
          to: delegationContracts.manager,
          data: encodeFunctionData({ abi: delegationAbi, functionName })
        })),
        {
          label: "reputation getClients",
          to: contracts.reputationRegistry,
          data: encodeFunctionData({ abi: reputationAbi, functionName: "getClients", args: [agentId] })
        },
        {
          label: "reputation giveFeedback",
          from: receiver,
          to: contracts.reputationRegistry,
          data: encodeFunctionData({
            abi: reputationAbi,
            functionName: "giveFeedback",
            args: [agentId, 87n, 0, "starred", "", "", "", zeroHash]
          })
        },
        {
          label: "validation getIdentityRegistry",
          to: validationRegistry,
          data: encodeFunctionData({ abi: validationAbi, functionName: "getIdentityRegistry" })
        },
        {
          label: "tools registerTool",
          from: receiver,
          to: contracts.toolRegistry,
          data: encodeFunctionData({
            abi: toolAbi,
            functionName: "registerTool",
            args: [fileUrl, keccak256("0x01"), contracts.toolHolderPredicate]
          })
        },
        // Nobody published this one, so this reverts, after it asked the registry.
        {
          label: "tools setCollections",
          from: receiver,
          to: contracts.toolHolderPredicate,
          data: encodeFunctionData({ abi: toolAbi, functionName: "setCollections", args: [100_000n, [nft.address]] })
        },
        seaportSample(contracts.seaport, { abi: seaportAbi, functionName: "information" }),
        seaportSample(contracts.seaport, { abi: seaportAbi, functionName: "getCounter", args: [receiver] }),
        seaportSample(contracts.seaport, { abi: seaportAbi, functionName: "getOrderStatus", args: [zeroHash] }),
        seaportSample(openSeaConduit.controller, {
          abi: seaportAbi,
          functionName: "getConduit",
          args: [openSeaConduit.key]
        }),
        // The holder approved nothing, so this reverts, after the conduit looked whether Seaport may use it.
        seaportSample(openSeaConduit.address, {
          abi: seaportAbi,
          functionName: "execute",
          args: [[{ itemType: 2, token: nft.address, from: holder, to: receiver, identifier: nft.tokenId, amount: 1n }]]
        }, contracts.seaport),
        {
          label: "usdc balanceOf",
          to: usdc,
          data: encodeFunctionData({ abi: usdcAbi, functionName: "balanceOf", args: [receiver] })
        },
        // Signed by nobody, so this reverts, after it read what a right one needs.
        {
          label: "usdc transferWithAuthorization",
          from: receiver,
          to: usdc,
          data: encodeFunctionData({
            abi: usdcAbi,
            functionName: "transferWithAuthorization",
            args: [holder, receiver, 1n, 0n, 2n ** 40n, zeroHash, `0x${"11".repeat(64)}1b`]
          })
        }
      ]
    },
    // Nothing above calls these, so nothing copies their code: making an account never calls its implementation, and only a
    // budget a holder signed gets to MetaMask's contracts.
    reads: ({ client }) =>
      Promise.all(
        [contracts.accountImplementation, ...Object.values(delegationContracts)].map((address) =>
          getCode(client, { address })
        )
      ),
    contracts: {
      identityRegistry: { address: contracts.identityRegistry, abi: agentAbi },
      adapter: { address: contracts.adapter, abi: agentAbi },
      accountRegistry: { address: contracts.accountRegistry, abi: agentAbi },
      accountImplementation: { address: contracts.accountImplementation, abi: agentAbi },
      delegateRegistry: { address: contracts.delegateRegistry, abi: agentAbi }
    }
  })
) {}
