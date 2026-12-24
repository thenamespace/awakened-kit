import type { OwnedNft } from "@awakened-fun/widget"

export const idOf = ({ address, chainId, tokenId }: OwnedNft.OwnedNft): string =>
  `${chainId}:${address.toLowerCase()}:${tokenId}`
