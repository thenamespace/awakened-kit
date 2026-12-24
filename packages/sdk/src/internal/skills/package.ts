import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { bytesToHex, type Hash, type Hex, slice } from "viem"

import { decode as decodeCbor } from "./cbor.ts"

const base32 = "abcdefghijklmnopqrstuvwxyz234567"

/**
 * A link as IPFS writes it: `bafy…` for a package, `bafk…` for a file.
 *
 * @internal
 */
export const toCid = (link: Hex): string => {
  // 36 bytes are 288 bits, and 58 digits hold 290.
  const digits = (BigInt(slice(link, 1)) << BigInt(2)).toString(32).padStart(58, "0")

  return `b${[...digits].map((digit) => base32[parseInt(digit, 32)]).join("")}`
}

/**
 * The link to the package with this hash.
 *
 * @internal
 */
export const packageLink = (hash: Hash): Hex => `0x0001711220${hash.slice(2)}`

/**
 * The hash of the file a link leads to.
 *
 * @internal
 */
export const hashIn = (link: Hex): Hash => slice(link, 5)

// ERC-8338's rules for a path.
const Path = Schema.String.check(
  Schema.makeFilter((path) =>
    !path.includes("\\") && path.split("/").every((segment) => segment !== "" && segment !== "." && segment !== "..")
    || "a relative path"
  )
)
const Link = Schema.instanceOf(Uint8Array)
const File = Schema.Struct({ path: Path, cid: Link })

const SkillRoot = Schema.Struct({
  md: File,
  manifest: Link,
  entry: Schema.Struct({ ...File.fields, profile: Schema.String }),
  license: Schema.optionalKey(File),
  files: Schema.optionalKey(Schema.Record(Path, Link)),
  confidentiality: Schema.optionalKey(Link),
  prev: Schema.optionalKey(Link)
})
const decode = Schema.decodeUnknownResult(SkillRoot, { onExcessProperty: "error" })

/**
 * What a read needs of a package.
 *
 * @internal
 */
export interface Package {
  /** The link to the main document, as it was published. */
  readonly document: Hex
  /** Whether some of its files are encrypted. */
  readonly isConfidential: boolean
}

/**
 * Reads the package a skill's hash stands for, by all rules of ERC-8338 that need no other file.
 *
 * @internal
 */
export const parse = (bytes: Uint8Array, version: bigint): Result.Result<Package, string> =>
  Result.gen(function*() {
    const { confidentiality, entry, files = {}, license, md, prev } = yield* Result.mapError(
      decode(yield* decodeCbor(bytes)),
      ({ message }) => message
    )
    if (Object.hasOwn(files, md.path)) return yield* Result.fail("its main document is there twice")
    if (license !== undefined && (license.path === md.path || Object.hasOwn(files, license.path))) {
      return yield* Result.fail("its license is there twice")
    }
    const started = entry.path === md.path ? md.cid : Object.hasOwn(files, entry.path) ? files[entry.path] : undefined
    if (started === undefined || bytesToHex(started) !== bytesToHex(entry.cid)) {
      return yield* Result.fail("it starts with a file it does not have")
    }
    if ((version > BigInt(1)) !== (prev !== undefined)) {
      return yield* Result.fail("only a package after the first has to name the one before")
    }

    return { document: bytesToHex(md.cid), isConfidential: confidentiality !== undefined }
  })
