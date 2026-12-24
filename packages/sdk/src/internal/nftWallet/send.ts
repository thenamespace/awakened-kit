import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import { type Address, encodeFunctionData, erc20Abi, isAddress, isAddressEqual, zeroAddress } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import * as InputError from "../../InputError.ts"
import type * as Nft from "../../Nft.ts"
import type * as NftWallet from "../../NftWallet.ts"
import type * as Plan from "../../Plan.ts"
import type * as Write from "../../Write.ts"
import { tokenTransferAbi } from "../abis.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { standardOf } from "../nft/token.ts"
import { make as makePlan } from "../plan/plan.ts"
import { make as makeWrite } from "../write/write.ts"
import { walletAddress } from "./address.ts"
import { requireWallet } from "./control.ts"
import { refuseCycle } from "./cycle.ts"
import { executeCalls, explainExecution } from "./execute.ts"

const invalid = (argument: string, input: unknown, context: AwakenedError.Context, detail?: string) =>
  new InputError.InputError({ reason: new InputError.InvalidArgument({ argument, input, detail }), ...context })

// Most tokens take a transfer to nobody, and it is gone.
const requireReceiver = (to: Address, context: AwakenedError.Context) =>
  !isAddress(to) || isAddressEqual(to, zeroAddress)
    ? Effect.fail(invalid("to", to, context))
    : Effect.void

const requireAmount = (argument: string, amount: bigint, context: AwakenedError.Context) =>
  amount > BigInt(0) ? Effect.void : Effect.fail(invalid(argument, amount, context, "it is more than 0"))

const writeOf = (
  options: NftWallet.Selection,
  definition: {
    readonly operation: string
    readonly description: string
    readonly calls: (
      context: NftContext,
      wallet: Address
    ) => Effect.Effect<ReadonlyArray<Plan.Call>, NftWallet.send.ErrorType>
  }
): Write.Write<void, NftWallet.send.ErrorType> => {
  const { description, operation } = definition

  return makeWrite<void, NftWallet.send.ErrorType>({
    operation,
    options,
    explain: [explainExecution],
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender }) {
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft } = context
      const from = yield* sender(nft.chainId)
      const address = yield* walletAddress(context, options)
      // Through a route such as `NftWallet.via` the wallet itself is the sender. The route checks and executes the calls then.
      const isSender = from !== undefined && isAddressEqual(from, address)
      const { setup } = isSender ? { setup: [] } : yield* requireWallet(context, options, { earlier, sender: from })
      const calls = yield* definition.calls(context, address)
      yield* refuseCycle(context, calls)

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [{
          id: "sendFromWallet",
          description: `${description} from the wallet of ${nft.address} #${nft.tokenId}`,
          calls: isSender ? calls : [...setup, ...executeCalls(context, options, address, calls)]
        }]
      })
    }),
    value: () => undefined
  })
}

/** @internal */
export const send = (options: NftWallet.send.Options): Write.Write<void, NftWallet.send.ErrorType> =>
  writeOf(options, {
    operation: "NftWallet.send",
    description: options.calls === undefined ? `Send ${options.value ?? BigInt(0)} wei to ${options.to}` : "Send calls",
    calls: Effect.fnUntraced(function*({ reader }) {
      const calls = Arr.map(
        options.calls ?? [options],
        ({ data = "0x", to, value = BigInt(0) }): Plan.Call => ({ to, data, value })
      )
      if (calls.length === 0) return yield* invalid("calls", calls, reader.context, "there is nothing to send")
      yield* Effect.forEach(calls, ({ to }) => requireReceiver(to, reader.context), { discard: true })

      return calls
    })
  })

/** @internal */
export const transferToken = (
  options: NftWallet.transferToken.Options
): Write.Write<void, NftWallet.send.ErrorType> => {
  const { amount, to, token } = options

  return writeOf(options, {
    operation: "NftWallet.transferToken",
    description: `Send ${amount} units of ${token} to ${to}`,
    calls: Effect.fnUntraced(function*({ reader }) {
      if (!isAddress(token)) return yield* invalid("token", token, reader.context)
      yield* requireReceiver(to, reader.context)
      yield* requireAmount("amount", amount, reader.context)

      return [{
        to: token,
        data: encodeFunctionData({ abi: erc20Abi, functionName: "transfer", args: [to, amount] }),
        value: BigInt(0)
      }]
    })
  })
}

/**
 * How the token's standard moves it out of `wallet`. An NFT older than ERC-165, such as a CryptoKitty, only lets its holder
 * `transfer`.
 *
 * @internal
 */
export const transferData = (
  standard: Nft.Standard | undefined,
  { amount = BigInt(1), item: { tokenId }, to }: Pick<NftWallet.transferNft.Options, "amount" | "item" | "to">,
  wallet: Address
) => {
  const abi = tokenTransferAbi
  switch (standard) {
    case "erc721":
      return encodeFunctionData({ abi, functionName: "safeTransferFrom", args: [wallet, to, tokenId] })
    case "erc1155":
      return encodeFunctionData({ abi, functionName: "safeTransferFrom", args: [wallet, to, tokenId, amount, "0x"] })
    case "erc6909":
      return encodeFunctionData({ abi, functionName: "transfer", args: [to, tokenId, amount] })
    case undefined:
      return encodeFunctionData({ abi, functionName: "transfer", args: [to, tokenId] })
  }
}

/** @internal */
export const transferNft = (options: NftWallet.transferNft.Options): Write.Write<void, NftWallet.send.ErrorType> => {
  const { amount = BigInt(1), item, to } = options

  return writeOf(options, {
    operation: "NftWallet.transferNft",
    description: `Send ${item.address} #${item.tokenId} to ${to}`,
    calls: Effect.fnUntraced(function*(context, wallet) {
      const { nft: { chainId }, reader } = context
      const { nft } = yield* nftContext(reader.awakened, { chainId, ...item }, reader.context)
      yield* requireReceiver(to, reader.context)
      yield* requireAmount("amount", amount, reader.context)
      const standard = yield* standardOf({ ...context, nft })
      if (amount !== BigInt(1) && (standard === "erc721" || standard === undefined)) {
        return yield* invalid("amount", amount, reader.context, "there is one of each ERC-721 token")
      }

      return [{ to: nft.address, data: transferData(standard, options, wallet), value: BigInt(0) }]
    })
  })
}
