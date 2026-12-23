import * as Effect from "effect/Effect"
import * as Schema from "effect/Schema"
import { type Address, type Hex, isAddress, isAddressEqual, isHex, maxUint256 } from "viem"

import type { Grant } from "../../Budget.ts"

const AddressText = Schema.String.pipe(Schema.refine((text): text is Address => isAddress(text, { strict: false })))
const HexText = Schema.String.pipe(Schema.refine((text): text is Hex => isHex(text)))
const Quantity = Schema.String.pipe(Schema.refine((text): text is Hex => /^0x[\da-f]{1,64}$/iu.test(text)))
const Digits = Schema.String.pipe(
  Schema.refine((text): text is string => /^\d{1,78}$/u.test(text) && BigInt(text) <= maxUint256)
)
const Seconds = Schema.Number.pipe(Schema.refine((value): value is number => Number.isInteger(value) && value > 0))
// The last second a `Date` can hold.
const lastDate = 8_640_000_000_000
const Timestamp = Seconds.pipe(Schema.refine((value): value is number => value <= lastDate))

/**
 * A grant an app kept: it is JSON, so what comes back can be anything.
 *
 * @internal
 */
export const decodeGrant = Schema.decodeUnknownEffect(Schema.Struct({
  chainId: Schema.Number,
  payer: AddressText,
  spender: AddressText,
  token: AddressText,
  amount: Digits,
  period: Seconds,
  expires: Schema.NullOr(Schema.String),
  delegationManager: AddressText,
  context: HexText
}))

/**
 * The ERC-7715 permission a budget is: so many tokens each period.
 *
 * @internal
 */
export const permissionType = "erc20-token-periodic"

const ExpiryRule = Schema.Struct({ type: Schema.Literal("expiry"), data: Schema.Struct({ timestamp: Timestamp }) })

// The part of the wallet's answer that a budget is about. Other rules can only make it smaller.
const decodeAnswer = Schema.decodeUnknownEffect(Schema.Struct({
  chainId: Quantity,
  from: Schema.optional(AddressText),
  to: AddressText,
  permission: Schema.Struct({
    type: Schema.Literal(permissionType),
    data: Schema.Struct({ tokenAddress: AddressText, periodAmount: Quantity, periodDuration: Seconds })
  }),
  rules: Schema.optional(Schema.NullOr(Schema.Array(Schema.Struct({ type: Schema.String, data: Schema.Unknown })))),
  context: HexText,
  delegationManager: AddressText,
  dependencies: Schema.optional(Schema.Array(Schema.Unknown))
}))
const isExpiryRule = Schema.is(ExpiryRule)

/**
 * The grant in a wallet's answer to `asked`, or `undefined` when the answer is something else: another spender, token or
 * chain, or not what ERC-7715 says. The amount, the period and the end are the holder's to change.
 *
 * @internal
 */
export const grantIn = (
  answer: unknown,
  asked: Pick<Grant, "chainId" | "payer" | "spender" | "token">
): Effect.Effect<Grant | undefined> =>
  decodeAnswer(Array.isArray(answer) ? answer[0] : undefined).pipe(
    Effect.map((given): Grant | undefined => {
      const { chainId, context, delegationManager, dependencies = [], from = asked.payer, permission, rules, to } =
        given
      const { periodAmount, periodDuration, tokenAddress } = permission.data
      const isAsked = Number(chainId) === asked.chainId && isAddressEqual(to, asked.spender)
        && isAddressEqual(tokenAddress, asked.token)
      // Accounts that do not exist yet. The holder's exists: a wallet makes it when it grants something.
      if (!isAsked || dependencies.length > 0) return undefined
      const expiry = rules?.find((rule) => rule.type === "expiry")
      // An end that cannot be read is not the same as no end.
      if (expiry !== undefined && !isExpiryRule(expiry)) return undefined

      return {
        chainId: asked.chainId,
        payer: from,
        spender: to,
        token: tokenAddress,
        amount: BigInt(periodAmount).toString(),
        period: periodDuration,
        expires: expiry === undefined ? null : new Date(expiry.data.timestamp * 1000).toISOString(),
        delegationManager,
        context
      }
    }),
    Effect.orElseSucceed(() => undefined)
  )
