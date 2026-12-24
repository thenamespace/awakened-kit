import * as Arr from "effect/Array"
import * as Result from "effect/Result"
import { hashStruct, type Hex, isAddress, isAddressEqual, zeroAddress } from "viem"

import type * as AwakenedError from "../../AwakenedError.ts"
import type * as Nft from "../../Nft.ts"
import type * as Sale from "../../Sale.ts"
import * as SaleError from "../../SaleError.ts"

// Seaport's names of what changes hands.
const native = 0
const erc20 = 1
const erc721 = 2
// The one after these is an order a contract makes up while it is filled.
const signedOrderTypes: ReadonlyArray<number> = [0, 1, 2, 3]

const item = [
  { name: "itemType", type: "uint8" },
  { name: "token", type: "address" },
  { name: "identifierOrCriteria", type: "uint256" },
  { name: "startAmount", type: "uint256" },
  { name: "endAmount", type: "uint256" }
] as const

/**
 * The order as the seller signs it (EIP-712).
 *
 * @internal
 */
export const orderTypes = {
  OrderComponents: [
    { name: "offerer", type: "address" },
    { name: "zone", type: "address" },
    { name: "offer", type: "OfferItem[]" },
    { name: "consideration", type: "ConsiderationItem[]" },
    { name: "orderType", type: "uint8" },
    { name: "startTime", type: "uint256" },
    { name: "endTime", type: "uint256" },
    { name: "zoneHash", type: "bytes32" },
    { name: "salt", type: "uint256" },
    { name: "conduitKey", type: "bytes32" },
    { name: "counter", type: "uint256" }
  ],
  OfferItem: item,
  ConsiderationItem: [...item, { name: "recipient", type: "address" }]
} as const

/**
 * Seaport's hash of an order. It covers every field, so an order with this hash is this order.
 *
 * @internal
 */
export const hashOrder = (order: Sale.Order): Hex =>
  hashStruct({ data: order, primaryType: "OrderComponents", types: orderTypes })

/**
 * The failure of an order that is not a plain sale of the NFT.
 *
 * @internal
 */
export const mismatch = (
  detail: string,
  context: AwakenedError.Context,
  cause?: unknown
): SaleError.SaleError =>
  new SaleError.SaleError({ reason: new SaleError.OrderMismatch({ detail, cause }), ...context })

const wrongWith = (nft: Nft.Nft, { consideration, offer, orderType }: Sale.Order): string | undefined => {
  const [sold, ...others] = offer
  const [first] = consideration
  const one = BigInt(1)
  if (
    sold === undefined || others.length > 0 || sold.itemType !== erc721 || !isAddressEqual(sold.token, nft.address)
    || sold.identifierOrCriteria !== nft.tokenId || sold.startAmount !== one || sold.endAmount !== one
  ) return "it does not sell this NFT, and nothing else"
  if (first === undefined || consideration.some(({ itemType }) => itemType !== native && itemType !== erc20)) {
    return "it asks for something else than money"
  }
  if (consideration.some(({ itemType, token }) => itemType !== first.itemType || !isAddressEqual(token, first.token))) {
    return "it asks for several currencies"
  }
  if ((first.itemType === native) !== isAddressEqual(first.token, zeroAddress)) return "its currency is no token"
  if (consideration.some(({ endAmount, startAmount }) => startAmount !== endAmount)) {
    return "its price changes with time"
  }
  if (consideration.some(({ startAmount }) => startAmount <= BigInt(0))) return "it asks for nothing"
  if (!signedOrderTypes.includes(orderType)) return "nobody signed it"

  return undefined
}

/**
 * The listing an order is, once it is a plain sale of `nft` for a fixed price. Everything a buyer sees comes from the order,
 * and nothing from what a market says about it.
 *
 * @internal
 */
export const toListing = (
  nft: Nft.Nft,
  order: Sale.Order,
  context: AwakenedError.Context
): Result.Result<Sale.Listing, SaleError.SaleError> =>
  // An app's own market may be plain JavaScript, so any field can be missing or of another type.
  Result.try({
    try: (): Sale.Listing | string => {
      const wrong = wrongWith(nft, order)
      if (wrong !== undefined) return wrong

      const { consideration, endTime, offerer } = order
      const [first] = consideration
      const fees = Arr.filter(consideration, ({ recipient }) => !isAddressEqual(recipient, offerer))

      return {
        nft,
        hash: hashOrder(order),
        seller: offerer,
        price: Arr.reduce(consideration, BigInt(0), (total, { startAmount }) => total + startAmount),
        currency: first === undefined || first.itemType === native ? null : first.token,
        fees: Arr.map(fees, ({ recipient, startAmount }) => ({ recipient, amount: startAmount })),
        // The end of an order can be later than any date.
        expires: new Date(Number(endTime < latest ? endTime : latest) * 1000),
        order
      }
    },
    catch: (cause) => mismatch("it is no order of Seaport", context, cause)
  }).pipe(
    Result.flatMap((listing) =>
      typeof listing === "string" ? Result.fail(mismatch(listing, context)) : Result.succeed(listing)
    )
  )

const latest = BigInt(8_640_000_000_000)

/**
 * The listing again, from its order: an app may have changed what it showed, or got it from somebody.
 *
 * @internal
 */
export const checkListing = (
  { currency, hash, nft, order, price, seller }: Sale.Listing,
  context: AwakenedError.Context
): Result.Result<Sale.Listing, SaleError.SaleError> =>
  Result.flatMap(
    toListing(nft, order, context),
    (listing) =>
      listing.price === price && listing.hash === hash && isSame(listing.currency, currency)
        && isSame(listing.seller, seller)
        ? Result.succeed(listing)
        : Result.fail(mismatch("it is not what its listing says", context))
  )

const isSame = (a: string | null, b: string | null) => a?.toLowerCase() === b?.toLowerCase()

/**
 * The money an order asks for.
 *
 * @internal
 */
export const moneyItem = (currency: Sale.Listing["currency"], amount: bigint, recipient: Sale.Listing["seller"]) => ({
  itemType: currency === null ? native : erc20,
  token: currency ?? zeroAddress,
  identifierOrCriteria: BigInt(0),
  startAmount: amount,
  endAmount: amount,
  recipient
})

/**
 * The NFT an order sells.
 *
 * @internal
 */
export const nftItem = ({ address, tokenId }: Nft.Nft) => ({
  itemType: erc721,
  token: address,
  identifierOrCriteria: tokenId,
  startAmount: BigInt(1),
  endAmount: BigInt(1)
})

/**
 * Whether a market's answer can be an order's part: viem throws for an address with a wrong checksum.
 *
 * @internal
 */
export const isParty = (address: unknown): boolean =>
  typeof address === "string" && isAddress(address) && !isAddressEqual(address, zeroAddress)
