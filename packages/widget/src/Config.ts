/**
 * What a site tells the widget about the chain: how to reach it, which NFTs a visitor can choose from, and what waking one sets up.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as AgentFile from "@awakened-fun/sdk/AgentFile"
import type * as Awakened from "@awakened-fun/sdk/Awakened"
import type * as Identity from "@awakened-fun/sdk/Identity"

import type { Feature } from "./Feature.ts"
import type * as NftSource from "./NftSource.ts"
import type { OwnedNft } from "./OwnedNft.ts"

/**
 * The widget's settings for the chain.
 *
 * **Details**
 *
 * - Waking registers the agent in the holder's own wallet. It cannot be undone. `features` say what else is set up with it.
 * - An NFT that is an agent already is never registered again: the widget shows it awake.
 *
 * **Gotchas**
 *
 * Make it once, outside of a component. Another object makes the widget look for the visitor's NFTs again.
 *
 * **Example** (A site for one collection, with wagmi)
 *
 * ```ts
 * import * as Wagmi from "@awakened-fun/sdk/Wagmi"
 * import { type Config, Feature, NftSource } from "@awakened-fun/widget"
 *
 * const config: Config.Config = {
 *   client: Wagmi.fromConfig(wagmiConfig),
 *   source: NftSource.alchemy({ url: "/api/nfts" }),
 *   collections: [{ chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D" }],
 *   features: [Feature.nftWallet(), Feature.name({ issuer })]
 * }
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Config
  extends Pick<NftSource.list.Parameters, "chains" | "collections" | "filter" | "includeSpam" | "source">
{
  /** The SDK's client, with the visitor's wallet: `Wagmi.fromConfig(…)` or `Awakened.make(…)`. */
  readonly client: Awakened.Awakened
  /**
   * What waking sets up besides the agent itself. Each can ask the visitor for one more thing.
   *
   * @default none
   */
  readonly features?: ReadonlyArray<Feature> | undefined
  /**
   * What the agent's file says, over the NFT's own name, description and picture.
   *
   * @default the NFT's own
   */
  readonly file?: ((nft: OwnedNft) => Partial<AgentFile.make.Options>) | undefined
  /**
   * Puts the agent's file on your server or IPFS, and answers with its URL. It saves the visitor gas.
   *
   * @default the file is stored onchain
   */
  readonly upload?: Identity.Upload | undefined
}
