import type { OwnedNft } from "@awakened-fun/widget"

export const titleOf = ({ collection, name, tokenId }: OwnedNft.OwnedNft): string =>
  name ?? `${collection.name ?? ""} #${tokenId}`.trim()

export const pictureOf = ({ image: { thumbnailUrl, url } }: OwnedNft.OwnedNft): string | undefined =>
  thumbnailUrl ?? url ?? undefined
