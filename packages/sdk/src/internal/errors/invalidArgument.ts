import * as Effect from "effect/Effect"
import { type Address, type Hex, isAddress, isHash, zeroHash } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as InputError from "../../InputError.ts"

/** @internal */
export const invalidArgument = (
  argument: string,
  input: unknown,
  detail: string,
  context: AwakenedError.Context
): InputError.InputError =>
  new InputError.InputError({ reason: new InputError.InvalidArgument({ argument, input, detail }), ...context })

/**
 * Checks an address that a function takes and may leave out. viem throws for one with a wrong checksum when it encodes a
 * call, so this refuses it too.
 *
 * @internal
 */
export const requireAddress = (
  argument: string,
  address: Address | undefined,
  context: AwakenedError.Context
): Effect.Effect<void, InputError.InputError> =>
  address === undefined || isAddress(address)
    ? Effect.void
    : Effect.fail(invalidArgument(argument, address, "it is no address, or its checksum is wrong", context))

/**
 * A hash that a function takes and may leave out, as contracts store it.
 *
 * @internal
 */
export const requireHash = (
  argument: string,
  hash: Hex | undefined,
  context: AwakenedError.Context
): Effect.Effect<Hex, InputError.InputError> =>
  hash === undefined || isHash(hash)
    ? Effect.succeed(hash ?? zeroHash)
    : Effect.fail(invalidArgument(argument, hash, "it is 32 bytes, such as a keccak256", context))
