import * as Effect from "effect/Effect"
import { type Address, type Hex, isAddressEqual, parseAbi, zeroHash } from "viem"

import * as ConfigError from "../../ConfigError.ts"
import type * as Sale from "../../Sale.ts"
import * as SaleError from "../../SaleError.ts"
import { approvalAbi, nftAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { blockTimestamp, probeContract, readContract } from "../rpc/readContract.ts"
import { mismatch } from "./order.ts"

/** @internal */
export const seaportAbi = parseAbi([
  "struct OfferItem { uint8 itemType; address token; uint256 identifierOrCriteria; uint256 startAmount; uint256 endAmount; }",
  "struct ConsiderationItem { uint8 itemType; address token; uint256 identifierOrCriteria; uint256 startAmount; uint256 endAmount; address recipient; }",
  "struct OrderParameters { address offerer; address zone; OfferItem[] offer; ConsiderationItem[] consideration; uint8 orderType; uint256 startTime; uint256 endTime; bytes32 zoneHash; uint256 salt; bytes32 conduitKey; uint256 totalOriginalConsiderationItems; }",
  "struct OrderComponents { address offerer; address zone; OfferItem[] offer; ConsiderationItem[] consideration; uint8 orderType; uint256 startTime; uint256 endTime; bytes32 zoneHash; uint256 salt; bytes32 conduitKey; uint256 counter; }",
  "struct AdvancedOrder { OrderParameters parameters; uint120 numerator; uint120 denominator; bytes signature; bytes extraData; }",
  "struct CriteriaResolver { uint256 orderIndex; uint8 side; uint256 index; uint256 identifier; bytes32[] criteriaProof; }",
  "function fulfillAdvancedOrder(AdvancedOrder advancedOrder, CriteriaResolver[] criteriaResolvers, bytes32 fulfillerConduitKey, address recipient) payable returns (bool fulfilled)",
  "function cancel(OrderComponents[] orders) returns (bool cancelled)",
  "function getCounter(address offerer) view returns (uint256 counter)",
  "function getOrderStatus(bytes32 orderHash) view returns (bool isValidated, bool isCancelled, uint256 totalFilled, uint256 totalSize)",
  "function information() view returns (string version, bytes32 domainSeparator, address conduitController)"
])

// The contract that knows the conduits: who moves the NFTs of orders that name one.
const conduitAbi = parseAbi(["function getConduit(bytes32 conduitKey) view returns (address conduit, bool exists)"])

/**
 * Seaport 1.6 on the NFT's chain.
 *
 * @internal
 */
export const seaportOf = (
  { contracts: { seaport }, reader }: NftContext
): Effect.Effect<Address, ConfigError.ConfigError> =>
  seaport !== undefined ? Effect.succeed(seaport) : Effect.fail(
    new ConfigError.ConfigError({
      reason: new ConfigError.UnsupportedOnDeployment({ feature: "Seaport" }),
      ...reader.context
    })
  )

/**
 * The contract that moves the NFT of an order with this conduit key, which its seller has to approve.
 *
 * @internal
 */
export const operatorOf = Effect.fnUntraced(function*(
  context: NftContext,
  conduitKey: Hex
): Effect.fn.Return<Address, ReadError | SaleError.SaleError> {
  const { reader } = context
  const seaport = yield* seaportOf(context)
  if (conduitKey === zeroHash) return seaport

  const [, , controller] = yield* readContract(reader, {
    address: seaport,
    abi: seaportAbi,
    functionName: "information"
  })
  const [conduit, exists] = yield* readContract(reader, {
    address: controller,
    abi: conduitAbi,
    functionName: "getConduit",
    args: [conduitKey]
  })

  return exists ? conduit : yield* mismatch(`nobody made the conduit ${conduitKey}`, reader.context)
})

/**
 * Whether `operator` may move the NFT of `owner`, or `undefined` when its contract cannot say: a collection older than
 * ERC-721, such as CryptoKitties.
 *
 * @internal
 */
export const isApproved = Effect.fnUntraced(function*(
  { nft: { address, tokenId }, reader }: NftContext,
  owner: Address,
  operator: Address
): Effect.fn.Return<boolean | undefined, ReadError> {
  const [forAll, forOne] = yield* Effect.all([
    probeContract(reader, { address, abi: approvalAbi, functionName: "isApprovedForAll", args: [owner, operator] }),
    probeContract(reader, { address, abi: approvalAbi, functionName: "getApproved", args: [tokenId] })
  ], { concurrency: "unbounded" })
  if (forAll === true || (forOne !== undefined && isAddressEqual(forOne, operator))) return true

  return forAll === undefined ? undefined : false
})

/**
 * Why nobody can buy a listing now, or `undefined` when somebody can.
 *
 * @internal
 */
export const readStatus = Effect.fnUntraced(function*(
  context: NftContext,
  { hash, order, seller }: Sale.Listing
): Effect.fn.Return<Sale.InactiveStatus | undefined, ReadError | SaleError.SaleError> {
  const { nft, reader } = context
  const address = yield* seaportOf(context)
  const operator = yield* operatorOf(context, order.conduitKey)
  const [[, isCancelled, filled], counter, holder, approved, now] = yield* Effect.all([
    readContract(reader, { address, abi: seaportAbi, functionName: "getOrderStatus", args: [hash] }),
    readContract(reader, { address, abi: seaportAbi, functionName: "getCounter", args: [seller] }),
    probeContract(reader, { address: nft.address, abi: nftAbi, functionName: "ownerOf", args: [nft.tokenId] }),
    isApproved(context, seller, operator),
    blockTimestamp(reader)
  ], { concurrency: "unbounded" })
  // A seller can cancel everything at once: the counter moves on, and older orders no longer count.
  if (isCancelled || counter !== order.counter) return "cancelled"
  if (filled > BigInt(0)) return "sold"
  if (now >= order.endTime) return "expired"
  if (now < order.startTime) return "early"
  if (holder === undefined || !isAddressEqual(holder, seller)) return "moved"

  return approved === false ? "unapproved" : undefined
})

/**
 * The failure of a listing nobody can buy.
 *
 * @internal
 */
export const notActive = (
  { reader }: NftContext,
  { hash }: Sale.Listing,
  status: Sale.InactiveStatus
): SaleError.SaleError =>
  new SaleError.SaleError({ reason: new SaleError.OrderNotActive({ hash, status }), ...reader.context })
