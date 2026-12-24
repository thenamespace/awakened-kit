import type { Appearance } from "../../Appearance.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { idOf, loadLook, type Look } from "../look/look.ts"
import { loadFonts } from "../print/type.ts"

/** @internal */
export type AppearanceOf = Appearance | ((nft: OwnedNft) => Appearance)

/** Dresses NFTs in the site's appearance, once for each. @internal */
export class Looks {
  private readonly appearance: AppearanceOf
  private readonly known = new Map<string, Promise<Look>>()

  constructor(appearance: AppearanceOf) {
    this.appearance = appearance
  }

  of(nft: OwnedNft): Promise<Look> {
    const id = idOf(nft)
    const known = this.known.get(id)
    if (known !== undefined) return known
    const appearance = typeof this.appearance === "function" ? this.appearance(nft) : this.appearance
    const look = Promise.all([loadLook(nft, appearance), loadFonts(appearance.print?.font ?? null)]).then(([made]) =>
      made
    )
    this.known.set(id, look)

    return look
  }

  /** The appearance where there is no NFT yet. */
  get general(): Appearance {
    return typeof this.appearance === "function" ? {} : this.appearance
  }
}

/** Stands in for an NFT that is not known yet. Its picture is a drawing in a colour of its own. @internal */
export const standIn = (index: number): OwnedNft => ({
  chainId: 1,
  address: "0x0000000000000000000000000000000000000000",
  tokenId: BigInt(index),
  standard: null,
  amount: BigInt(1),
  name: "?",
  description: null,
  image: { url: null, thumbnailUrl: null, originalUrl: null, contentType: null },
  traits: [],
  collection: { name: null, symbol: null, imageUrl: null },
  tokenUri: null,
  isSpam: null
})
