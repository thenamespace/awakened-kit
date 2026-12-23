import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"
import { type Hash, keccak256, maxUint256, toBytes, zeroAddress } from "viem"

import type * as Tools from "../../Tools.ts"
import { isEndpointUrl } from "../endpoints/endpoints.ts"
import { canonicalJson } from "./canonicalJson.ts"

/**
 * What the `type` of a tool's manifest says.
 *
 * @internal
 */
export const manifestType = "https://ercs.ethereum.org/ERCS/erc-8257#tool-manifest-v1"

// The limits ERC-8257 sets for a manifest that a stranger wrote.
const maxDepth = 16
const maxNodes = 1024
const maxPrices = 32
const maxRequirements = 256
const maxDataBytes = 4096

const slugPath = /^\/\.well-known\/ai-tool\/[a-z0-9](?:[a-z0-9-]{0,62}[a-z0-9])?\.json$/u
// The standard refuses another host: two that look the same can be different ones.
const asciiHost = /^[^/]*\/\/[!-~]*(?:[/?#]|$)/u
const zeroAccount = new RegExp(`:${zeroAddress}$`, "u")

const bytesIn = (text: string) => new TextEncoder().encode(text).length

const text = (max: number, control: RegExp) =>
  Schema.String.check(Schema.makeFilter((value) => {
    // The standard counts characters, and `length` counts an emoji twice.
    const { length } = [...value]

    return length > 0 && length <= max && !control.test(value) || `1 to ${max} characters, without control characters`
  }))
const HttpsUrl = Schema.String.check(
  Schema.makeFilter((url) => isEndpointUrl(url) && bytesIn(url) <= 2048 || "an https: URL of at most 2048 bytes")
)
const Hex = (pattern: RegExp) => Schema.String.check(Schema.isPattern(pattern))
const Amount = Schema.String.check(
  Schema.makeFilter((amount) =>
    /^(?:0|[1-9]\d{0,77})$/u.test(amount) && BigInt(amount) <= maxUint256 ||
    "a whole number in the token's smallest unit"
  )
)

const Price = Schema.Struct({
  amount: Amount,
  asset: Schema.String,
  recipient: Schema.String,
  protocol: Schema.String
}).check(
  Schema.makeFilter(({ asset, recipient }) =>
    asset.includes("/") && asset.split("/")[0] === recipient.slice(0, recipient.lastIndexOf(":"))
      && !zeroAccount.test(recipient) || "an asset and a recipient on one chain, in CAIP-19 and CAIP-10 form"
  )
)

const Requirement = Schema.Struct({
  kind: Hex(/^0x[0-9a-f]{8}$/u),
  data: Hex(/^0x(?:[0-9a-f]{2})*$/u).check(Schema.isMaxLength(2 + 2 * maxDataBytes)),
  label: Schema.String.check(Schema.makeFilter((label) => bytesIn(label) <= 256 || "at most 256 bytes")),
  links: Schema.optional(Schema.Record(Schema.String, HttpsUrl))
})

// Counts the schemas in a JSON Schema, and how deep they go: the values under these words are schemas with names.
const named = ["properties", "patternProperties", "$defs", "definitions", "dependentSchemas"]
const countNodes = (schema: unknown, depth = 1): number => {
  if (Array.isArray(schema)) return schema.reduce<number>((sum, item) => sum + countNodes(item, depth), 0)
  if (!Predicate.isObject(schema)) return 0
  if (depth > maxDepth) return Infinity

  return Object.entries(schema).reduce(
    (sum, [name, value]) =>
      sum + countNodes(named.includes(name) && Predicate.isObject(value) ? Object.values(value) : value, depth + 1),
    1
  )
}

// Only what ERC-8257 names. Its other fields are extensions, which stay as they are.
const Known = Schema.Struct({
  type: Schema.Literal(manifestType),
  name: text(128, /\p{Cc}/u),
  description: text(500, /[^\P{Cc}\n\r\t]/u),
  endpoint: HttpsUrl,
  inputs: Schema.Record(Schema.String, Schema.Unknown),
  outputs: Schema.Record(Schema.String, Schema.Unknown),
  creatorAddress: Hex(/^0x(?!0{40}$)[0-9a-f]{40}$/u),
  version: Schema.optional(Schema.String),
  image: Schema.optional(HttpsUrl),
  featuredImage: Schema.optional(HttpsUrl),
  tags: Schema.optional(
    Schema.Array(Schema.String.check(Schema.isPattern(/^[a-z0-9](?:[a-z0-9-]{0,30}[a-z0-9])?$/u)))
      .check(Schema.isMaxLength(16), Schema.isUnique())
  ),
  pricing: Schema.optional(Schema.Array(Price).check(Schema.isMinLength(1), Schema.isMaxLength(maxPrices))),
  access: Schema.optional(Schema.Struct({
    logic: Schema.Literals(["AND", "OR"]),
    requirements: Schema.Array(Requirement).check(Schema.isMinLength(1), Schema.isMaxLength(maxRequirements))
  })),
  verifiability: Schema.optional(Schema.Struct({ tier: Schema.String, execution: Schema.String }))
}).check(Schema.makeFilter(({ inputs, outputs }) =>
  countNodes(inputs) + countNodes(outputs) <= maxNodes
  || `inputs and outputs with at most ${maxNodes} schemas, ${maxDepth} deep`
))
const decode = Schema.decodeUnknownResult(Known)

const mapText = (value: unknown, change: (text: string) => string): unknown => {
  if (Predicate.isString(value)) return change(value)
  if (Array.isArray(value)) return value.map((item) => mapText(item, change))

  return Predicate.isObject(value)
    ? Object.fromEntries(Object.entries(value).map(([name, field]) => [name, mapText(field, change)]))
    : value
}

const lowerHex = (value: unknown) =>
  mapText(value, (text) => text.replaceAll(/0x[0-9a-f]+/giu, (hex) => hex.toLowerCase()))
// A half of a surrogate pair has no UTF-8 form, so nobody could hash it.
const cleanText = (text: string) => text.replaceAll(/\p{Cs}/gu, "\u{fffd}").normalize("NFC")

const changeFields = (
  value: unknown,
  changes: Readonly<Record<string, (value: unknown) => unknown>>
): unknown =>
  Predicate.isObject(value)
    ? Object.fromEntries(
      Object.entries(value).map((
        [name, field]
      ) => [name, Object.hasOwn(changes, name) ? changes[name]?.(field) : field])
    )
    : value
const each = (change: (value: unknown) => unknown) => (value: unknown) =>
  Array.isArray(value) ? value.map(change) : value

/**
 * The manifest with its text and addresses as ERC-8257 wants them hashed: text in Unicode's NFC form, and lowercase hex in
 * the fields that hold hex.
 */
const normalize = (manifest: unknown): unknown =>
  changeFields(mapText(manifest, cleanText), {
    creatorAddress: lowerHex,
    pricing: each((price) => changeFields(price, { asset: lowerHex, recipient: lowerHex })),
    access: (access) =>
      changeFields(access, {
        requirements: each((requirement) => changeFields(requirement, { kind: lowerHex, data: lowerHex }))
      }),
    verifiability: (claims) =>
      changeFields(claims, {
        attestation: (attestation) => changeFields(attestation, { enclaveHash: lowerHex }),
        reproducibleBuild: (build) => changeFields(build, { buildHash: lowerHex })
      })
  })

// The scheme and host as `URL` writes them: lowercase, in ASCII, and without the port 443.
const normalizeUrl = (url: unknown): unknown =>
  Predicate.isString(url) && isEndpointUrl(url) ? url.replace(/^https:\/\/[^/?#]*/iu, new URL(url).origin) : url

/**
 * A manifest and the hash of it that the registry stores.
 *
 * @internal
 */
export interface Hashed {
  readonly manifest: Tools.Manifest
  readonly hash: Hash
}

const hashed = (manifest: unknown): Result.Result<Hashed, string> =>
  Result.mapBoth(decode(manifest), {
    onFailure: ({ message }) => message,
    onSuccess: () => ({
      manifest: manifest as Tools.Manifest,
      hash: keccak256(toBytes(canonicalJson(manifest)))
    })
  })

// `JSON.parse` takes what is nested deeper than the stack of the functions here.
const guarded = (read: () => Result.Result<Hashed, string>): Result.Result<Hashed, string> =>
  Result.flatMap(Result.try({ try: read, catch: () => "it is no JSON, or nested too deep" }), (result) => result)

/**
 * The complete manifest an app publishes, or what is wrong with it.
 *
 * @internal
 */
export const complete = (input: Tools.ManifestInput, creator: string): Result.Result<Hashed, string> =>
  guarded(() =>
    hashed(changeFields(
      // As its JSON is, so what is hashed here is what a server sends.
      normalize(JSON.parse(JSON.stringify({ ...input, type: manifestType, creatorAddress: creator }))),
      { endpoint: normalizeUrl, image: normalizeUrl, featuredImage: normalizeUrl }
    ))
  )

/**
 * The manifest a server sent, or why it does not count.
 *
 * @internal
 */
export const parse = (bytes: Uint8Array): Result.Result<Hashed, string> =>
  guarded(() => {
    // A decoder drops the mark, and its bytes would not have been hashed.
    if (bytes[0] === 0xef && bytes[1] === 0xbb && bytes[2] === 0xbf) {
      return Result.fail("it starts with a byte order mark")
    }

    const manifest: unknown = JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes))

    return canonicalJson(normalize(manifest)) === canonicalJson(manifest)
      ? hashed(manifest)
      : Result.fail("its text is not in NFC form, or it has uppercase hex")
  })

/**
 * The URL of a manifest as the registry stores it, or `undefined` when it cannot be the one of a tool at `endpoint`: it is on
 * the tool's own domain, at `/.well-known/ai-tool/<slug>.json`.
 *
 * @internal
 */
export const manifestUrl = (url: string, endpoint: string): string | undefined => {
  if (![url, endpoint].every((given) => isEndpointUrl(given) && asciiHost.test(given))) return undefined

  const { origin } = new URL(endpoint)
  const written = String(normalizeUrl(url))

  return written.startsWith(origin) && slugPath.test(written.slice(origin.length)) ? written : undefined
}
