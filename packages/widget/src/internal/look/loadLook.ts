import type { Appearance } from "../../Appearance.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import { standAlone } from "./artwork.ts"
import { artworkOf, dress, type Look } from "./look.ts"
import { loadPicture } from "./pictures.ts"
import { resolve, type Resolved } from "./resolve.ts"

const pictureLinks = (
  { card, cutout, egg, eyes, light, material, patterns, print, share }: Resolved
): ReadonlyArray<string> =>
  [
    cutout,
    ...patterns.map((pattern) => pattern.type === "image" ? pattern.url : null),
    print.logo,
    print.wrap,
    ...print.stickers.map(({ image }) => image ?? null),
    eyes.style === "image" ? eyes.image : null,
    eyes.style === "image" ? eyes.awakeImage : null,
    card.back,
    egg.wrap,
    material.shineMap,
    material.embossMap,
    light.particleImage,
    share.isOn ? share.picture.image : null
  ].filter((link) => link !== null).filter((link) => link !== "")

/**
 * Reads everything an NFT needs to be drawn in an appearance.
 *
 * @internal
 */
export const loadLook = async (nft: OwnedNft, appearance: Appearance): Promise<Look> => {
  const artwork = await artworkOf(nft)
  // Nothing of the designer loads for a site that chose a look itself.
  const designed = appearance.preset === "auto"
    ? (await import("../design/designer.ts")).design(nft, artwork, appearance, 1)[0]?.appearance
    : undefined
  const resolved = resolve(appearance, designed)
  const loaded = await Promise.all(
    pictureLinks(resolved).map((link) => loadPicture(link).then((image) => [link, image] as const))
  )
  const pictures = new Map(loaded.filter((entry): entry is [string, HTMLImageElement] => entry[1] !== null))
  const alone = resolved.cutout === null ? undefined : pictures.get(resolved.cutout)
  const figure = alone === undefined ? null : standAlone(alone, artwork)

  return {
    ...dress(nft, figure === null ? artwork : { ...artwork, figure }, resolved),
    pictures,
    unreadable: loaded.filter(([, image]) => image === null).map(([link]) => link)
  }
}
