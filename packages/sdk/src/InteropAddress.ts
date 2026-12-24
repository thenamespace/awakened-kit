/**
 * ERC-7930 interoperable addresses: a chain and an address on it, in one binary value. ENSIP-25 names agent
 * registries with them.
 *
 * **Details**
 *
 * - EVM chains (CAIP-350 chain type `0`, `eip155`) decode to a chain id and a checksummed address. Every other chain
 *   type decodes to its raw chain reference and address bytes.
 *
 * @stability unstable
 * @since 0.1.0
 */
import * as Result from "effect/Result"
import type { Address, Hex } from "viem"

import type * as InputError from "./InputError.ts"
import * as internal from "./internal/interopAddress/interopAddress.ts"

/**
 * An interoperable address on an EVM chain. Either field may be absent, but not both: an address without a chain
 * means the same address on any EVM chain, and a chain without an address names the chain.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Evm {
  readonly _tag: "Evm"
  /** The EIP-155 chain id. */
  readonly chainId: number | null
  readonly address: Address | null
}

/**
 * An interoperable address on a chain that is not EVM, such as Solana (chain type `2`), as its raw bytes.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export interface Other {
  readonly _tag: "Other"
  /** The CAIP-350 chain type: 2 bytes as a number. */
  readonly chainType: number
  /** The chain reference, serialized as the chain type's CAIP-350 profile says. */
  readonly chainReference: Hex | null
  /** The address, serialized as the chain type's CAIP-350 profile says. */
  readonly address: Hex | null
}

/**
 * A decoded ERC-7930 interoperable address.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type InteropAddress = Evm | Other

/**
 * What `InteropAddress.encode` takes: a chain id and an address for an EVM chain, or the raw bytes of another chain
 * type. A decoded `InteropAddress` is one.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Input = Input.Evm | Input.Other

/**
 * Types of `InteropAddress.Input`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace Input {
  /**
   * An EVM chain id, an address, or both.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Evm {
    readonly chainId?: number | null | undefined
    readonly address?: string | null | undefined
  }

  /**
   * A chain type other than EVM, with its chain reference, its address, or both, as bytes.
   *
   * @stability unstable
   * @category models
   * @since 0.1.0
   */
  export interface Other {
    readonly chainType: number
    readonly chainReference?: Hex | null | undefined
    readonly address?: Hex | null | undefined
  }
}

/**
 * Types of `InteropAddress.encode`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace encode {
  /**
   * What `InteropAddress.encode` throws.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = InputError.InputError
}

/**
 * The ERC-7930 bytes of a chain and an address, as lowercase hex.
 *
 * **Details**
 *
 * - An EVM chain id is written big-endian in the fewest bytes, as CAIP-350 says.
 * - It throws `InputError` (`InvalidInteropAddress`) for neither a chain nor an address, a chain id that is not a
 *   positive safe integer, an address that is not 20 bytes (or fails its checksum), or raw fields longer than 255
 *   bytes. Chain type `0` takes `chainId` and `address`, not raw bytes.
 *
 * **Example** (The ERC-8004 registry on Ethereum)
 *
 * ```ts import.meta.vitest
 * import { InteropAddress } from "@awakened-fun/sdk"
 *
 * const registry = { chainId: 1, address: "0x8004A169FB4a3325136EB29fA0ceB6D2e539a432" }
 *
 * InteropAddress.encode(registry) // => "0x000100000101148004a169fb4a3325136eb29fa0ceb6d2e539a432"
 * ```
 *
 * @stability unstable
 * @category encoding
 * @since 0.1.0
 */
export const encode = (input: Input): Hex => Result.getOrThrow(internal.encode(input))

/**
 * Types of `InteropAddress.decode`.
 *
 * @stability unstable
 * @since 0.1.0
 */
export declare namespace decode {
  /**
   * What `InteropAddress.decode` throws.
   *
   * @stability unstable
   * @category errors
   * @since 0.1.0
   */
  export type ErrorType = InputError.InputError
}

/**
 * The chain and address ERC-7930 bytes encode.
 *
 * **Details**
 *
 * - Upper- and lowercase hex both decode. EVM addresses come back checksummed.
 * - It throws `InputError` (`InvalidInteropAddress`) for a version other than 1, lengths that do not match the
 *   bytes, neither a chain reference nor an address, and for EVM: a chain reference with leading zero bytes, an
 *   address that is not 20 bytes, or a chain id above `Number.MAX_SAFE_INTEGER`.
 *
 * **Example** (An EVM address)
 *
 * ```ts import.meta.vitest
 * import { InteropAddress } from "@awakened-fun/sdk"
 *
 * const decoded = InteropAddress.decode("0x00010000010114d8da6bf26964af9d7eed9e03e53415d37aa96045")
 *
 * decoded._tag // => "Evm"
 * decoded._tag === "Evm" && decoded.chainId // => 1
 * decoded.address // => "0xd8dA6BF26964aF9D7eEd9e03E53415D37aA96045"
 * ```
 *
 * @stability unstable
 * @category decoding
 * @since 0.1.0
 */
export const decode = (data: string): InteropAddress => Result.getOrThrow(internal.decode(data))
