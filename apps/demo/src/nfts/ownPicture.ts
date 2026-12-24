import type { OwnedNft } from "@awakened-fun/widget"

/** An NFT around a picture, for one that is on no chain. */
export const nftOfPicture = (url: string): OwnedNft.OwnedNft => ({
  chainId: 1,
  address: "0x000000000000000000000000000000000000dEaD",
  tokenId: BigInt(Date.now() % 10_000),
  standard: "erc721",
  amount: 1n,
  name: "My NFT",
  description: null,
  image: { url, thumbnailUrl: null, originalUrl: null, contentType: null },
  traits: [],
  collection: { name: "My collection", symbol: null, imageUrl: null },
  tokenUri: null,
  isSpam: false
})
