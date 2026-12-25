/** The file a link leads to on IPFS or Arweave, whatever gateway it goes through. What is there never changes. */
export const pathOf = (link: string): string | undefined =>
  /^(?:(?:ipfs|ar):\/\/(?:ipfs\/)?|https:\/\/[^/]+\/ipfs\/)(.+)$/iu.exec(link)?.[1]

/** The link an NFT names, not a gateway's: `ipfs://…` outlives the gateway. `null` for one that is no picture's or holds the picture. */
export const toOriginal = (link: string): string | null => {
  const path = /^(?:ipfs:\/\/(?:ipfs\/)?|https:\/\/[^/]+\/ipfs\/)(.+)$/iu.exec(link)?.[1]
  if (path !== undefined) return `ipfs://${path}`

  return /^(?:https|ar):\/\//iu.test(link) ? link : null
}

/**
 * Whether a website can read the picture as it is, to draw on it: the picture is in the link, or OpenSea's server has it. Alchemy's lets no
 * other website do that, and OpenSea's has videos too.
 */
export const isReadable = (link: string): boolean =>
  /^data:image\//iu.test(link) ||
  /^https:\/\/(?:i2c|raw2)\.seadn\.io\/[^?#]+\.(?:avif|gif|jpe?g|png|svg|webp)$/iu.test(link)
