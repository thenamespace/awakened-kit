import type { Appearance } from "../../Appearance.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { loadLook } from "../look/loadLook.ts"
import { idOf, type Look } from "../look/look.ts"
import { loadFonts } from "../print/type.ts"
import { styles } from "../style/styles.ts"

/** Pictures of packs are drawn in steps of this many pixels, so one that was drawn ahead fits. */
const step = 120
/** How many pictures are kept. */
const kept = 24

/** @internal */
export type AppearanceOf = Appearance | ((nft: OwnedNft | null) => Appearance)

/** Dresses NFTs in the site's appearance, once for each. @internal */
export class Looks {
  private readonly appearance: AppearanceOf
  private readonly known = new Map<string, Promise<Look>>()
  private readonly pictures = new Map<string, Promise<HTMLCanvasElement>>()

  constructor(appearance: AppearanceOf) {
    this.appearance = appearance
  }

  of(nft: OwnedNft): Promise<Look> {
    const id = idOf(nft)
    const known = this.known.get(id)
    if (known !== undefined) return known
    const appearance = typeof this.appearance === "function" ? this.appearance(nft) : this.appearance
    const look = loadLook(nft, appearance)
    this.known.set(id, look)

    return look
  }

  /** The same, once its texts can be drawn too. */
  async typeset(nft: OwnedNft): Promise<Look> {
    const look = await this.of(nft)
    await loadFonts(look.appearance.print.font)

    return look
  }

  /** A picture of its sealed pack, at least `width` pixels wide. */
  picture(nft: OwnedNft, width: number): Promise<HTMLCanvasElement> {
    const wide = Math.min(960, Math.ceil(width / step) * step)
    const id = `${idOf(nft)} ${wide}`
    const known = this.pictures.get(id)
    if (known !== undefined) return known
    const picture = this.typeset(nft).then(async (look) => {
      const { drawClosed } = await styles[look.appearance.style].snapshot()

      return drawClosed(look, wide)
    })
    this.pictures.set(id, picture)
    const [oldest] = this.pictures.keys()
    if (this.pictures.size > kept && oldest !== undefined) this.pictures.delete(oldest)

    return picture
  }

  /** The appearance of what belongs to no NFT: the button, and the steps before one is chosen. */
  get general(): Appearance {
    return typeof this.appearance === "function" ? this.appearance(null) : this.appearance
  }
}

/** The small picture on a pack in the list. @internal */
export const faceOf = ({ image: { thumbnailUrl, url } }: OwnedNft): string | null =>
  [thumbnailUrl, url].find((link) => link !== null && /^(?:https|data|blob):/iu.test(link)) ?? null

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

/** The packs on the first step, before anybody is connected. @internal */
export const fan = [6, 21, 7].map((index) => standIn(index))
