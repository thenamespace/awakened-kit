/** Apart from the schema of an NFT, which the pages that show one do not need. */
import type { OwnedNft } from "../../OwnedNft.ts"

// "Unrevealed agent", "Not revealed yet", "Pre-reveal". A description is left out: a revealed one often tells of the reveal too.
const unrevealedWords = /(?<![a-z])(?:un|pre[\s_-]?|not[\s_-](?:yet[\s_-])?)reveal(?:ed)?(?![a-z])/iu
// What the common templates call the file that every token shares until then.
const hiddenFile = /\/(?:hidden|unrevealed|pre[_-]?reveal)(?:\.[a-z]+)?(?:[?#]|$)/iu

/** @internal */
export const isUnrevealed = (
  { image, name, tokenUri }: Pick<OwnedNft, "name" | "tokenUri"> & {
    readonly image: Pick<OwnedNft["image"], "originalUrl" | "url">
  }
): boolean =>
  unrevealedWords.test(name ?? "")
  || [tokenUri, image.url, image.originalUrl].some((link) =>
    link !== null && !link.startsWith("data:") && hiddenFile.test(link)
  )
