import type { OwnedNft } from "@awakened-fun/widget"

export const idOf = (
  { address, chainId, tokenId }: Pick<OwnedNft.OwnedNft, "address" | "chainId" | "tokenId">
): string => `${chainId}:${address.toLowerCase()}:${tokenId}`
