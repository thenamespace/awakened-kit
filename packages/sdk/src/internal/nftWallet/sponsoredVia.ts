import * as Effect from "effect/Effect"
import { type Address, type Hex, isAddressEqual, isHash, parseEventLogs } from "viem"
import { type BundlerClient, getUserOperationReceipt, sendUserOperation } from "viem/account-abstraction"
import { getTransactionReceipt } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as ChainError from "../../ChainError.ts"
import * as ConfigError from "../../ConfigError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import * as NftWalletError from "../../NftWalletError.ts"
import type * as Plan from "../../Plan.ts"
import * as PlanError from "../../PlanError.ts"
import type * as Write from "../../Write.ts"
import { entryPointAbi } from "../abis.ts"
import { findCause, isNamed } from "../errors/foreign.ts"
import { fromRead, type ReadError } from "../errors/fromViem.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { make as makeRoute } from "../write/route.ts"
import { walletAddress } from "./address.ts"
import { draftOf, forBundler, forRelay, signed } from "./userOperation.ts"
import { throughWallet } from "./via.ts"

const id = "NftWallet.sponsoredVia"

const requireEntryPoint = ({ contracts: { entryPoint }, reader }: NftContext) =>
  entryPoint === undefined
    ? Effect.fail(
      new ConfigError.ConfigError({
        reason: new ConfigError.UnsupportedOnDeployment({ feature: "Sponsoring the gas of an NFT's wallet" }),
        ...reader.context
      })
    )
    : Effect.succeed(entryPoint)

// The one execution `prepare` made of the step. The call before it creates the wallet, which the operation does by itself.
const executionIn = (
  step: Plan.Step,
  wallet: Address,
  context: AwakenedError.Context
): Effect.Effect<Plan.Call, PlanError.PlanError> => {
  const call = step.calls.at(-1)

  return call !== undefined && isAddressEqual(call.to, wallet) ? Effect.succeed(call) : Effect.fail(
    new PlanError.PlanError({
      reason: new PlanError.PlanInvalid({
        detail: `the step "${step.id}" is not from the NFT's wallet: prepare the write with the same \`via\``
      }),
      ...context,
      step: step.id
    })
  )
}

// A bundler that does not answer can be asked again. One that answers with an error has refused.
const fromBundler = (
  cause: unknown,
  context: AwakenedError.Context
): ChainError.ChainError | ConfigError.ConfigError | NftWalletError.NftWalletError =>
  findCause(
      cause,
      (error) => isNamed(error, ["HttpRequestError", "TimeoutError", "WebSocketRequestError", "SocketClosedError"])
    ) === undefined
    ? new NftWalletError.NftWalletError({ reason: new NftWalletError.BundlerRefused({ cause }), ...context })
    : fromRead(cause, context)

// The chain's client estimates the fees unless the bundler's own does. An account the bundler has is not the NFT's wallet.
const bundlerFor = (bundler: BundlerClient, publicClient: Awakened.ViemClient): BundlerClient => ({
  ...bundler,
  account: undefined,
  client: bundler.client ?? publicClient
})

const relayed = (
  relay: NonNullable<NftWallet.sponsoredVia.Options["relay"]>,
  operation: NftWallet.sponsoredVia.Operation,
  context: AwakenedError.Context
): Effect.Effect<Hex, PlanError.PlanError> => {
  const failed = (reason: { readonly cause?: unknown; readonly detail?: string }) =>
    new PlanError.PlanError({ reason: new PlanError.RouteFailed({ via: id, ...reason }), ...context })

  return Effect.tryPromise({ try: () => relay(operation), catch: (cause) => failed({ cause }) }).pipe(
    Effect.filterOrFail(
      isHash,
      (answer) => failed({ detail: `\`relay\` returned ${JSON.stringify(answer)}, not the hash of a transaction` })
    )
  )
}

// A receipt, or `undefined` while there is none: viem has an error, `notFound`, for that.
const receiptOf = <A>(
  read: () => Promise<A>,
  notFound: string,
  context: AwakenedError.Context
): Effect.Effect<A | undefined, ReadError> =>
  Effect.tryPromise({
    try: () => read().catch((cause: unknown) => isNamed(cause, [notFound]) ? undefined : Promise.reject(cause)),
    catch: (cause) => fromRead(cause, context)
  })

const bundledStatus = Effect.fnUntraced(function*(
  bundler: BundlerClient,
  hash: Hex,
  context: AwakenedError.Context
): Effect.fn.Return<Write.Write.Via.Status, ReadError> {
  const found = yield* receiptOf(
    () => getUserOperationReceipt(bundler, { hash }),
    "UserOperationReceiptNotFoundError",
    context
  )
  if (found === undefined) return { status: "pending" }
  const hashes = [found.receipt.transactionHash]

  return found.success
    ? { status: "success", hashes }
    : { status: "failed", reason: found.reason ?? "the operation reverted", hashes }
})

// The transaction succeeds even when the operation in it reverted: only the EntryPoint's event says so.
const relayedStatus = Effect.fnUntraced(function*(
  client: Awakened.ViemClient,
  hash: Hex,
  wallet: Address,
  context: AwakenedError.Context
): Effect.fn.Return<Write.Write.Via.Status, ReadError> {
  const receipt = yield* receiptOf(
    () => getTransactionReceipt(client, { hash }),
    "TransactionReceiptNotFoundError",
    context
  )
  if (receipt === undefined) return { status: "pending" }
  if (receipt.status === "reverted") {
    return { status: "failed", reason: "the relayed transaction reverted", hashes: [hash] }
  }
  const [event] = parseEventLogs({
    abi: entryPointAbi,
    eventName: "UserOperationEvent",
    args: { sender: wallet },
    logs: receipt.logs
  })
  if (event === undefined) return { status: "failed", reason: "the relayed transaction does not have the operation" }

  return event.args.success
    ? { status: "success", hashes: [hash] }
    : { status: "failed", reason: "the operation reverted", hashes: [hash] }
})

/** @internal */
export const sponsoredVia = (
  options: NftWallet.sponsoredVia.Options
): Write.Write.Via<NftWallet.sponsoredVia.ErrorType> => {
  const { bundler, relay } = options

  return makeRoute<NftWallet.sponsoredVia.ErrorType>({
    ...throughWallet(id, options),
    // A bundler can drop an operation without a word.
    timeout: 120_000,
    send: Effect.fnUntraced(function*(step, { chainId, publicClient }, awakened: Awakened.Awakened, signer) {
      const context = yield* nftContext(awakened, options.nft, { operation: id, account: signer.address })
      const entryPoint = yield* requireEntryPoint(context)
      const sender = yield* walletAddress(context, options)
      const where = { ...context.reader.context, chainId, step: step.id }
      const { data } = yield* executionIn(step, sender, where)
      const draft = yield* draftOf(context, options, { callData: data, entryPoint, sender })
      if (relay !== undefined) {
        const operation = yield* forRelay(context, signer.address, step.calls, draft)

        return yield* relayed(relay, yield* signed(context, signer, entryPoint, operation), where)
      }

      const client = bundlerFor(bundler, publicClient)
      const catchRefusal = (cause: unknown) => fromBundler(cause, where)
      const operation = yield* Effect.tryPromise({
        try: () => forBundler(client, entryPoint, draft),
        catch: catchRefusal
      })
      const ready = yield* signed(context, signer, entryPoint, operation)

      return yield* Effect.tryPromise({
        try: () => sendUserOperation(client, { ...ready, entryPointAddress: entryPoint }),
        catch: catchRefusal
      })
    }),
    status: Effect.fnUntraced(function*(reference, { publicClient }, awakened: Awakened.Awakened) {
      const context = yield* nftContext(awakened, options.nft, { operation: id })
      const where = context.reader.context
      const hash = reference as Hex
      if (relay === undefined) return yield* bundledStatus(bundler, hash, where)

      return yield* relayedStatus(publicClient, hash, yield* walletAddress(context, options), where)
    })
  })
}
