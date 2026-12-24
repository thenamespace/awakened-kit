/**
 * What waking an NFT sets up besides the agent itself. The site chooses, and the visitor sees no list to tick.
 *
 * **Details**
 *
 * - Everything goes out with the registration: one approval in a wallet that can batch, and one for each part in others.
 * - A feature is a plain object, so a site can write its own.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as Agent from "@awakened-fun/sdk/Agent"
import type * as AgentFile from "@awakened-fun/sdk/AgentFile"
import * as Delegate from "@awakened-fun/sdk/Delegate"
import * as Endpoints from "@awakened-fun/sdk/Endpoints"
import * as Metadata from "@awakened-fun/sdk/Metadata"
import type * as Name from "@awakened-fun/sdk/Name"
import * as NftWallet from "@awakened-fun/sdk/NftWallet"
import * as Payments from "@awakened-fun/sdk/Payments"
import type * as Write from "@awakened-fun/sdk/Write"
import type { Address } from "viem"

import type { OwnedNft } from "./OwnedNft.ts"

/**
 * One thing that waking sets up.
 *
 * **Example** (A feature of your own)
 *
 * ```ts
 * import { Write } from "@awakened-fun/sdk"
 * import type { Feature } from "@awakened-fun/widget"
 *
 * const join: Feature.Feature = {
 *   id: "join-club",
 *   file: () => ({ supportedTrust: ["reputation"] }),
 *   writes: ({ chainId }) => [Write.fromCalls({ chainId, calls: [{ to: club, data: "0xb688a363" }] })]
 * }
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Feature {
  readonly id: string
  /** What it adds to the agent's file. */
  readonly file?: ((nft: OwnedNft) => Partial<AgentFile.make.Options>) | undefined
  /**
   * The writes it sends after the registration. `agent` is what the NFT has before it: its holder, its standard and its wallet, but no
   * identity yet.
   */
  readonly writes?: ((nft: OwnedNft, agent: Agent.Agent) => ReadonlyArray<Write.Write.Any>) | undefined
  /** Who gives it a name. With one, the widget asks for a name after waking. */
  readonly naming?: Naming | undefined
}

/**
 * How names are given.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Naming extends Name.Additions {
  /** Your API for names. What it issues ends in its `parent`. */
  readonly issuer: Name.Issuer
  /**
   * Asks the holder for a free signature, so your API knows who asks. It is one more prompt.
   *
   * @default false
   */
  readonly sign?: boolean | undefined
}

/**
 * Creates the NFT's own wallet (ERC-6551), which moves with the NFT when it is sold.
 *
 * **Details**
 *
 * Tokens that many can hold have none, and are woken without it.
 *
 * **Example** (Turning it on)
 *
 * ```ts import.meta.vitest
 * import { Feature } from "@awakened-fun/widget"
 *
 * Feature.nftWallet().id // => "nft-wallet"
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const nftWallet = (): Feature => ({
  id: "nft-wallet",
  writes: (nft, { wallet }) => wallet === null || wallet.isCreated ? [] : [NftWallet.create({ nft })]
})

/**
 * Says where the agent gets paid (ERC-8004): in the NFT's own wallet, which it creates, or at `to`.
 *
 * **Details**
 *
 * The visitor signs once more, for the address.
 *
 * **Gotchas**
 *
 * The visitor has to be able to sign for `to`, so it is an address of theirs and not one of yours.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const payments = ({ to }: { readonly to?: Address | undefined } = {}): Feature => ({
  id: "payments",
  writes: (nft, { wallet }) => to === undefined && wallet === null ? [] : [Payments.set({ nft, to })]
})

/**
 * Asks for a name after waking, and has your API issue it (ENS).
 *
 * **Example** (With an API of your own)
 *
 * ```ts
 * import { Feature } from "@awakened-fun/widget"
 *
 * const naming = Feature.name({
 *   issuer: {
 *     parent: "example.eth",
 *     find: (nft) => api.findName(nft),
 *     check: (label) => api.checkLabel(label),
 *     issue: (request) => api.issueName(request)
 *   }
 * })
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const name = (naming: Naming): Feature => ({ id: "name", naming })

/**
 * Says in the agent's file where it can be reached: an MCP server, an A2A card and a page. It costs no approval.
 *
 * **Example** (A page for each NFT)
 *
 * ```ts import.meta.vitest
 * import { Feature } from "@awakened-fun/widget"
 *
 * Feature.links(({ tokenId }) => ({ web: `https://example.com/agents/${tokenId}` })).id // => "links"
 * ```
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const links = (linksOf: (nft: OwnedNft) => Endpoints.Endpoints): Feature => ({
  id: "links",
  file: (nft) => ({ services: Endpoints.toServices(linksOf(nft)) })
})

/**
 * Stores values onchain that other contracts and apps can read (ERC-8004).
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const metadata = (entriesOf: (nft: OwnedNft) => Metadata.set.Options["entries"]): Feature => ({
  id: "metadata",
  writes: (nft) => [Metadata.set({ nft, entries: entriesOf(nft) })]
})

/**
 * Lets an address of yours change the agent for its holder (delegate.xyz). It can never move the NFT or use its wallet.
 *
 * **Gotchas**
 *
 * Tell your visitors on the page. The widget does not say it.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const delegate = ({ address }: { readonly address: Address }): Feature => ({
  id: "delegate",
  writes: (nft) => [Delegate.allow({ nft, address })]
})
