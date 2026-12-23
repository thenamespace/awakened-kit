import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, isAddress, parseEventLogs, toEventSelector } from "viem"

import type * as AgentError from "../../AgentError.ts"
import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as InputError from "../../InputError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import type * as NftWalletAccess from "../../NftWalletAccess.ts"
import type * as Write from "../../Write.ts"
import { accountAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { make as makePlan } from "../plan/plan.ts"
import { probeContract } from "../rpc/readContract.ts"
import { make as makeWrite } from "../write/write.ts"
import { contextOf, isWalletCreated, walletAddress } from "./address.ts"
import { nftsAbove, requireFeature, requireRoot, requireWallet } from "./control.ts"
import { type Limits, readHistory, requireBlock } from "./history.ts"

const permissionUpdated = toEventSelector("PermissionUpdated(address,address,bool)")

const invalid = (argument: string, input: unknown, context: AwakenedError.Context, detail?: string) =>
  new InputError.InputError({ reason: new InputError.InvalidArgument({ argument, input, detail }), ...context })

const requireAddress = (address: Address, context: AwakenedError.Context) =>
  isAddress(address, { strict: false }) ? Effect.void : Effect.fail(invalid("address", address, context))

const setAccess = (
  options: NftWalletAccess.remove.Options,
  { isAllowed, operation }: { readonly isAllowed: boolean; readonly operation: string }
): Write.Write<void, NftWallet.send.ErrorType> => {
  const { address } = options

  return makeWrite<void, NftWallet.send.ErrorType>({
    operation,
    options,
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender }) {
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft, reader } = context
      yield* requireAddress(address, reader.context)
      yield* requireFeature(context, options, { feature: operation, probe: "permissions" })
      const from = yield* sender(nft.chainId)
      const wallet = yield* requireWallet(context, options, { earlier, sender: from })
      yield* requireRoot(context, wallet.holder, from)

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: isAllowed ? "allowAccess" : "removeAccess",
          description: isAllowed
            ? `Give ${address} full control of the wallet of ${nft.address} #${nft.tokenId}`
            : `Take the wallet of ${nft.address} #${nft.tokenId} back from ${address}`,
          calls: [...wallet.setup, {
            to: wallet.address,
            data: encodeFunctionData({
              abi: accountAbi,
              functionName: "setPermissions",
              args: [[address], [isAllowed]]
            }),
            value: BigInt(0)
          }]
        }]
      })
    }),
    value: () => undefined
  })
}

/** @internal */
export const allow = (options: NftWalletAccess.allow.Options): Write.Write<void, NftWallet.send.ErrorType> =>
  setAccess(options, { isAllowed: true, operation: "NftWalletAccess.allow" })

/** @internal */
export const remove = (options: NftWalletAccess.remove.Options): Write.Write<void, NftWallet.send.ErrorType> =>
  setAccess(options, { isAllowed: false, operation: "NftWalletAccess.remove" })

// The wallet keeps what each holder allowed apart, so a sale ends all of it.
const readHolder = Effect.fnUntraced(
  function*(context: NftContext): Effect.fn.Return<Address | null, AgentError.AgentError | ReadError> {
    const { holder } = yield* readToken(context)

    return holder === null ? null : (yield* nftsAbove(context, holder)).root
  }
)

const readAccess = (
  { reader }: NftContext,
  wallet: Address,
  { address, holder }: { readonly address: Address; readonly holder: Address }
): Effect.Effect<boolean, ReadError> =>
  Effect.map(
    probeContract(reader, {
      address: wallet,
      abi: accountAbi,
      functionName: "permissions",
      args: [holder, address]
    }),
    (answer) => answer === true
  )

/** @internal */
export const isAllowed = Effect.fn("NftWalletAccess.isAllowed")(function*(
  awakened: Awakened.Awakened,
  options: NftWalletAccess.isAllowed.Parameters
): Effect.fn.Return<boolean, NftWallet.ErrorType> {
  const { address } = options
  const context = yield* contextOf(awakened, options, "NftWalletAccess.isAllowed")
  yield* requireAddress(address, context.reader.context)
  const [holder, wallet] = yield* Effect.all([readHolder(context), walletAddress(context, options)], {
    concurrency: "unbounded"
  })

  return holder !== null && (yield* readAccess(context, wallet, { address, holder }))
})

/**
 * The addresses that have access to the wallet at `wallet`, from its events, of which `limits` says how many are read.
 *
 * @internal
 */
export const readAllowed = Effect.fnUntraced(function*(
  context: NftContext,
  wallet: Address,
  fromBlock: bigint,
  limits?: Limits
): Effect.fn.Return<NftWalletAccess.Allowed, AgentError.AgentError | ReadError> {
  const [holder, isCreated] = yield* Effect.all([readHolder(context), isWalletCreated(context, wallet)], {
    concurrency: "unbounded"
  })
  if (holder === null || !isCreated) return { addresses: [], isComplete: true }

  const { isComplete, logs } = yield* readHistory(
    context.reader,
    { address: [wallet], topics: [permissionUpdated] },
    fromBlock,
    limits
  )
  const updates = parseEventLogs({ abi: accountAbi, eventName: "PermissionUpdated", logs: [...logs] })
  const callers = new Set(Arr.map(updates, ({ args }) => args.caller))
  // What another holder allowed does not count, and what was taken back neither.
  const addresses = yield* Effect.filter(callers, (address) => readAccess(context, wallet, { address, holder }), {
    concurrency: "unbounded"
  })

  return { addresses, isComplete }
})

/** @internal */
export const getAll = Effect.fn("NftWalletAccess.getAll")(function*(
  awakened: Awakened.Awakened,
  options: NftWalletAccess.getAll.Parameters
): Effect.fn.Return<NftWalletAccess.Allowed, NftWallet.ErrorType> {
  const { fromBlock = BigInt(0) } = options
  const context = yield* contextOf(awakened, options, "NftWalletAccess.getAll")
  yield* requireBlock(fromBlock, context.reader.context)

  return yield* readAllowed(context, yield* walletAddress(context, options), fromBlock)
})
