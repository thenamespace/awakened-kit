/**
 * ERC-7930 interoperable addresses: a chain and an address on it, in one binary value. The same types as the Promise API,
 * and functions that return a `Result` instead of throwing.
 *
 * @stability unstable
 * @since 0.1.0
 */
import type * as Result from "effect/Result"
import type { Hex } from "viem"

import type * as InputError from "../InputError.ts"
import * as internal from "../internal/interopAddress/interopAddress.ts"
import type * as Root from "../InteropAddress.ts"

export type * from "../InteropAddress.ts"

/**
 * The ERC-7930 bytes of a chain and an address; see `InteropAddress.encode` in the Promise API, which throws.
 *
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const encode: (input: Root.Input) => Result.Result<Hex, InputError.InputError> = internal.encode

/**
 * The chain and address ERC-7930 bytes encode; see `InteropAddress.decode` in the Promise API, which throws.
 *
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const decode: (data: string) => Result.Result<Root.InteropAddress, InputError.InputError> = internal.decode
