import * as Arr from "effect/Array"
import * as Clock from "effect/Clock"
import * as Effect from "effect/Effect"
import * as Result from "effect/Result"
import {
  type Address,
  getAddress,
  type Hex,
  hexToBigInt,
  isAddressEqual,
  type Log,
  pad,
  slice,
  toEventSelector
} from "viem"

import type * as Awakened from "../../Awakened.ts"
import * as InputError from "../../InputError.ts"
import type * as NftWallet from "../../NftWallet.ts"
import { approvalAbi, nftAbi } from "../abis.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { inChainOrder, type LogQuery, makeScanner, scanLogs } from "../event/scan.ts"
import { latestBlock } from "../rpc/block.ts"
import { probeContract } from "../rpc/readContract.ts"
import type { Reader } from "../rpc/reader.ts"
import { contextOf, isWalletCreated, walletAddress } from "./address.ts"

const maxRequests = 100
const maxDuration = 30_000

const approval = toEventSelector("Approval(address,address,uint256)")
const approvalForAll = toEventSelector("ApprovalForAll(address,address,bool)")

// The newest blocks first: when the RPC refuses the whole history, what was read is what matters most. No contract is
// named, so an RPC may refuse a wide range, or work on it until it gives up. Both mean "ask for less".
const readNewestFirst = Effect.fnUntraced(function*(
  reader: Reader,
  query: LogQuery,
  fromBlock: bigint
): Effect.fn.Return<{ readonly logs: ReadonlyArray<Log>; readonly isComplete: boolean }, ReadError> {
  const one = BigInt(1)
  const start = yield* Clock.currentTimeMillis
  const newest = yield* latestBlock(reader)
  const logs: Array<Log> = []
  let to = newest
  let span = to - fromBlock + one
  for (let sent = 0; sent < maxRequests && to >= fromBlock; sent++) {
    const from = to - span + one > fromBlock ? to - span + one : fromBlock
    const chunk = yield* Effect.result(
      scanLogs(makeScanner(reader, 1, 0), [query], { fromBlock: from, toBlock: to })
    )
    if (Result.isSuccess(chunk)) {
      logs.push(...chunk.success)
      to = from - one
      if ((yield* Clock.currentTimeMillis) - start > maxDuration) break
    } else if (span > one) {
      span = (span + BigInt(9)) / BigInt(10)
    } else if (to === newest) {
      return yield* chunk.failure
    } else break
  }

  return { logs: inChainOrder(logs), isComplete: to < fromBlock }
})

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

/** @internal */
export const getExposure = Effect.fn("NftWallet.getExposure")(function*(
  awakened: Awakened.Awakened,
  options: NftWallet.getExposure.Parameters
): Effect.fn.Return<NftWallet.Exposure, NftWallet.ErrorType> {
  const operation = "NftWallet.getExposure"
  const { fromBlock = BigInt(0) } = options
  const context = yield* contextOf(awakened, options, operation)
  const { reader } = context
  if (fromBlock < BigInt(0)) {
    return yield* new InputError.InputError({
      reason: new InputError.InvalidArgument({
        argument: "fromBlock",
        input: fromBlock,
        detail: "block numbers start at 0"
      }),
      ...reader.context
    })
  }

  const address = yield* walletAddress(context, options)
  // A wallet that does not exist never allowed anything.
  if (!(yield* isWalletCreated(context, address))) return { allowances: [], nfts: [], operators: [], isComplete: true }

  const { isComplete, logs } = yield* readNewestFirst(
    reader,
    { topics: [[approval, approvalForAll], pad(address)] },
    fromBlock
  )
  // One event for each contract and address, and for each NFT: its topics say all of that.
  const latest = [...new Map(Arr.map(logs, (log) => [`${log.address}${Arr.join(log.topics, "")}`, log])).values()]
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
