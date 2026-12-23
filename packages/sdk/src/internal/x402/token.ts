import * as Effect from "effect/Effect"
import { type Address, domainSeparator, zeroAddress, zeroHash } from "viem"

import * as PaymentError from "../../PaymentError.ts"
import { authorizationAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { probeContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"

/**
 * What a token checks signatures under (EIP-712).
 *
 * @internal
 */
export interface TokenDomain {
  readonly name: string
  readonly version: string
  readonly chainId: number
  readonly verifyingContract: Address
}

const failWith = (reader: Reader, token: Address, reason: PaymentError.Reason) =>
  new PaymentError.PaymentError({ reason, ...reader.context, contract: token })

/**
 * The token's domain, when `name` and `version` are what the token itself uses.
 *
 * @internal
 */
export const requireDomain = Effect.fnUntraced(function*(
  reader: Reader,
  token: Address,
  { name, version }: { readonly name: string; readonly version: string }
): Effect.fn.Return<TokenDomain, PaymentError.PaymentError | ReadError> {
  const separator = yield* probeContract(reader, {
    address: token,
    abi: authorizationAbi,
    functionName: "DOMAIN_SEPARATOR"
  })
  if (separator === undefined) {
    return yield* failWith(reader, token, new PaymentError.TokenNotPayable({ token }))
  }

  const domain = { name, version, chainId: reader.chainId, verifyingContract: token }

  return separator === domainSeparator({ domain })
    ? domain
    : yield* failWith(reader, token, new PaymentError.TokenMismatch({ token }))
})

/**
 * The token's domain, from the token.
 *
 * @internal
 */
export const readDomain = Effect.fnUntraced(function*(
  reader: Reader,
  token: Address
): Effect.fn.Return<TokenDomain, PaymentError.PaymentError | ReadError> {
  const ask = { address: token, abi: authorizationAbi } as const
  const [name, version, state] = yield* Effect.all([
    probeContract(reader, { ...ask, functionName: "name" }),
    probeContract(reader, { ...ask, functionName: "version" }),
    probeContract(reader, { ...ask, functionName: "authorizationState", args: [zeroAddress, zeroHash] })
  ], { concurrency: "unbounded" })
  if (name === undefined || version === undefined || state === undefined) {
    return yield* failWith(reader, token, new PaymentError.TokenNotPayable({ token }))
  }

  return yield* requireDomain(reader, token, { name, version }).pipe(
    Effect.catchReason("PaymentError", "TokenMismatch", () =>
      Effect.fail(
        failWith(
          reader,
          token,
          new PaymentError.TokenNotPayable({ token, detail: "it signs under another name than `name` and `version`" })
        )
      ))
  )
})
