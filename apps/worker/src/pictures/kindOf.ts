// One character for each byte. A decoder's "latin1" is really windows-1252, which changes the first byte of a PNG.
const text = (bytes: Uint8Array, start: number, end: number) => String.fromCharCode(...bytes.subarray(start, end))

const svg = /^(?:\u00EF\u00BB\u00BF)?\s*(?:<\?xml[^>]*>\s*|<!--[\s\S]*?-->\s*|<!doctype svg[^>]*>\s*)*<svg[\s>]/iu

/**
 * What kind of picture a file is, from its first bytes, or `undefined` for anything else. What a server says it is cannot be trusted: Alchemy
 * has pages of errors that it calls `image/png`.
 */
export const kindOf = (bytes: Uint8Array): string | undefined => {
  const start = text(bytes, 0, 12)
  if (start.startsWith("\u0089PNG\r\n")) return "image/png"
  if (start.startsWith("\u00FF\u00D8\u00FF")) return "image/jpeg"
  if (start.startsWith("GIF8")) return "image/gif"
  if (/^RIFF[\s\S]{4}WEBP/u.test(start)) return "image/webp"
  if (/^[\s\S]{4}ftypavi[fs]/u.test(start)) return "image/avif"

  return svg.test(text(bytes, 0, 2048)) ? "image/svg+xml" : undefined
}
