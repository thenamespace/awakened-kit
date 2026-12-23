import { concatHex, type Hex, hexToNumber, hexToString, numberToHex, size, slice, stringToHex, zeroHash } from "viem"

/**
 * The adapter's number of each kind of review. 1 confirms an account, which is no review.
 *
 * @internal
 */
export const typeIds = { star: 2, rating: 3, comment: 4, transaction: 5 } as const

/**
 * What a review says.
 *
 * @internal
 */
export type Content =
  | { readonly type: "star"; readonly isStarred: boolean }
  | { readonly type: "rating"; readonly rating: number; readonly text: string | null }
  | { readonly type: "comment"; readonly text: string }
  | {
    readonly type: "transaction"
    readonly rating: number
    readonly reference: Hex | null
    readonly text: string | null
  }

/** @internal */
export const maxRating = 100

const scoreBytes = (rating: number) => numberToHex(rating, { size: 1 })

/** @internal */
export const encode = (content: Content): Hex => {
  switch (content.type) {
    case "star":
      return scoreBytes(content.isStarred ? 1 : 0)
    case "rating":
      return concatHex([scoreBytes(content.rating), stringToHex(content.text ?? "")])
    case "comment":
      return stringToHex(content.text)
    case "transaction":
      return concatHex([
        scoreBytes(content.rating),
        content.reference ?? zeroHash,
        stringToHex(content.text ?? "")
      ])
  }
}

// The text after the first `start` bytes. viem refuses to slice at the end.
const textFrom = (data: Hex, start: number): string | null =>
  size(data) > start ? hexToString(slice(data, start)) : null

/**
 * What an attestation says, or `undefined` for one that is no review, or that its type's rules call invalid. The adapter
 * takes any bytes.
 *
 * @internal
 */
export const decode = ({ data, type }: { readonly type: number; readonly data: Hex }): Content | undefined => {
  const length = size(data)
  if (type === typeIds.comment) return length === 0 ? undefined : { type: "comment", text: hexToString(data) }
  if (length === 0) return undefined

  const score = hexToNumber(slice(data, 0, 1))
  if (type === typeIds.star) {
    return length === 1 && score <= 1 ? { type: "star", isStarred: score === 1 } : undefined
  }
  if (score > maxRating) return undefined
  if (type === typeIds.rating) return { type: "rating", rating: score, text: textFrom(data, 1) }
  if (type !== typeIds.transaction || length < 33) return undefined

  const reference = slice(data, 1, 33)

  return {
    type: "transaction",
    rating: score,
    reference: reference === zeroHash ? null : reference,
    text: textFrom(data, 33)
  }
}
