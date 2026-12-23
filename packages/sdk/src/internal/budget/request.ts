import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Schema from "effect/Schema"
import { type Address, isAddress, maxUint256, numberToHex } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Budget from "../../Budget.ts"
import * as InputError from "../../InputError.ts"
import * as WalletError from "../../WalletError.ts"
import { stateOf } from "../awakened/awakened.ts"
import { addressOf, type WalletClient } from "../awakened/wallet.ts"
import { field, findCause, isNamed } from "../errors/foreign.ts"
import { type CallError, fromViem } from "../errors/fromViem.ts"
import { grantIn, permissionType } from "./grant.ts"

// A month is 30 days for a wallet too: every period has the same length.
const seconds = { hour: 3600, day: 86_400, week: 604_800, month: 2_592_000 }

const unknownMethod = [-32_601, -32_004, 4200]
const isUnknownMethod = (error: unknown): boolean =>
  findCause(error, (cause) => {
    const code = field(cause, "code", (u): u is number => typeof u === "number")

    return code !== undefined && unknownMethod.includes(code)
      || isNamed(cause, ["MethodNotFoundRpcError", "MethodNotSupportedRpcError", "UnsupportedProviderMethodError"])
  }) !== undefined

const Supported = Schema.Record(
  Schema.String,
  Schema.Struct({ chainIds: Schema.Array(Schema.String), ruleTypes: Schema.optional(Schema.Array(Schema.String)) })
)
const decodeSupported = Schema.decodeUnknownOption(Supported)

// viem does not know the methods of ERC-7715. Asking again would show the holder a second screen.
const ask = (wallet: WalletClient, method: string, params: ReadonlyArray<unknown>, context: AwakenedError.Context) =>
  Effect.tryPromise({
    try: (): Promise<unknown> => wallet.request({ method, params } as never, { retryCount: 0 }),
    catch: (cause) =>
      isUnknownMethod(cause)
        ? notSupported(context, { cause })
        : fromViem(cause, { ...context, functionName: method })
  })

const notSupported = (context: AwakenedError.Context, reason: { readonly cause?: unknown; readonly detail?: string }) =>
  new WalletError.WalletError({ reason: new WalletError.PermissionsNotSupported(reason), ...context })

const walletOf = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  context: AwakenedError.Context & { readonly chainId: number }
): Effect.fn.Return<WalletClient, CallError> {
  const wallet = yield* stateOf(awakened).walletOn(context.chainId)

  return wallet ?? (yield* new WalletError.WalletError({ reason: new WalletError.WalletNotConfigured({}), ...context }))
})

const supports = (wallet: WalletClient, context: AwakenedError.Context & { readonly chainId: number }) =>
  ask(wallet, "wallet_getSupportedExecutionPermissions", [], context).pipe(
    Effect.map((answer) => {
      const kind = Option.getOrUndefined(decodeSupported(answer))?.[permissionType]

      return kind !== undefined && kind.chainIds.some((chainId) => Number(chainId) === context.chainId)
        && kind.ruleTypes?.includes("expiry") === true
    }),
    Effect.catchReason("WalletError", "PermissionsNotSupported", () => Effect.succeed(false))
  )

/** @internal */
export const isSupported = Effect.fn("Budget.isSupported")(function*(
  awakened: Awakened.Awakened,
  { chainId = awakened.chain.id }: Budget.isSupported.Parameters
): Effect.fn.Return<boolean, Budget.isSupported.ErrorType> {
  const context = { operation: "Budget.isSupported", chainId }

  return yield* supports(yield* walletOf(awakened, context), context)
})

const requireOptions = Effect.fnUntraced(function*(
  { amount, expires, spender, token }: Budget.request.Parameters,
  context: AwakenedError.Context
) {
  const invalid = (argument: string, input: unknown, detail?: string) =>
    new InputError.InputError({ reason: new InputError.InvalidArgument({ argument, input, detail }), ...context })
  if (!isAddress(spender, { strict: false })) return yield* invalid("spender", spender)
  if (!isAddress(token, { strict: false })) return yield* invalid("token", token)
  if (amount <= BigInt(0)) return yield* invalid("amount", amount, "it is more than 0")
  if (amount > maxUint256) return yield* invalid("amount", amount, "a token cannot count that far")
  // An invalid date is no number, so it is not later either.
  if (!(expires.getTime() > (yield* Clock.currentTimeMillis))) {
    return yield* invalid("expires", expires, "a budget ends in the future")
  }
})

/** @internal */
export const request = Effect.fn("Budget.request")(function*(
  awakened: Awakened.Awakened,
  options: Budget.request.Parameters
): Effect.fn.Return<Budget.Grant, Budget.request.ErrorType> {
  const { amount, chainId = awakened.chain.id, every, expires, reason, spender, token } = options
  const operation = "Budget.request"
  yield* requireOptions(options, { operation, chainId })
  const wallet = yield* walletOf(awakened, { operation, chainId })
  const payer: Address | undefined = addressOf(stateOf(awakened).signer ?? wallet.account)
  const context = { operation, chainId, account: payer }
  if (payer === undefined) {
    return yield* new WalletError.WalletError({ reason: new WalletError.AccountNotFound({}), ...context })
  }
  if (!(yield* supports(wallet, context))) return yield* notSupported(context, {})

  const answer = yield* ask(wallet, "wallet_requestExecutionPermissions", [{
    chainId: numberToHex(chainId),
    from: payer,
    to: spender,
    permission: {
      type: permissionType,
      // The holder may lower or raise the amount in the wallet.
      isAdjustmentAllowed: true,
      data: {
        tokenAddress: token,
        periodAmount: numberToHex(amount),
        periodDuration: seconds[every],
        ...(reason === undefined ? {} : { justification: reason })
      }
    },
    rules: [{ type: "expiry", data: { timestamp: Math.floor(expires.getTime() / 1000) } }]
  }], context)
  const grant = yield* grantIn(answer, { chainId, payer, spender, token })

  return grant ?? (yield* notSupported(context, { detail: "it granted something else than what was asked" }))
})
