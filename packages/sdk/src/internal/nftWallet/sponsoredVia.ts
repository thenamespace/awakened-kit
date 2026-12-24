import * as Effect from "effect/Effect"
import { type Address, type Hex, isAddressEqual, isHash, parseEventLogs } from "viem"
import { type BundlerClient, getUserOperationReceipt, sendUserOperation } from "viem/account-abstraction"
import { getContractEvents, getTransactionReceipt } from "viem/actions"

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
import { latestBlock } from "../rpc/block.ts"
import { make as makeRoute, type Status } from "../write/route.ts"
import { walletAddress } from "./address.ts"
import { createCall } from "./create.ts"
import { draftOf, forBundler, forRelay, operationHash, signed } from "./userOperation.ts"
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

// The one execution `prepare` made of the step. The call before it can only be the one that creates the wallet, which the
// operation does by itself: any other would be left out without a word.
const executionIn = (
  step: Plan.Step,
  wallet: Address,
  create: Plan.Call,
  context: AwakenedError.Context
): Effect.Effect<Plan.Call, PlanError.PlanError> => {
  const call = step.calls.at(-1)
  const isPrepared = call !== undefined && isAddressEqual(call.to, wallet) && call.value === BigInt(0)
    && step.calls.slice(0, -1).every(({ data, to }) => isAddressEqual(to, create.to) && data === create.data)

  return isPrepared ? Effect.succeed(call) : Effect.fail(
    new PlanError.PlanError({
      reason: new PlanError.PlanInvalid({
        detail:
          `the step "${step.id}" is not one execution of the NFT's wallet: prepare the write with the same \`via\``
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

// What a step is followed by. The operation's hash is known before anybody gets the operation, and a server's transaction
// only once it answers: without it, the EntryPoint's logs from `fromBlock` on tell.
const Reference = {
  make: (operation: Hex, fromBlock: bigint, transaction?: Hex): string =>
    [operation, fromBlock, ...(transaction === undefined ? [] : [transaction])].join(":"),
  parse: (text: string) => {
    const [operation, fromBlock, transaction] = text.split(":")

    return {
      operation: operation as Hex,
      fromBlock: fromBlock === undefined ? undefined : BigInt(fromBlock),
      transaction: transaction as Hex | undefined
    }
  }
}

interface Sent {
  readonly operation: Hex
  readonly entryPoint: Address
  readonly wallet: Address
}

// A transaction says that the operation ran only through the EntryPoint's event: it succeeds when the operation in it
// reverts, and whoever sent it can name any other transaction.
const outcomeIn = Effect.fnUntraced(function*(
  client: Awakened.ViemClient,
  hash: Hex,
  { entryPoint, operation, wallet }: Sent,
  context: AwakenedError.Context
): Effect.fn.Return<Status, ReadError> {
  const receipt = yield* receiptOf(
    () => getTransactionReceipt(client, { hash }),
    "TransactionReceiptNotFoundError",
    context
  )
  if (receipt === undefined) return { status: "pending", isMissing: true }
  if (receipt.status === "reverted") {
    return { status: "failed", reason: "the transaction reverted", hashes: [hash] }
  }
  const [event] = parseEventLogs({
    abi: entryPointAbi,
    eventName: "UserOperationEvent",
    args: { userOpHash: operation, sender: wallet },
    logs: receipt.logs.filter(({ address }) => isAddressEqual(address, entryPoint))
  })
  if (event === undefined) return { status: "failed", reason: "the transaction does not have the operation" }

  return event.args.success
    ? { status: "success", hashes: [hash] }
    : { status: "failed", reason: "the operation reverted", hashes: [hash] }
})

// The transaction of an operation, from whoever knows it.
const transactionOf = Effect.fnUntraced(function*(
  bundler: BundlerClient | undefined,
  client: Awakened.ViemClient,
  { entryPoint, operation, wallet }: Sent,
  fromBlock: bigint | undefined,
  context: AwakenedError.Context
): Effect.fn.Return<Hex | undefined, ReadError> {
  if (bundler !== undefined) {
    const found = yield* receiptOf(
      () => getUserOperationReceipt(bundler, { hash: operation }),
      "UserOperationReceiptNotFoundError",
      context
    )

    return found?.receipt.transactionHash
  }
  const logs = yield* Effect.tryPromise({
    try: () =>
      getContractEvents(client, {
        address: entryPoint,
        abi: entryPointAbi,
        eventName: "UserOperationEvent",
        args: { userOpHash: operation, sender: wallet },
        ...(fromBlock === undefined ? {} : { fromBlock })
      }),
    catch: (cause) => fromRead(cause, { ...context, functionName: "eth_getLogs" })
  })

  return logs[0]?.transactionHash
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
    send: Effect.fnUntraced(function*(step, { chainId, publicClient }, awakened: Awakened.Awakened, signer, refer) {
      const context = yield* nftContext(awakened, options.nft, { operation: id, account: signer.address })
      const entryPoint = yield* requireEntryPoint(context)
      const sender = walletAddress(context, options)
      const where = { ...context.reader.context, chainId, step: step.id }
      const { data } = yield* executionIn(step, sender, createCall(context, options), where)
      const draft = yield* draftOf(context, options, { callData: data, entryPoint, sender })
      if (relay !== undefined) {
        const unsigned = yield* forRelay(context, signer.address, step.calls, draft)
        const operation = yield* signed(context, signer, entryPoint, unsigned)
        const hash = operationHash(chainId, entryPoint, operation)
        const fromBlock = yield* latestBlock(context.reader)
        // The server may send it and lose its answer.
        yield* refer(Reference.make(hash, fromBlock))

        return Reference.make(hash, fromBlock, yield* relayed(relay, operation, where))
      }

      const client = bundlerFor(bundler, publicClient)
      const catchRefusal = (cause: unknown) => fromBundler(cause, where)
      const unsigned = yield* Effect.tryPromise({
        try: () => forBundler(client, entryPoint, draft, options.maxGasCost),
        catch: catchRefusal
      })
      const operation = yield* signed(context, signer, entryPoint, unsigned)
      const hash = operationHash(chainId, entryPoint, operation)
      yield* refer(hash)
      yield* Effect.tryPromise({
        try: () => sendUserOperation(client, { ...operation, entryPointAddress: entryPoint }),
        catch: catchRefusal
      }).pipe(Effect.tapError((error) => error._tag === "NftWalletError" ? refer(undefined) : Effect.void))

      return hash
    }),
    status: Effect.fnUntraced(function*(reference, { publicClient }, awakened: Awakened.Awakened) {
      const context = yield* nftContext(awakened, options.nft, { operation: id })
      const where = context.reader.context
      const { fromBlock, operation, transaction } = Reference.parse(reference)
      const sent = {
        operation,
        entryPoint: yield* requireEntryPoint(context),
        wallet: walletAddress(context, options)
      }
      const hash = transaction ?? (yield* transactionOf(bundler, publicClient, sent, fromBlock, where))

      return hash === undefined
        ? { status: "pending", isMissing: true }
        : yield* outcomeIn(publicClient, hash, sent, where)
    })
  })
}
