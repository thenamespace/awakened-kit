import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Result from "effect/Result"
import {
  type Address,
  decodeErrorResult,
  encodeFunctionData,
  erc20Abi,
  erc721Abi,
  type Hex,
  isAddressEqual,
  parseAbi,
  zeroHash
} from "viem"

import type * as EffectSale from "../../effect/Sale.ts"
import type * as InputError from "../../InputError.ts"
import * as NftWalletError from "../../NftWalletError.ts"
import type * as Plan from "../../Plan.ts"
import type * as Sale from "../../Sale.ts"
import * as SaleError from "../../SaleError.ts"
import * as WalletError from "../../WalletError.ts"
import type * as Write from "../../Write.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { findAgents } from "../identity/find.ts"
import { fileWarnings } from "../identity/register.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { isWalletCreated, walletAddress } from "../nftWallet/address.ts"
import { readLock } from "../nftWallet/control.ts"
import { createCall } from "../nftWallet/create.ts"
import { refuseCycle } from "../nftWallet/cycle.ts"
import { executeCalls } from "../nftWallet/execute.ts"
import { requireBlock } from "../nftWallet/history.ts"
import { make as makePlan } from "../plan/plan.ts"
import { nativeBalance, readContract } from "../rpc/readContract.ts"
import type { Explainer } from "../write/explain.ts"
import { make as makeWrite } from "../write/write.ts"
import { expectedOf, explainGone, findGone, proofCalls, requireProof } from "./expect.ts"
import { askSignature } from "./market.ts"
import { checkListing, mismatch } from "./order.ts"
import { clearPayment, closeAllowances, replaceFile } from "./reset.ts"
import { notActive, readStatus, seaportAbi, seaportOf } from "./seaport.ts"

const signatureErrors = parseAbi([
  "error BadContractSignature()",
  "error BadSignatureV(uint8 v)",
  "error InvalidSignature()",
  "error InvalidSigner()"
])

const isSignatureError = (data: Hex) => {
  const decoded = Result.getOrUndefined(Result.try(() => decodeErrorResult({ abi: signatureErrors, data })))

  // viem also decodes the text of any `require` here.
  return signatureErrors.some(({ name }) => name === decoded?.errorName)
}

/**
 * Explains a purchase that failed: the market gave another signature, somebody was faster, or the seller took the NFT off
 * the market after it was planned.
 */
const explainOrder =
  ({ listing }: Pick<Sale.buy.Options, "listing">): Explainer<SaleError.SaleError> =>
  ({ context: where, reader, revert: { data = "0x" }, sender = where.account }) =>
    Effect.gen(function*() {
      if (isSignatureError(data)) return Option.some(mismatch("the market's signature is not the seller's", where))
      const context = yield* nftContext(reader.awakened, listing.nft, where)
      const { holder } = yield* readToken(context)
      // The purchase landed, and a call after it failed.
      if (holder !== null && sender !== undefined && isAddressEqual(holder, sender)) return Option.none()
      const status = yield* readStatus(context, listing)

      return status === undefined ? Option.none() : Option.some(notActive(context, listing, status))
    }).pipe(Effect.orElseSucceed(() => Option.none()))

const requireMoney = Effect.fnUntraced(function*(
  { reader }: NftContext,
  buyer: Address,
  { currency, price }: Sale.Listing
): Effect.fn.Return<void, ReadError | WalletError.WalletError> {
  const available = yield* currency === null
    ? nativeBalance(reader, buyer)
    : readContract(reader, { address: currency, abi: erc20Abi, functionName: "balanceOf", args: [buyer] })
  if (available >= price) return

  return yield* new WalletError.WalletError({
    reason: currency === null
      ? new WalletError.InsufficientEth({ available, required: price })
      : new WalletError.InsufficientTokenBalance({ token: currency, available, required: price }),
    ...reader.context,
    account: buyer
  })
})

// Seaport itself takes the money: the buyer names no conduit.
const approveCalls = Effect.fnUntraced(function*(
  { reader }: NftContext,
  { buyer, seaport }: { readonly buyer: Address; readonly seaport: Address },
  { currency, price }: Sale.Listing
): Effect.fn.Return<ReadonlyArray<Plan.Call>, ReadError> {
  if (currency === null) return []
  const allowance = yield* readContract(reader, {
    address: currency,
    abi: erc20Abi,
    functionName: "allowance",
    args: [buyer, seaport]
  })
  if (allowance >= price) return []

  return [{
    to: currency,
    data: encodeFunctionData({ abi: erc20Abi, functionName: "approve", args: [seaport, price] }),
    value: BigInt(0)
  }]
})

const fulfilCall = (
  { currency, order: { counter: _, ...order }, price }: Sale.Listing,
  { extraData = "0x", signature }: Sale.Signature,
  { buyer, seaport }: { readonly buyer: Address; readonly seaport: Address }
): Plan.Call => ({
  to: seaport,
  data: encodeFunctionData({
    abi: seaportAbi,
    functionName: "fulfillAdvancedOrder",
    args: [
      {
        parameters: { ...order, totalOriginalConsiderationItems: BigInt(order.consideration.length) },
        numerator: BigInt(1),
        denominator: BigInt(1),
        signature,
        extraData
      },
      [],
      zeroHash,
      buyer
    ]
  }),
  value: currency === null ? price : BigInt(0)
})

// What proves in the purchase that the content is still there, and the call that creates the wallet when nobody did yet.
const proveContent = Effect.fnUntraced(function*(
  context: NftContext,
  wallet: Address,
  contents: Sale.Contents | undefined
): Effect.fn.Return<
  { readonly setup: ReadonlyArray<Plan.Call>; readonly proof: ReadonlyArray<Plan.Call> },
  InputError.InputError | NftWalletError.NftWalletError | ReadError | SaleError.SaleError
> {
  const expected = yield* expectedOf(context, contents ?? {})
  if (expected === undefined) return { setup: [], proof: [] }

  const { reader } = context
  const [until, reason, isCreated, proof] = yield* Effect.all([
    readLock(context, wallet),
    Effect.andThen(requireProof(context, wallet, expected), findGone(context, wallet, expected)),
    isWalletCreated(context, wallet),
    proofCalls(context, wallet, expected)
  ], { concurrency: "unbounded" })
  if (reason !== undefined) return yield* new SaleError.SaleError({ reason, ...reader.context })
  if (until !== undefined) {
    return yield* new NftWalletError.NftWalletError({
      reason: new NftWalletError.NftWalletLocked({ address: wallet, until }),
      ...reader.context,
      contract: wallet
    })
  }

  return { setup: isCreated ? [] : [createCall(context, { nft: context.nft })], proof }
})

/** @internal */
export const buy = <E>(
  options: Omit<Sale.buy.Options, "orders"> & { readonly orders: EffectSale.Orders<E> }
): Write.Write<void, E | Sale.buy.ErrorType> => {
  const operation = "Sale.buy"

  return makeWrite<void, E | Sale.buy.ErrorType>({
    operation,
    options,
    explain: [explainOrder(options), explainGone(options)],
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender, signer }) {
      const { fileUrl, fromBlock = BigInt(0), orders, reset = true } = options
      const context = yield* nftContext(awakened, options.listing.nft, { operation, account })
      const { nft, reader } = context
      yield* requireBlock(fromBlock, reader.context)
      const listing = yield* Effect.fromResult(checkListing({ ...options.listing, nft }, reader.context))
      const status = yield* readStatus(context, listing)
      if (status !== undefined) return yield* notActive(context, listing, status)

      const buyer = (yield* sender(nft.chainId)) ?? (yield* signer(nft.chainId)).address
      // Seaport moves the NFT, and does not know that the buyer can be the NFT's own wallet.
      yield* refuseCycle(context, [{
        to: nft.address,
        data: encodeFunctionData({
          abi: erc721Abi,
          functionName: "transferFrom",
          args: [listing.seller, buyer, nft.tokenId]
        }),
        value: BigInt(0)
      }])
      // A write before this one can bring the money, such as a swap.
      if (earlier.length === 0) yield* requireMoney(context, buyer, listing)

      const parties = { buyer, seaport: yield* seaportOf(context) }
      const wallet = walletAddress(context, { nft })
      const [approval, agents] = yield* Effect.all([
        approveCalls(context, parties, listing),
        findAgents(context)
      ], { concurrency: "unbounded" })
      const [{ proof, setup }, file, closing] = yield* Effect.all([
        proveContent(context, wallet, options.expect),
        replaceFile(context, agents[0]?.agentId, fileUrl),
        reset
          ? closeAllowances(context, { fromBlock, holder: listing.seller, wallet })
          : Effect.succeed({ calls: [], warnings: [] })
      ], { concurrency: "unbounded" })
      // Last, because a market's answer can end soon.
      const signature = yield* askSignature(orders, { listing, buyer }, reader.context)
      const settings = [
        // Also of an agent that is paid nowhere now, or at the NFT's own wallet: the seller can change that until the sale.
        ...(reset ? Arr.map(agents, ({ agentId }) => clearPayment(context, agentId)) : []),
        ...file,
        ...setup,
        ...executeCalls(context, { nft }, wallet, [...proof, ...closing.calls])
      ]
      const purchase = {
        id: "buy",
        description: `Buy ${nft.address} #${nft.tokenId} from ${listing.seller}`,
        calls: [fulfilCall(listing, signature, parties)]
      }

      return makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: proof.length > 0
          // The purchase must not land without the proof.
          ? [{ ...purchase, calls: [...approval, ...purchase.calls, ...settings], atomic: true }]
          : [
            ...(approval.length === 0 ? [] : [{
              id: "approvePayment",
              description: `Let Seaport take ${listing.price} units of ${listing.currency}`,
              calls: approval
            }]),
            purchase,
            ...(settings.length === 0 ? [] : [{
              id: "resetAgent",
              description: `Remove the seller's settings from ${nft.address} #${nft.tokenId}`,
              calls: settings
            }])
          ],
        requirements: [{ kind: "balance", amount: listing.price, token: listing.currency ?? undefined }],
        warnings: [...fileWarnings(fileUrl ?? ""), ...closing.warnings]
      })
    }),
    value: () => undefined
  })
}
