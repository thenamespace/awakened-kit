import type { OwnedNft } from "@awakened-fun/widget"
import { drawAbstract, drawAnimal, drawPixelPerson, drawRobot } from "../samples/characters.ts"

const kinds = [
  { one: "Hoodie", many: "Common Hoodies", draw: drawAnimal },
  { one: "Robot", many: "Tin Friends", draw: drawRobot },
  { one: "Pixel", many: "Pixel People", draw: drawPixelPerson },
  { one: "Shape", many: "Loose Shapes", draw: drawAbstract }
] as const

/** An NFT around a picture, for one that is on no chain. */
export const nftOf = (
  { collection, id, name, url }: {
    readonly url: string
    readonly id: number
    readonly name: string
    readonly collection: string
  }
): OwnedNft.OwnedNft => ({
  chainId: 1,
  address: "0x000000000000000000000000000000000000dEaD",
  tokenId: BigInt(id),
  standard: "erc721",
  amount: 1n,
  name,
  description: null,
  image: { url, thumbnailUrl: null, originalUrl: null, contentType: null },
  traits: [],
  collection: { name: collection, symbol: null, imageUrl: null },
  tokenUri: null,
  isSpam: false
})

/** Drawn by code, so they belong to nobody. Another `round` has other characters. */
export const samplesOf = (round: number): ReadonlyArray<OwnedNft.OwnedNft> =>
  Array.from({ length: 12 }, (_, i) => {
    const kind = kinds[i % kinds.length] ?? kinds[0]
    const id = round * 12 + i * 5 + 31

    return nftOf({ url: kind.draw(id), id, name: `${kind.one} #${id}`, collection: kind.many })
  })
