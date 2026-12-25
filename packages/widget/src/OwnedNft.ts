/**
 * An NFT somebody holds, with what a picker shows of it.
 *
 * **Details**
 *
 * - A source answers with these (see `NftSource`). Only the chain, the contract and the token ID are required.
 * - What is missing, blank or `null` reads as `null`, so there is one way to say that nothing is known.
 *
 * **Gotchas**
 *
 * Whoever made the NFT chose the texts and the pictures. Show them as text and as images, never as HTML.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import * as Transformation from "effect/SchemaTransformation"
import { type Address, getAddress, isAddress, maxUint256 } from "viem"

const Text = Schema.NullOr(Schema.String).pipe(
  Schema.decodeTo(
    Schema.NullOr(Schema.String),
    Transformation.transform({ decode: (text) => text?.trim() || null, encode: (text) => text })
  ),
  Schema.withDecodingDefault(Effect.succeed(null))
)

const pictureUrl = /^(https:\/\/|ipfs:\/\/|ar:\/\/|data:image\/)/iu

// A stranger wrote it, so a URL that nothing should load reads as no picture instead of failing the whole answer.
const PictureUrl = Schema.NullOr(Schema.String).pipe(
  Schema.decodeTo(
    Schema.NullOr(Schema.String),
    Transformation.transform({
      decode: (url) => url !== null && pictureUrl.test(url.trim()) ? url.trim() : null,
      encode: (url) => url
    })
  ),
  Schema.withDecodingDefault(Effect.succeed(null))
)

const ContractAddress = Schema.String.check(
  Schema.makeFilter((text) => isAddress(text, { strict: false }), { expected: "a contract address" })
).pipe(
  Schema.decodeTo(
    Schema.String.pipe(Schema.refine((text): text is Address => isAddress(text))),
    Transformation.transform({ decode: (text): string => getAddress(text), encode: (address) => address })
  )
)

// Decimal digits and safe integers too, so an API's JSON works as it is.
const Uint256 = Schema.Union([
  Schema.BigInt,
  Schema.String.check(Schema.isPattern(/^\d{1,78}$/u)).pipe(
    Schema.decodeTo(Schema.BigInt, Transformation.transform({ decode: BigInt, encode: String }))
  ),
  Schema.Int.pipe(Schema.decodeTo(Schema.BigInt, Transformation.transform({ decode: BigInt, encode: Number })))
]).check(Schema.isBetweenBigInt({ minimum: BigInt(0), maximum: maxUint256 }))

/**
 * The links to an NFT's picture.
 *
 * **Details**
 *
 * They are kept apart because servers differ in who may read them: a page can show any of them, and only some can be drawn on a
 * canvas.
 *
 * @stability unstable
 * @category schemas
 * @since 0.1.0
 */
export const Image = Schema.Struct({
  /** The full picture. */
  url: PictureUrl,
  /** A small copy, for a list. */
  thumbnailUrl: PictureUrl,
  /** The link the NFT itself names, such as `ipfs://…`. It belongs in an agent's file, because it outlives a provider's copy. */
  originalUrl: PictureUrl,
  /** The type of the NFT's own file, such as `image/png`. It can be a video. */
  contentType: Text
})

/**
 * One trait of an NFT, such as `Fur: Gold`.
 *
 * @stability unstable
 * @category schemas
 * @since 0.1.0
 */
export const Trait = Schema.Struct({
  name: Text,
  value: Schema.Union([Schema.String, Schema.Finite, Schema.Boolean])
})

/**
 * What the NFT's collection calls itself.
 *
 * @stability unstable
 * @category schemas
 * @since 0.1.0
 */
export const Collection = Schema.Struct({
  name: Text,
  symbol: Text,
  imageUrl: PictureUrl
})

/**
 * An NFT somebody holds. It is an `Nft` of the SDK too, so it goes into `Agent.get` and `Identity.register` as it is.
 *
 * **Example** (The least a source may answer)
 *
 * ```ts import.meta.vitest
 * import { OwnedNft } from "@awakened-fun/widget"
 * import { Schema } from "effect"
 *
 * const nft = Schema.decodeUnknownSync(OwnedNft.OwnedNft)({
 *   chainId: 1,
 *   address: "0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d",
 *   tokenId: "2222"
 * })
 *
 * nft.tokenId // => 2222n
 * nft.address // => "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D"
 * nft.name // => null
 * ```
 *
 * @stability unstable
 * @category schemas
 * @since 0.1.0
 */
export const OwnedNft = Schema.Struct({
  chainId: Schema.Int.check(Schema.isGreaterThan(0)),
  address: ContractAddress,
  /** As text it has to be decimal digits. A number has to be a safe integer. */
  tokenId: Uint256,
  /** The token standard, or `null` when the source does not say. */
  standard: Schema.NullOr(Schema.Literals(["erc721", "erc1155", "erc6909"])).pipe(
    Schema.withDecodingDefault(Effect.succeed(null))
  ),
  /** How many copies the account holds. More than one is possible outside ERC-721. */
  amount: Uint256.pipe(Schema.withDecodingDefault(Effect.succeed(1))),
  name: Text,
  description: Text,
  image: Image.pipe(Schema.withDecodingDefault(Effect.succeed({}))),
  traits: Schema.Array(Trait).pipe(Schema.withDecodingDefault(Effect.succeed([]))),
  collection: Collection.pipe(Schema.withDecodingDefault(Effect.succeed({}))),
  /** Where the NFT's metadata is. */
  tokenUri: Text,
  /** Whether the source takes it for spam, or `null` when it does not say. */
  isSpam: Schema.NullOr(Schema.Boolean).pipe(Schema.withDecodingDefault(Effect.succeed(null)))
})

/**
 * An NFT somebody holds, as the `OwnedNft` schema decodes it.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type OwnedNft = typeof OwnedNft["Type"]

/**
 * An NFT as a source may answer it, before it is checked.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Encoded = typeof OwnedNft["Encoded"]

// "Unrevealed agent", "Not revealed yet", "Pre-reveal". A description is left out: a revealed one often tells of the reveal too.
const unrevealedWords = /(?<![a-z])(?:un|pre[\s_-]?|not[\s_-](?:yet[\s_-])?)reveal(?:ed)?(?![a-z])/iu
// What the common templates call the file that every token shares until then.
const hiddenFile = /\/(?:hidden|unrevealed|pre[_-]?reveal)(?:\.[a-z]+)?(?:[?#]|$)/iu

/**
 * Whether an NFT looks like its collection has not revealed it yet: its name says so, or its links do, such as `…/hidden.json`.
 *
 * **When to use**
 *
 * Use as a `filter`, on a site where nobody should wake one. Without it the widget says what waking one means: the agent's file gets the
 * picture of that moment, and keeps it after the reveal until its holder changes it.
 *
 * **Gotchas**
 *
 * No standard says that an NFT is not revealed. One whose placeholder has a name of its own, such as "Mystery Box", is not recognized.
 *
 * **Example** (Leaving them out)
 *
 * ```ts import.meta.vitest
 * import { OwnedNft } from "@awakened-fun/widget"
 *
 * const filter = (nft: OwnedNft.OwnedNft) => !OwnedNft.isUnrevealed(nft)
 * const image = { url: null, originalUrl: null }
 *
 * OwnedNft.isUnrevealed({ name: "Agent #221", tokenUri: "ipfs://bafy/unrevealed.json", image }) // => true
 * OwnedNft.isUnrevealed({ name: "Agent #221", tokenUri: "ipfs://bafy/221.json", image }) // => false
 * ```
 *
 * @stability unstable
 * @category predicates
 * @since 0.1.0
 */
export const isUnrevealed = (
  { image, name, tokenUri }: Pick<OwnedNft, "name" | "tokenUri"> & {
    readonly image: Pick<OwnedNft["image"], "originalUrl" | "url">
  }
): boolean =>
  unrevealedWords.test(name ?? "")
  || [tokenUri, image.url, image.originalUrl].some((link) =>
    link !== null && !link.startsWith("data:") && hiddenFile.test(link)
  )
