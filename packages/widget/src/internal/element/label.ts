/** What somebody typed, as the first part of a name on the network. Empty when nothing of it can be used. @internal */
export const labelOf = (name: string): string =>
  name
    .toLowerCase()
    .normalize("NFKD")
    // The accents, which are characters of their own by now.
    .replace(/\p{M}+/gu, "")
    .replace(/[^a-z0-9]+/gu, "-")
    .replace(/^-+|-+$/gu, "")

/** @internal */
export const shorten = (text: string): string => text.length > 14 ? `${text.slice(0, 6)}…${text.slice(-4)}` : text
