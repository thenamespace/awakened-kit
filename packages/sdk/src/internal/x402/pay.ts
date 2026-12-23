import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import { type Address, bytesToHex, erc20Abi, isHash, maxUint256 } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as ConfigError from "../../ConfigError.ts"
import type * as InputError from "../../InputError.ts"
import * as PaymentError from "../../PaymentError.ts"
import * as WalletError from "../../WalletError.ts"
import type * as X402 from "../../X402.ts"
import { authorizationAbi } from "../abis.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { nftContext } from "../nft/reader.ts"
import { readContract } from "../rpc/readContract.ts"
import { make, on, type Reader } from "../rpc/reader.ts"
import { type Choice, choose } from "./choose.ts"
import { readPaymentRequired, toHeader } from "./message.ts"
import { accountPayer, nftWalletPayer, type Payer } from "./payer.ts"
import { requireDomain } from "./token.ts"

// A signed payment can be taken until it expires, whatever happened to the request. A server that asks for a day gets this.
const maxSeconds = 600

const authorizationTypes = {
  TransferWithAuthorization: [
    { name: "from", type: "address" },
    { name: "to", type: "address" },
    { name: "value", type: "uint256" },
    { name: "validAfter", type: "uint256" },
    { name: "validBefore", type: "uint256" },
    { name: "nonce", type: "bytes32" }
  ]
} as const

/**
 * Reads on a chain that may have none of the agent contracts.
 *
 * @internal
 */
export const readerOn = (awakened: Awakened.Awakened, chainId: number, context: AwakenedError.Context) =>
  Effect.fromResult(make(awakened, {}, context)).pipe(
    Effect.flatMap((main): Effect.Effect<Reader, ConfigError.ConfigError> =>
      chainId === main.chainId ? Effect.succeed(main) : Effect.fromResult(on(main, chainId))
    )
  )

/**
 * Checks an amount of a token that the option `argument` has.
 *
 * @internal
 */
export const requireAmount = Effect.fnUntraced(function*(
  argument: "limit" | "price",
  { amount, token }: X402.Limit,
  context: AwakenedError.Context
): Effect.fn.Return<void, InputError.InputError> {
  yield* requireAddress(`${argument}.token`, token, context)
  if (amount < BigInt(0) || amount > maxUint256) {
    return yield* invalidArgument(`${argument}.amount`, amount, "no token has that amount", context)
  }
})

const requireBalance = Effect.fnUntraced(function*(reader: Reader, payer: Address, { amount, token }: Choice) {
  const available = yield* readContract(reader, {
    address: token,
    abi: erc20Abi,
    functionName: "balanceOf",
    args: [payer]
  })
  if (available >= amount) return

  return yield* new WalletError.WalletError({
    reason: new WalletError.InsufficientTokenBalance({ token, required: amount, available }),
    ...reader.context,
    account: payer
  })
})

/**
 * A payment that is decided and not signed.
 *
 * @internal
 */
export interface Prepared {
  readonly reader: Reader
  readonly required: X402.PaymentRequired
  readonly choice: Choice
}

/**
 * Reads what a server asks for and chooses how to pay it, for the public function `operation`.
 *
 * @internal
 */
export const prepare = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: X402.pay.Parameters,
  operation: string
): Effect.fn.Return<Prepared, ConfigError.ConfigError | InputError.InputError | PaymentError.PaymentError> {
  const { limit } = options
  const chainId = limit.chainId ?? awakened.chain.id
  const reader = yield* readerOn(awakened, chainId, { operation })
  const { context } = reader
  yield* requireAmount("limit", limit, context)

  const required = readPaymentRequired(options.required)
  if (required === undefined) {
    return yield* new PaymentError.PaymentError({
      reason: new PaymentError.NoPaymentOption({
        options: [],
        detail: "it does not ask in the words of x402 version 2"
      }),
      ...context
    })
  }
  const adapter = awakened.deployments[chainId]?.contracts.adapter
  const choice = yield* Effect.fromResult(
    choose(required.accepts, { limit: { ...limit, chainId }, adapter }, context)
  )

  return { reader, required, choice }
})

const payerOf = Effect.fnUntraced(function*(
  reader: Reader,
  { account, payer }: Pick<X402.pay.Parameters, "account" | "payer">
): Effect.fn.Return<Payer, X402.pay.ErrorType> {
  if (payer === undefined) return yield* accountPayer(reader, account)

  const { awakened, chainId, context } = reader
  const nftReads = yield* nftContext(awakened, payer, context)
  if (nftReads.nft.chainId === chainId) return yield* nftWalletPayer(awakened, nftReads, account)

  return yield* invalidArgument("payer", payer, `its wallet is not on chain ${chainId}, where the token is`, context)
})

/**
 * Signs a payment as the wallet of `payer`, as `account`, or as the client's account.
 *
 * @internal
 */
export const sign = Effect.fnUntraced(function*(
  { choice, reader, required }: Prepared,
  from: Pick<X402.pay.Parameters, "account" | "payer">
): Effect.fn.Return<X402.SignedPayment, X402.pay.ErrorType> {
  const { chainId } = reader
  const { amount, maxTimeoutSeconds, payTo, requirements, token } = choice
  const domain = yield* requireDomain(reader, token, choice.domain)
  const { address: payer, sign: signAs } = yield* payerOf(reader, from)
  yield* requireBalance(reader, payer, choice)

  const now = Math.floor((yield* Clock.currentTimeMillis) / 1000)
  const validBefore = now + Math.ceil(Math.min(maxTimeoutSeconds, maxSeconds))
  const nonce = bytesToHex(crypto.getRandomValues(new Uint8Array(32)))
  const signature = yield* signAs({
    domain,
    types: authorizationTypes,
    primaryType: "TransferWithAuthorization",
    message: { from: payer, to: payTo, value: amount, validAfter: BigInt(0), validBefore: BigInt(validBefore), nonce }
  })

  const payload: X402.PaymentPayload = {
    x402Version: 2,
    ...(required.resource === undefined ? {} : { resource: required.resource }),
    accepted: requirements,
    payload: {
      signature,
      authorization: {
        from: payer,
        to: payTo,
        value: `${amount}`,
        validAfter: "0",
        validBefore: `${validBefore}`,
        nonce
      }
    },
    ...(required.extensions === undefined ? {} : { extensions: required.extensions })
  }

  return {
    header: toHeader(payload),
    payload,
    payment: { chainId, token, payer, payTo, amount, nonce, expires: new Date(validBefore * 1000) }
  }
})

/** @internal */
export const pay = Effect.fn("X402.pay")(function*(
  awakened: Awakened.Awakened,
  options: X402.pay.Parameters
): Effect.fn.Return<X402.SignedPayment, X402.pay.ErrorType> {
  return yield* sign(yield* prepare(awakened, options, "X402.pay"), options)
})

/** @internal */
export const wasUsed = Effect.fn("X402.wasUsed")(function*(
  awakened: Awakened.Awakened,
  { chainId = awakened.chain.id, nonce, payer, token }: X402.wasUsed.Parameters
): Effect.fn.Return<boolean, X402.wasUsed.ErrorType> {
  const reader = yield* readerOn(awakened, chainId, { operation: "X402.wasUsed" })
  yield* requireAddress("token", token, reader.context)
  yield* requireAddress("payer", payer, reader.context)
  if (!isHash(nonce)) return yield* invalidArgument("nonce", nonce, "it is not 32 bytes", reader.context)

  return yield* readContract(reader, {
    address: token,
    abi: authorizationAbi,
    functionName: "authorizationState",
    args: [payer, nonce]
  })
})
