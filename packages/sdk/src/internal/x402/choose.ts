import * as Result from "effect/Result"
import { type Address, isAddress, isAddressEqual, maxUint256 } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as PaymentError from "../../PaymentError.ts"
import type * as X402 from "../../X402.ts"
import { isRequirements } from "./message.ts"

/**
 * One way to pay that the SDK can take.
 *
 * @internal
 */
export interface Choice {
  /** As the server wrote it. */
  readonly requirements: X402.Requirements
  readonly token: Address
  readonly payTo: Address
  readonly amount: bigint
  readonly maxTimeoutSeconds: number
  /** The token's EIP-712 name and version, in the server's words. */
  readonly domain: { readonly name: string; readonly version: string }
}

const amountOf = (text: string): bigint | undefined => {
  const amount = /^\d{1,78}$/u.test(text) ? BigInt(text) : undefined

  return amount === undefined || amount > maxUint256 ? undefined : amount
}

/**
 * What a payment is chosen by.
 *
 * @internal
 */
export interface Terms {
  readonly limit: X402.Limit & { readonly chainId: number }
  /** The adapter of the limit's chain. It owns the agents of NFTs, and money it gets is lost. */
  readonly adapter: Address | undefined
}

const read = (requirements: unknown, { adapter, limit }: Terms): Choice | X402.SkipReason => {
  if (!isRequirements(requirements)) return "malformed"

  const { asset: token, extra = {}, maxTimeoutSeconds, payTo } = requirements
  if (requirements.scheme !== "exact") return "scheme"
  if (requirements.network !== `eip155:${limit.chainId}`) return "network"
  const amount = amountOf(requirements.amount)
  if (amount === undefined || !isAddress(token) || !isAddress(payTo) || !(maxTimeoutSeconds > 0)) return "malformed"
  if (!isAddressEqual(token, limit.token)) return "token"

  const { assetTransferMethod = "eip3009", name, paymentFlow = "authorization", version } = extra
  if (assetTransferMethod !== "eip3009" || paymentFlow !== "authorization") return "method"
  if (typeof name !== "string" || typeof version !== "string") return "malformed"

  if (adapter !== undefined && isAddressEqual(payTo, adapter)) return "payee"

  return amount > limit.amount
    ? "over-limit"
    : { requirements, token, payTo, amount, maxTimeoutSeconds, domain: { name, version } }
}

/**
 * The first way to pay the server names that the SDK can take within the limit.
 *
 * @internal
 */
export const choose = (
  accepts: ReadonlyArray<unknown>,
  terms: Terms,
  context: AwakenedError.Context
): Result.Result<Choice, PaymentError.PaymentError> => {
  const fail = (reason: PaymentError.Reason) => Result.fail(new PaymentError.PaymentError({ reason, ...context }))
  const options: Array<X402.SkippedOption> = []
  for (const requirements of accepts) {
    const choice = read(requirements, terms)
    if (typeof choice !== "string") return Result.succeed(choice)
    options.push({ requirements, reason: choice })
  }

  const tooMuch = options.find(({ reason }) => reason === "over-limit")
  if (tooMuch === undefined) return fail(new PaymentError.NoPaymentOption({ options }))

  const { limit } = terms
  const { amount } = tooMuch.requirements as X402.Requirements

  return fail(new PaymentError.OverLimit({ token: limit.token, amount: BigInt(amount), limit: limit.amount }))
}
