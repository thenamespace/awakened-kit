/**
 * Points at one NFT: its chain, its contract and its token ID.
 *
 * An `Nft` is a plain object, so an app can write one by hand. Use `parse` when the values come from outside, such as a URL
 * or a form.
 *
 * @stability stable
 * @since 0.1.0
 */
import * as Result from "effect/Result"
import type { Address } from "viem"

import type * as InputError from "./InputError.ts"
import * as internal from "./internal/nft/nft.ts"

/**
 * One NFT on one chain.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export interface Nft {
  readonly chainId: number
  readonly address: Address
  readonly tokenId: bigint
}

/**
 * The token standard of an NFT's contract. An ERC-721 token has one holder; the others can have many.
 *
 * @stability stable
 * @category models
 * @since 0.1.0
 */
export type Standard = "erc721" | "erc1155" | "erc6909"

/**
 * Types of `Nft.make`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace make {
  /**
   * The parts of an NFT reference.
   *
   * @stability stable
   * @category models
   * @since 0.1.0
   */
  export interface Options {
    readonly chainId: number
    readonly address: string
    readonly tokenId: bigint
  }

  /**
   * What `Nft.make` throws.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = InputError.InputError
}

/**
 * Checks the parts of an NFT reference and returns it with a checksummed address. It throws `InputError` (`InvalidNft`),
 * which names the part that is wrong.
 *
 * **When to use**
 *
 * Use when you have the parts with their types. `Nft.parse` takes the strings of a URL or a form.
 *
 * **Gotchas**
 *
 * It does not read the chain, so the contract or the token may not exist. A mixed-case address with a wrong checksum is
 * refused, because it is usually a typing mistake.
 *
 * **Example** (Pointing at an NFT)
 *
 * ```ts import.meta.vitest
 * import { Nft } from "@awakened-fun/sdk"
 *
 * const nft = Nft.make({ chainId: 1, address: "0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d", tokenId: 2222n })
 *
 * nft.address // => "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D"
 * ```
 *
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export const make = (options: make.Options): Nft => Result.getOrThrow(internal.make(options))

/**
 * Types of `Nft.parse`.
 *
 * @stability stable
 * @since 0.1.0
 */
export declare namespace parse {
  /**
   * What `Nft.parse` throws.
   *
   * @stability stable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = InputError.InputError
}

/**
 * Reads an NFT reference from text, such as the parameters of a route, a form or JSON. It throws `InputError`
 * (`InvalidNft`), which names the part that is wrong.
 *
 * **Details**
 *
 * - It takes an object with `chainId`, `address` and `tokenId`. Others are ignored.
 * - The numbers are decimal digits, or already numbers. A `tokenId` above `Number.MAX_SAFE_INTEGER` has to be a string or a
 *   bigint, because a number has lost digits by then.
 * - It checks what `Nft.make` checks.
 *
 * **Example** (Reading the NFT of a page's URL)
 *
 * ```ts import.meta.vitest
 * import { Nft } from "@awakened-fun/sdk"
 *
 * const url = new URL("https://example.com/?chainId=1&address=0xbc4ca0eda7647a8ab7c2061c2e118a18a936f13d&tokenId=2222")
 *
 * Nft.parse(Object.fromEntries(url.searchParams)).tokenId // => 2222n
 * ```
 *
 * @stability stable
 * @category decoding
 * @since 0.1.0
 */
export const parse = (input: unknown): Nft => Result.getOrThrow(internal.parse(input))
