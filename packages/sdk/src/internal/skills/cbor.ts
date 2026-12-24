import * as Result from "effect/Result"
import { bytesToHex, type Hex } from "viem"

/**
 * What a skill's package is made of: texts, maps, and links to files. A link is the 37 bytes DAG-CBOR writes: a zero, and a
 * CID of version 1 with a SHA-256 in it.
 *
 * @internal
 */
export type Value = string | Uint8Array | { readonly [key: string]: Value }

interface Cursor {
  readonly bytes: Uint8Array
  offset: number
}

// A package is a map of maps. A deeper one is not a package, and could be deep enough to overflow the stack.
const maxDepth = 2
const linkTag = 42
const link = /^0x0001(?:71|55)1220/u
const text = new TextDecoder("utf-8", { fatal: true, ignoreBOM: true })

const take = (cursor: Cursor, length: number): Result.Result<Uint8Array, string> => {
  const end = cursor.offset + length
  if (end > cursor.bytes.length) return Result.fail("it ends too early")

  const part = cursor.bytes.subarray(cursor.offset, end)
  cursor.offset = end

  return Result.succeed(part)
}

// The kind of the next value and its length, which has to be written in the fewest bytes.
const takeHead = (cursor: Cursor): Result.Result<{ readonly kind: number; readonly length: number }, string> =>
  Result.gen(function*() {
    const [first = 0] = yield* take(cursor, 1)
    const kind = first >> 5
    const short = first & 31
    if (short < 24) return { kind, length: short }
    if (short > 26) return yield* Result.fail("it has a value of a length no package has")

    const size = 2 ** (short - 24)
    const length = Number(bytesToHex(yield* take(cursor, size)))
    if (length < (size === 1 ? 24 : 2 ** (size * 4))) return yield* Result.fail("it has a length in too many bytes")

    return { kind, length }
  })

const takeText = (cursor: Cursor, length: number): Result.Result<string, string> =>
  Result.flatMap(
    take(cursor, length),
    (bytes) => Result.try({ try: () => text.decode(bytes), catch: () => "it has a text that is not UTF-8" })
  )

const takeLink = (cursor: Cursor): Result.Result<Uint8Array, string> =>
  Result.gen(function*() {
    const { kind, length } = yield* takeHead(cursor)
    const bytes = yield* take(cursor, length)
    if (kind !== 2 || length !== 37 || !link.test(bytesToHex(bytes))) {
      return yield* Result.fail("it has a link that is not a CID with a SHA-256")
    }

    return bytes
  })

const takeMap = (cursor: Cursor, size: number, depth: number): Result.Result<Value, string> =>
  Result.gen(function*() {
    if (depth === maxDepth) return yield* Result.fail("it is too deep")

    const entries: Array<readonly [string, Value]> = []
    let previous: Hex = "0x"
    for (let index = 0; index < size; index++) {
      const start = cursor.offset
      const { kind, length } = yield* takeHead(cursor)
      if (kind !== 3) return yield* Result.fail("it has a key that is no text")
      const key = yield* takeText(cursor, length)
      // The order of the encoded keys, which also refuses one that is there twice.
      const encoded = bytesToHex(cursor.bytes.subarray(start, cursor.offset))
      if (encoded <= previous) return yield* Result.fail(`its key "${key}" is not in order`)
      previous = encoded
      entries.push([key, yield* takeValue(cursor, depth + 1)])
    }

    return Object.fromEntries(entries)
  })

const takeValue = (cursor: Cursor, depth: number): Result.Result<Value, string> =>
  Result.flatMap(takeHead(cursor), ({ kind, length }) => {
    if (kind === 3) return takeText(cursor, length)
    if (kind === 5) return takeMap(cursor, length, depth)
    if (kind === 6 && length === linkTag) return takeLink(cursor)

    return Result.fail("it has a value that is no text, map or link")
  })

/**
 * Reads deterministic DAG-CBOR, as far as a skill's package uses it. The same value has one encoding only, and any other is
 * refused: that is what the standard's "decode, encode again and compare" is for.
 *
 * @internal
 */
export const decode = (bytes: Uint8Array): Result.Result<Value, string> =>
  Result.gen(function*() {
    const cursor: Cursor = { bytes, offset: 0 }
    const value = yield* takeValue(cursor, 0)

    return cursor.offset === bytes.length ? value : yield* Result.fail("it has more after its end")
  })
