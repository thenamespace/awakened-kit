import * as Base64 from "effect/encoding/Base64"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import * as Schema from "effect/Schema"

import type * as X402 from "../../X402.ts"

// The objects of x402 version 2. A guard, not a decoder: the server compares what comes back with what it sent, so no field
// may get lost.

const Extra = Schema.Record(Schema.String, Schema.Unknown)

const isPaymentRequired = Schema.is(Schema.Struct({
  x402Version: Schema.Literal(2),
  resource: Schema.optional(Schema.Struct({ url: Schema.String })),
  // One entry the SDK cannot read does not hide the others.
  accepts: Schema.Array(Schema.Unknown),
  extensions: Schema.optional(Extra)
}))

/** @internal */
export const isRequirements: (u: unknown) => u is X402.Requirements = Schema.is(Schema.Struct({
  scheme: Schema.String,
  network: Schema.String,
  amount: Schema.String,
  asset: Schema.String,
  payTo: Schema.String,
  maxTimeoutSeconds: Schema.Number,
  extra: Schema.optional(Extra)
}))

const decodeSettlement = Schema.decodeUnknownOption(Schema.Struct({
  success: Schema.Boolean,
  errorReason: Schema.optional(Schema.String),
  transaction: Schema.optional(Schema.String)
}))

const parseJson = Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))

const fromHeader = (header: string): Option.Option<unknown> =>
  Option.flatMap(Result.getSuccess(Base64.decodeString(header)), parseJson)

/** @internal */
export const toHeader = (message: X402.PaymentRequired | X402.PaymentPayload): string =>
  Base64.encode(JSON.stringify(message))

/**
 * What a server asks for, from its `PAYMENT-REQUIRED` header or as the object itself, or `undefined` when it is not of
 * x402 version 2.
 *
 * @internal
 */
export const readPaymentRequired = (required: unknown): X402.PaymentRequired | undefined => {
  const message = typeof required === "string" ? Option.getOrUndefined(fromHeader(required)) : required

  // The entries stay unread until one is chosen.
  return isPaymentRequired(message) ? message as X402.PaymentRequired : undefined
}

/**
 * What a server says about the payment it took, from its `PAYMENT-RESPONSE` header.
 *
 * @internal
 */
export const readSettlement = (header: string | null) =>
  header === null ? undefined : Option.getOrUndefined(Option.flatMap(fromHeader(header), decodeSettlement))
