import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import {
  type Account,
  type Address,
  bytesToBigInt,
  encodeFunctionData,
  formatEther,
  type Hex,
  isAddressEqual,
  maxUint256,
  zeroAddress,
  zeroHash
} from "viem"
import { signTypedData } from "viem/actions"

import * as AgentError from "../../AgentError.ts"
import type * as EffectSale from "../../effect/Sale.ts"
import type * as Plan from "../../Plan.ts"
import type * as Sale from "../../Sale.ts"
import type * as SaleError from "../../SaleError.ts"
import type * as Write from "../../Write.ts"
import { approvalAbi } from "../abis.ts"
import { fromViem, type ReadError } from "../errors/fromViem.ts"
import { invalidArgument, requireAddress } from "../errors/invalidArgument.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { lockStep } from "../nftWallet/lock.ts"
import { make as makePlan } from "../plan/plan.ts"
import { blockTimestamp, readContract } from "../rpc/readContract.ts"
import type { Signer } from "../write/signer.ts"
import { make as makeWrite } from "../write/write.ts"
import { openSeaConduits } from "./conduit.ts"
import { askTerms } from "./market.ts"
import { mismatch, moneyItem, nftItem, orderTypes, toListing } from "./order.ts"
import { holderOf } from "./report.ts"
import { isApproved, operatorOf, readStatus, seaportAbi, seaportOf } from "./seaport.ts"

const day = 86_400
// The NFT's wallet takes no longer lock, and markets take no longer listing.
const maxDays = 365
// In percent. OpenSea's own fee and the most a creator asks for together stay below it.
const highFees = BigInt(15)

// Restricted, for a zone that checks each purchase, or open to everybody.
const restricted = 2
const open = 0

interface Offer {
  readonly context: NftContext
  readonly seaport: Address
  readonly listing: Sale.Listing
  /** The holder's, once the send asked for it. */
  readonly signature?: Hex | undefined
}

const offers = new WeakMap<Plan.Plan, Offer>()

// The pipeline asks only for plans this module made.
const offerOf = (plan: Plan.Plan): Offer => {
  const offer = offers.get(plan)
  if (offer === undefined) throw new Error("@awakened-fun/sdk: the plan was not made by Sale.list")

  return offer
}

const payments = (
  { fees }: Sale.Terms,
  { currency, price, seller }: { readonly currency: Address | null; readonly price: bigint; readonly seller: Address }
) => {
  const charged = Arr.filter(
    Arr.map(
      fees,
      ({ basisPoints, recipient }) => ({ recipient, amount: price * BigInt(basisPoints) / BigInt(10_000) })
    ),
    ({ amount }) => amount > BigInt(0)
  )
  const rest = Arr.reduce(charged, price, (left, { amount }) => left - amount)

  return [
    moneyItem(currency, rest, seller),
    ...Arr.map(charged, ({ amount, recipient }) => moneyItem(currency, amount, recipient))
  ]
}

const signOrder = (
  { nft, reader }: NftContext,
  seaport: Address,
  order: Sale.Order,
  { account, wallet }: { readonly account: Account | Address; readonly wallet: Signer["wallet"] }
) =>
  Effect.tryPromise({
    try: () =>
      signTypedData(wallet, {
        account,
        domain: { name: "Seaport", version: "1.6", chainId: nft.chainId, verifyingContract: seaport },
        types: orderTypes,
        primaryType: "OrderComponents",
        message: order
      }),
    catch: (cause) => fromViem(cause, { ...reader.context, contract: seaport, functionName: "eth_signTypedData_v4" })
  })

// Whoever controls a conduit can take every NFT and token its users approved it for, so a market cannot just name one.
const requireTrusted = (
  { nft, reader }: NftContext,
  { conduitKey }: Sale.Terms,
  conduits: ReadonlyArray<Hex>
): Effect.Effect<void, SaleError.SaleError> =>
  Arr.some(
      [zeroHash, openSeaConduits[nft.chainId], ...conduits],
      (trusted) => trusted?.toLowerCase() === conduitKey.toLowerCase()
    )
    ? Effect.void
    : Effect.fail(mismatch(
      `the market moves NFTs through the conduit ${conduitKey}, which could take all others you approve too. `
        + "Name it in `conduits` when you trust it",
      reader.context
    ))

const amountText = (amount: bigint, { currency }: Sale.Listing) =>
  currency === null ? `${formatEther(amount)} ETH` : `${amount} units of ${currency}`

const feesOf = ({ fees }: Sale.Listing) => Arr.reduce(fees, BigInt(0), (total, { amount }) => total + amount)

// A market sets its fees itself. The holder signs them in a wallet that may show numbers without a meaning.
const feeWarning = (listing: Sale.Listing): ReadonlyArray<Plan.Warning> => {
  const fees = feesOf(listing)

  return fees * BigInt(100) <= listing.price * highFees ? [] : [{
    code: "HIGH_FEES",
    message: `The market takes ${amountText(fees, listing)} of ${amountText(listing.price, listing)}.`
  }]
}

// Anybody can still buy another listing of the same NFT, until its seller cancels it.
const otherWarning = Effect.fnUntraced(function*<E>(
  context: NftContext,
  orders: EffectSale.Orders<E>,
  { currency, price }: Sale.Listing
): Effect.fn.Return<ReadonlyArray<Plan.Warning>, E | ReadError | SaleError.SaleError> {
  const order = yield* orders.find(context.nft)
  const found = order === null
    ? undefined
    : Result.getOrUndefined(toListing(context.nft, order, context.reader.context))
  if (found === undefined) return []
  const isSameCurrency = found.currency?.toLowerCase() === currency?.toLowerCase()
  if (isSameCurrency && found.price >= price) return []
  if ((yield* readStatus(context, found)) !== undefined) return []

  return [{
    // Nobody here knows what another currency is worth.
    code: isSameCurrency ? "CHEAPER_LISTING_ACTIVE" : "OTHER_LISTING_ACTIVE",
    message: `Anybody can still buy this NFT for ${amountText(found.price, found)}, until you cancel that listing.`
  }]
})

const approveCall = (
  { nft: { address, tokenId } }: NftContext,
  operator: Address,
  hasApprovalForAll: boolean
): Plan.Call => ({
  to: address,
  data: hasApprovalForAll
    ? encodeFunctionData({ abi: approvalAbi, functionName: "setApprovalForAll", args: [operator, true] })
    : encodeFunctionData({ abi: approvalAbi, functionName: "approve", args: [operator, tokenId] }),
  value: BigInt(0)
})

const notHolder = ({ reader }: NftContext, sender: Address, holder: Address) =>
  new AgentError.AgentError({
    reason: new AgentError.NotHolder({ sender, holder }),
    ...reader.context,
    account: sender
  })

/** @internal */
export const list = <E>(
  options: Omit<Sale.list.Options, "orders"> & { readonly orders: EffectSale.Orders<E> }
): Write.Write<Sale.Listing, E | Sale.list.ErrorType> => {
  const operation = "Sale.list"

  return makeWrite<Sale.Listing, E | Sale.list.ErrorType>({
    operation,
    options,
    // The market can have its approval already, and then a signature is all it takes.
    mayBeEmpty: true,
    plan: Effect.fnUntraced(function*({ account, awakened, earlier, sender }) {
      const { conduits = [], currency = zeroAddress, days, lock = false, orders, price } = options
      const context = yield* nftContext(awakened, options.nft, { operation, account })
      const { nft, reader } = context
      yield* requireAddress("currency", currency, reader.context)
      if (price <= BigInt(0) || price > maxUint256) {
        return yield* invalidArgument("price", price, "it is more than 0", reader.context)
      }
      const seconds = Math.floor(days * day)
      if (!(seconds > 0 && seconds <= maxDays * day)) {
        return yield* invalidArgument("days", days, `it is more than 0, and at most ${maxDays}`, reader.context)
      }

      const seaport = yield* seaportOf(context)
      const [holder, from] = yield* Effect.all([holderOf(context), sender(nft.chainId)], { concurrency: "unbounded" })
      if (from !== undefined && !isAddressEqual(from, holder)) return yield* notHolder(context, from, holder)

      const money = isAddressEqual(currency, zeroAddress) ? null : currency
      const terms = yield* askTerms(orders, { nft, currency: money }, reader.context)
      yield* requireTrusted(context, terms, conduits)
      const operator = yield* operatorOf(context, terms.conduitKey)
      const [approved, counter, now] = yield* Effect.all([
        isApproved(context, holder, operator),
        readContract(reader, { address: seaport, abi: seaportAbi, functionName: "getCounter", args: [holder] }),
        blockTimestamp(reader)
      ], { concurrency: "unbounded" })
      const endTime = now + BigInt(seconds)
      const order: Sale.Order = {
        offerer: holder,
        zone: terms.zone ?? zeroAddress,
        offer: [nftItem(nft)],
        consideration: payments(terms, { currency: money, price, seller: holder }),
        orderType: terms.zone === undefined ? open : restricted,
        startTime: now,
        endTime,
        zoneHash: zeroHash,
        // Two listings with the same terms are two orders.
        salt: bytesToBigInt(globalThis.crypto.getRandomValues(new Uint8Array(32))),
        conduitKey: terms.conduitKey,
        counter
      }
      const listing = yield* Effect.fromResult(toListing(nft, order, reader.context))
      const locking = lock
        ? [yield* lockStep(context, { nft, until: listing.expires }, { earlier, sender: from })]
        : []
      const warnings = [...feeWarning(listing), ...yield* otherWarning(context, orders, listing)]
      const plan = makePlan({
        operation,
        chainId: nft.chainId,
        account,
        steps: [
          ...Arr.map(locking, ({ step }) => step),
          ...(approved === true ? [] : [{
            id: "approveMarket",
            description: `Let ${operator} move ${nft.address} #${nft.tokenId} when it is sold`,
            calls: [approveCall(context, operator, approved === false)]
          }])
        ],
        requirements: [{
          kind: "signature",
          description:
            `Offer ${nft.address} #${nft.tokenId} for ${
              amountText(price, listing)
            } until ${listing.expires.toISOString()}. `
            + `You get ${amountText(price - feesOf(listing), listing)}`,
          account: holder
        }],
        warnings
      })
      offers.set(plan, { context, seaport, listing })

      return plan
    }),
    sign: Effect.fnUntraced(function*(plan, seller) {
      const offer = offerOf(plan)
      const { context, listing, seaport } = offer
      if (!isAddressEqual(seller.address, listing.seller)) {
        return yield* notHolder(context, seller.address, listing.seller)
      }
      const signature = yield* signOrder(context, seaport, listing.order, seller)
      const signed = { ...plan }
      offers.set(signed, { ...offer, signature })

      return signed
    }),
    value: (plan) => offerOf(plan).listing,
    // After the approval is mined: a market refuses a listing it could not fill.
    confirmed: ({ plan }) => {
      const { listing, signature } = offerOf(plan)
      if (signature === undefined) throw new Error("@awakened-fun/sdk: Sale.list was sent without its signature")

      return Effect.as(options.orders.publish({ listing, signature }), listing)
    }
  })
}
