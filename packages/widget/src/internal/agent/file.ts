import * as AgentFile from "@awakened-fun/sdk/AgentFile"

import type { Config } from "../../Config.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { titleOf } from "../look/look.ts"

/** Onchain, every letter costs gas, and some collections tell their whole story on each NFT. */
const longest = 280

const describe = ({ description }: OwnedNft): string => {
  const text = description ?? ""

  return text.length > longest ? `${text.slice(0, longest - 1).trimEnd()}…` : text
}

// The link the NFT itself names outlives a provider's copy. A picture inside the file would cost gas for every byte.
const pictureOf = ({ image: { originalUrl, thumbnailUrl, url } }: OwnedNft): string =>
  [originalUrl, url, thumbnailUrl].find((link) => link !== null && !link.startsWith("data:")) ?? ""

/** The agent's file: the NFT's own words, then what the features add, then what the site says. @internal */
export const fileOf = (nft: OwnedNft, { features = [], file }: Config): AgentFile.AgentFile => {
  const parts = [...features.map((feature) => feature.file?.(nft)), file?.(nft)].map((part = {}) => part)

  return AgentFile.make({
    name: titleOf(nft),
    description: describe(nft),
    image: pictureOf(nft),
    ...Object.assign({}, ...parts),
    services: parts.flatMap(({ services = [] }) => services)
  })
}
