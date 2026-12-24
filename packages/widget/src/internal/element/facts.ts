import * as Deployments from "@awakened-fun/sdk/Deployments"

import type { Fact } from "../../Appearance.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { titleOf } from "../look/look.ts"
import type { Resolved } from "../look/resolve.ts"
import type { PrintedFact } from "../print/card.ts"
import type { Values } from "../share/template.ts"
import { shorten } from "./label.ts"

/** What is known of an NFT that is awake. @internal */
export interface Known {
  /** The full name. */
  readonly name: string | null
  readonly agentId: string | null
  readonly wallet: string | null
}

/** Where people look things up on a chain. */
interface Sites {
  readonly name: string
  readonly explorer: string
  /** One token of a contract, on that explorer. */
  readonly tokenPath: (address: string, tokenId: bigint | string) => string
  readonly ens: string
  /** The chain's name on OpenSea and 8004scan, or `null` where they do not know it. */
  readonly openSea: string | null
  readonly agents: string | null
}

const onEtherscan = (address: string, tokenId: bigint | string) => `/nft/${address}/${tokenId}`
const onBlockscout = (address: string, tokenId: bigint | string) => `/token/${address}/instance/${tokenId}`
const ens = "https://app.ens.domains"

const sites: ReadonlyMap<number, Sites> = new Map([
  [1, {
    name: "Ethereum",
    explorer: "https://etherscan.io",
    tokenPath: onEtherscan,
    ens,
    openSea: "ethereum",
    agents: "ethereum"
  }],
  [8453, {
    name: "Base",
    explorer: "https://basescan.org",
    tokenPath: onEtherscan,
    ens,
    openSea: "base",
    agents: "base"
  }],
  [4663, {
    name: "Robinhood Chain",
    explorer: "https://robinhoodchain.blockscout.com",
    tokenPath: onBlockscout,
    ens,
    openSea: "robinhood",
    agents: null
  }],
  // OpenSea closed its site for test networks.
  [11155111, {
    name: "Sepolia",
    explorer: "https://sepolia.etherscan.io",
    tokenPath: onEtherscan,
    ens: "https://sepolia.app.ens.domains",
    openSea: null,
    agents: "sepolia"
  }]
])

/** Where each fact can be looked up. `null` for one that is not there yet, or that nobody shows. */
const linksOf = (
  { address, chainId, tokenId }: OwnedNft,
  { agentId, name, wallet }: Known
): Readonly<Record<Fact, string | null>> => {
  const site = sites.get(chainId)
  if (site === undefined) return { name: null, agent: null, wallet: null, nft: null }
  const { agents, explorer, openSea, tokenPath } = site
  const registry = Deployments.get({ chainId })?.contracts.identityRegistry

  return {
    name: name === null ? null : `${site.ens}/${encodeURIComponent(name)}`,
    agent: agentId === null
      ? null
      : agents !== null
      ? `https://8004scan.io/agents/${agents}/${agentId}`
      : registry === undefined
      ? null
      : explorer + tokenPath(registry, agentId),
    wallet: wallet === null ? null : `${explorer}/address/${wallet}`,
    nft: openSea === null
      ? explorer + tokenPath(address, tokenId)
      : `https://opensea.io/item/${openSea}/${address}/${tokenId}`
  }
}

/** The lines on the back. A name is left out where nobody gives one. @internal */
export const factsOf = (
  nft: OwnedNft,
  known: Known,
  { card: { facts }, words }: Resolved,
  canName: boolean
): ReadonlyArray<PrintedFact> => {
  const { agentId, name, wallet } = known
  const links = linksOf(nft, known)
  const values = {
    name: [words.factName, name],
    agent: [words.factAgent, agentId === null ? null : `#${agentId}`],
    wallet: [words.factWallet, wallet === null ? null : shorten(wallet)],
    nft: [words.factNft, titleOf(nft)]
  } as const

  return facts.filter((fact) => fact !== "name" || canName || name !== null).map((fact) => {
    const [label, value] = values[fact]

    return { fact, label, value: value ?? words.factNone, link: links[fact] }
  })
}

/** What the texts to share can say. @internal */
export const valuesOf = (nft: OwnedNft, known: Known, given: string): Values => {
  const { agentId, name, wallet } = known
  const links = linksOf(nft, known)

  return {
    title: given === "" ? titleOf(nft) : given,
    name: given,
    address: name,
    nft: titleOf(nft),
    collection: nft.collection.name,
    id: `${nft.tokenId}`,
    agent: agentId,
    wallet,
    chain: sites.get(nft.chainId)?.name ?? null,
    agentUrl: links.agent,
    nftUrl: links.nft,
    // What comes after the path can be private.
    page: window.location.origin + window.location.pathname
  }
}
