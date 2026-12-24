import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import { getAddress, isAddress, maxUint256 } from "viem"

import * as InputError from "../../InputError.ts"
import type * as Nft from "../../Nft.ts"

const invalid = (field: keyof Nft.Nft, input: unknown, operation: string) =>
  Result.fail(new InputError.InputError({ reason: new InputError.InvalidNft({ field, input }), operation }))

const check = (
  { address, chainId, tokenId }: Nft.make.Options,
  operation: string
): Result.Result<Nft.Nft, InputError.InputError> => {
  if (!Number.isSafeInteger(chainId) || chainId <= 0) return invalid("chainId", chainId, operation)
  if (!isAddress(address)) return invalid("address", address, operation)
  if (tokenId < BigInt(0) || tokenId > maxUint256) return invalid("tokenId", tokenId, operation)

  return Result.succeed({ chainId, address: getAddress(address), tokenId })
}

/** @internal */
export const make = (options: Nft.make.Options): Result.Result<Nft.Nft, InputError.InputError> =>
  check(options, "Nft.make")

const digits = /^\d+$/u

/** @internal */
export const parse = (input: unknown): Result.Result<Nft.Nft, InputError.InputError> => {
  const operation = "Nft.parse"
  const { address, chainId, tokenId } = (Predicate.isObject(input) ? input : {}) as Partial<
    Record<keyof Nft.Nft, unknown>
  >
  // `BigInt("")` is 0, which is a token people have.
  const chain = Predicate.isString(chainId) && digits.test(chainId) ? Number(chainId) : chainId
  if (!Predicate.isNumber(chain)) return invalid("chainId", chainId, operation)
  if (!Predicate.isString(address)) return invalid("address", address, operation)
  // A number past the safe integers has lost digits before it got here.
  const token = Predicate.isString(tokenId) && digits.test(tokenId) || Number.isSafeInteger(tokenId)
    ? BigInt(tokenId as string | number)
    : tokenId
  if (!Predicate.isBigInt(token)) return invalid("tokenId", tokenId, operation)

  return check({ chainId: chain, address, tokenId: token }, operation)
}
