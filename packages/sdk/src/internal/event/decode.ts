import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import { type Address, decodeEventLog, getAddress, isAddressEqual, type Log, size } from "viem"

import type * as Event from "../../Event.ts"
import { adapterAbi, oldTransferAbi, transferAbi } from "../abis.ts"

type Decoded<E> = E extends { readonly event: infer Name; readonly args: infer Args } ?
  { readonly eventName: Name; readonly args: Args }
  : never

const typeOf = {
  AgentBound: "registered",
  AgentURISet: "file-changed",
  AgentWalletSet: "payments-changed",
  AgentWalletUnset: "payments-changed",
  MetadataSet: "metadata-changed"
} as const satisfies Record<string, Event.Type>

// `Transfer` has one topic for every contract. ERC-721 indexes all three arguments, CryptoKitties none, and an ERC-20
// token, which means an amount with the third, two.
const transferOf = (log: Log) =>
  log.topics.length === 4 ? transferAbi : log.topics.length === 1 && size(log.data) === 96 ? oldTransferAbi : undefined

/**
 * The event in a log of the adapter or of an NFT, or `undefined` when it is another one. `nft` is `null` for an event of
 * the adapter that says only the agent's ID.
 *
 * @internal
 */
export const decodeLog = (chainId: number, adapter: Address, log: Log): Event.Event | undefined => {
  const { blockNumber, data, logIndex, topics, transactionHash } = log
  if (blockNumber === null || logIndex === null || transactionHash === null) return undefined

  // Nodes answer in lower case.
  const contract = getAddress(log.address)
  const place = { chainId, contract, blockNumber, transactionHash, logIndex }
  if (!isAddressEqual(contract, adapter)) {
    const abi = transferOf(log)
    const decoded = abi === undefined ? undefined : Result.getOrUndefined(
      Result.try(() => decodeEventLog({ abi, topics, data }))
    )
    if (decoded === undefined) return undefined

    const { args } = decoded

    return {
      type: "holder-changed",
      event: "Transfer",
      nft: { chainId, address: contract, tokenId: args.tokenId },
      agentId: null,
      args,
      ...place
    }
  }

  const decoded = Result.getOrUndefined(Result.try(() => decodeEventLog({ abi: adapterAbi, topics, data })))
  if (Predicate.isUndefined(decoded)) return undefined

  const { args, eventName } = decoded as Decoded<Exclude<Event.Event, Event.HolderChanged>>

  // The name and the arguments come from one entry of the ABI, which the union spells out again.
  return {
    type: typeOf[eventName],
    event: eventName,
    nft: null,
    agentId: args.agentId,
    args,
    ...place
  } as Event.Event
}
