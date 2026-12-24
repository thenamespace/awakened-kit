import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import { type BaseError, concatHex, type Hex, keccak256, type LocalAccount } from "viem"
import { prepareTransactionRequest, sendRawTransaction } from "viem/actions"
import { getTransactionError } from "viem/utils"

import type * as Plan from "../../Plan.ts"
import type { WalletClient } from "../awakened/wallet.ts"
import { field, findCause, isNamed } from "../errors/foreign.ts"

// What nodes say when another of them has the transaction already, as behind viem's `fallback`.
const alreadyKnown = /already known|known transaction|already imported/iu

const saysKnown = (error: unknown): boolean =>
  findCause(error, (cause) => alreadyKnown.test(field(cause, "message", Predicate.isString) ?? "")) !== undefined

/**
 * Whether a node refused a transaction for certain, so that it can never land. A request without an answer says nothing: the
 * node may have the transaction. Neither does a nonce that is used, which this very transaction may have used.
 *
 * @internal
 */
export const isRefused = (error: unknown): boolean => {
  if (findCause(error, (cause) => isNamed(cause, ["NonceTooLowError"])) !== undefined) return false
  const status = field(findCause(error, (cause) => isNamed(cause, ["HttpRequestError"])), "status", Predicate.isNumber)
  if (status !== undefined) return status >= 400 && status < 500

  return findCause(error, (cause) => {
    const code = field(cause, "code", Predicate.isNumber)

    // The codes JSON-RPC has for errors. "Internal error" can come after the transaction went out.
    return code !== undefined && code <= -32000 && code !== -32603
  }) !== undefined
}

/**
 * Signs a call with a local account and sends it. `onSigned` gets the transaction's hash before the network does: when the
 * answer is lost, that hash is all there is to find the transaction with. It gets `undefined` when the node refused it.
 *
 * @internal
 */
export const broadcast = Effect.fnUntraced(function*<E>(
  { account, wallet }: { readonly account: LocalAccount; readonly wallet: WalletClient },
  { data, gas, to, value }: Plan.Call & { readonly gas: bigint | undefined },
  options: {
    readonly onSigned: (hash: Hex | undefined) => Effect.Effect<void>
    readonly onError: (cause: unknown) => E
  }
): Effect.fn.Return<Hex, E> {
  const { chain, dataSuffix } = wallet
  const suffix = Predicate.isObject(dataSuffix) ? dataSuffix.value : dataSuffix
  const input = suffix === undefined ? data : concatHex([data, suffix])
  // viem names what a node says, such as too little ETH.
  const named = (cause: unknown) =>
    // oxlint-disable-next-line typescript/no-unsafe-type-assertion -- it reads the fields every error has
    getTransactionError(cause as BaseError, { account, chain, to, data: input, value, docsPath: undefined })
  const attempt = <A>(f: () => Promise<A>) => Effect.tryPromise({ try: f, catch: named })

  return yield* Effect.gen(function*() {
    const request = yield* attempt(() =>
      prepareTransactionRequest(wallet, {
        account,
        chain: chain ?? null,
        to,
        data: input,
        value,
        nonceManager: account.nonceManager,
        ...(gas === undefined ? {} : { gas })
      })
    )
    const serialized = yield* attempt(() =>
      // `prepareTransactionRequest` filled in everything a signature needs, which its type does not say.
      account.signTransaction(request as never, { serializer: chain?.serializers?.transaction })
    )
    const hash = keccak256(serialized)
    yield* options.onSigned(hash)
    yield* attempt(() => sendRawTransaction(wallet, { serializedTransaction: serialized })).pipe(
      Effect.catchIf(saysKnown, () => Effect.void),
      Effect.tapError((error) => isRefused(error) ? options.onSigned(undefined) : Effect.void)
    )

    return hash
  }).pipe(
    // The next transaction asks the node for its nonce again.
    Effect.tapError(() =>
      Effect.sync(() => {
        if (chain !== undefined) account.nonceManager?.reset({ address: account.address, chainId: chain.id })
      })
    ),
    Effect.mapError(options.onError)
  )
})
