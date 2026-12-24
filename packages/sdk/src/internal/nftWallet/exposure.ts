import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import {
  type Address,
  getAddress,
  type Hex,
  hexToBigInt,
  isAddressEqual,
  type Log,
  pad,
  slice,
  toEventSelector,
  zeroAddress
} from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as NftWallet from "../../NftWallet.ts"
import { approvalAbi, nftAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import type { NftContext } from "../nft/reader.ts"
import { probeContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"
import { contextOf, isWalletCreated, walletAddress } from "./address.ts"
import { readHistory, requireBlock } from "./history.ts"

const approval = toEventSelector("Approval(address,address,uint256)")
const nobody = pad(zeroAddress)
const approvalForAll = toEventSelector("ApprovalForAll(address,address,bool)")

// What an event says was allowed once. Only the contract knows what is left of it.
interface Approved {
  readonly contract: Address
  readonly spender: Address
}

const readAllowance = (reader: Reader, owner: Address, { contract, spender }: Approved) =>
  Effect.map(
    probeContract(reader, {
      address: contract,
      abi: approvalAbi,
      functionName: "allowance",
      args: [owner, spender]
    }),
    (amount) => amount === undefined || amount === BigInt(0) ? [] : [{ token: contract, spender, amount }]
  )

const readNft = (reader: Reader, owner: Address, { contract, spender }: Approved, tokenId: bigint) =>
  Effect.map(
    Effect.all([
      probeContract(reader, {
        address: contract,
        abi: approvalAbi,
        functionName: "getApproved",
        args: [tokenId]
      }),
      probeContract(reader, { address: contract, abi: nftAbi, functionName: "ownerOf", args: [tokenId] })
    ], { concurrency: "unbounded" }),
    ([approved, holder]) =>
      approved !== undefined && holder !== undefined && isAddressEqual(approved, spender)
        && isAddressEqual(holder, owner)
        ? [{ address: contract, tokenId, spender }]
        : []
  )

const readOperator = (reader: Reader, owner: Address, { contract, spender }: Approved) =>
  Effect.map(
    probeContract(reader, {
      address: contract,
      abi: approvalAbi,
      functionName: "isApprovedForAll",
      args: [owner, spender]
    }),
    (isApproved) => isApproved === true ? [{ collection: contract, operator: spender }] : []
  )

const readAll = <A>(
  logs: ReadonlyArray<Log>,
  read: (approved: Approved, tokenId: Hex | undefined) => Effect.Effect<ReadonlyArray<A>, ReadError>
) =>
  Effect.map(
    Effect.forEach(logs, ({ address, topics: [, , spender = "0x", tokenId] }) =>
      read({ contract: getAddress(address), spender: getAddress(slice(spender, 12)) }, tokenId), {
      concurrency: "unbounded"
    }),
    Arr.flatten
  )

/**
 * Who may take what from the NFT's wallet at `address`.
 *
 * @internal
 */
export const readExposure = Effect.fnUntraced(function*(
  context: NftContext,
  address: Address,
  fromBlock: bigint
): Effect.fn.Return<NftWallet.Exposure, ReadError> {
  const { reader } = context
  // A wallet that does not exist never allowed anything.
  if (!(yield* isWalletCreated(context, address))) return { allowances: [], nfts: [], operators: [], isComplete: true }

  const { isComplete, logs } = yield* readHistory(
    reader,
    { topics: [[approval, approvalForAll], pad(address)] },
    fromBlock,
    { wallet: address }
  )
  // One event for each contract and address, and for each NFT: its topics say all of that.
  const latest = Arr.filter(
    [...new Map(Arr.map(logs, (log) => [`${log.address}${Arr.join(log.topics, "")}`, log])).values()],
    // Taking the approval of one NFT back is an approval for nobody.
    ({ topics }) => topics[2] !== nobody
  )
  const [allowances, nfts, operators] = yield* Effect.all([
    readAll(
      Arr.filter(latest, ({ topics }) => topics[0] === approval && topics.length === 3),
      (approved) => readAllowance(reader, address, approved)
    ),
    readAll(
      Arr.filter(latest, ({ topics }) => topics[0] === approval && topics.length === 4),
      (approved, tokenId = "0x0") => readNft(reader, address, approved, hexToBigInt(tokenId))
    ),
    readAll(
      Arr.filter(latest, ({ topics }) => topics[0] === approvalForAll && topics.length === 3),
      (approved) => readOperator(reader, address, approved)
    )
  ], { concurrency: "unbounded" })

  return { allowances, nfts, operators, isComplete }
})

/** @internal */
export const getExposure = Effect.fn("NftWallet.getExposure")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.getExposure.Parameters
): Effect.fn.Return<NftWallet.Exposure, NftWallet.ErrorType> {
  const { fromBlock = BigInt(0) } = options
  const context = yield* contextOf(awakened, options, "NftWallet.getExposure")
  yield* requireBlock(fromBlock, context.reader.context)

  return yield* readExposure(context, walletAddress(context, options), fromBlock)
})
