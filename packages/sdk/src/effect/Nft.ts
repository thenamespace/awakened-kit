/**
 * Points at one NFT: its chain, its contract and its token ID. The same types as the Promise API, and functions that return
 * a `Result` instead of throwing.
 *
 * @stability stable
 * @since 0.1.0
 */
import type * as Result from "effect/Result"

import type * as InputError from "../InputError.ts"
import * as internal from "../internal/nft/nft.ts"
import type * as Root from "../Nft.ts"

export type * from "../Nft.ts"

/**
 * Checks the parts of an NFT reference; see `Nft.make` in the Promise API, which throws.
 *
 * @stability stable
 * @category constructors
 * @since 0.1.0
 */
export const make: (options: Root.make.Options) => Result.Result<Root.Nft, InputError.InputError> = internal.make

/**
 * Reads an NFT reference from text; see `Nft.parse` in the Promise API, which throws.
 *
 * @stability stable
 * @category decoding
 * @since 0.1.0
 */
export const parse: (input: unknown) => Result.Result<Root.Nft, InputError.InputError> = internal.parse
