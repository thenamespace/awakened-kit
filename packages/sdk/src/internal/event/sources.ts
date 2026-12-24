import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Predicate from "effect/Predicate"
import {
  type Address,
  encodeEventTopics,
  getAddress,
  type Hex,
  isAddress,
  isAddressEqual,
  numberToHex,
  pad
} from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import type * as ConfigError from "../../ConfigError.ts"
import type * as Event from "../../Event.ts"
import type * as IndexerError from "../../IndexerError.ts"
import * as InputError from "../../InputError.ts"
import type * as Nft from "../../Nft.ts"
import { adapterAbi, transferAbi } from "../abis.ts"
import { bindingFrom } from "../agent/confirm.ts"
import type { ReadError } from "../errors/fromViem.ts"
import { findAgents } from "../identity/find.ts"
import { type ChainContext, chainContext, type NftContext, nftContext } from "../nft/reader.ts"
import { standardOf } from "../nft/token.ts"
import { rpcBehind } from "../rpc/behind.ts"
import { readContractOrUndefined } from "../rpc/readContract.ts"
import { decodeLog } from "./decode.ts"
import { type BlockRange, inChainOrder, type LogQuery, scanLogs, type Scanner } from "./scan.ts"

/**
 * Whose events a call is about, checked: one NFT's, a collection's, or everybody's on a chain.
 *
 * @internal
 */
export interface Scope extends ChainContext {
  readonly nft: NftContext | undefined
  readonly collection: Address | undefined
}

/** @internal */
export const scopeOf = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  where: Event.Where,
  context: AwakenedError.Context
): Effect.fn.Return<Scope, ConfigError.ConfigError | InputError.InputError> {
  if (where.nft !== undefined) {
    const nft = yield* nftContext(awakened, where.nft, context)

    return { reader: nft.reader, contracts: nft.contracts, nft, collection: nft.nft.address }
  }

  if (where.collection === undefined) {
    const chain = yield* Effect.fromResult(chainContext(awakened, where.chainId, context))

    return { ...chain, nft: undefined, collection: undefined }
  }

  const { address, chainId } = where.collection
  if (!isAddress(address, { strict: false })) {
    return yield* new InputError.InputError({
      reason: new InputError.InvalidArgument({ argument: "collection", input: address }),
      ...context
    })
  }

  return {
    ...yield* Effect.fromResult(chainContext(awakened, chainId, context)),
    nft: undefined,
    collection: getAddress(address)
  }
})

const adapterTopics = {
  registered: ["AgentBound"],
  "file-changed": ["AgentURISet"],
  "payments-changed": ["AgentWalletSet", "AgentWalletUnset"],
  "metadata-changed": ["MetadataSet"]
} as const

const topicOf = (eventName: (typeof adapterTopics)[keyof typeof adapterTopics][number]): Hex =>
  encodeEventTopics({ abi: adapterAbi, eventName })[0]
const [transferTopic] = encodeEventTopics({ abi: transferAbi, eventName: "Transfer" })
const allTypes: ReadonlyArray<Event.Type> = [
  "registered",
  "file-changed",
  "payments-changed",
  "metadata-changed",
  "holder-changed"
]

/**
 * Where the events of a scope come from, and what is known of its agents so far. Bindings never change, so each is read
 * once.
 *
 * @internal
 */
export interface Source {
  readonly scope: Scope
  readonly types: ReadonlyArray<Event.Type>
  /** The filter for transfers, or `undefined` when none are wanted. */
  readonly transfers: LogQuery | undefined
  /** The agents of the scope's NFT. */
  readonly agentIds: Set<bigint>
  readonly nfts: Map<bigint, Nft.Nft | null>
}

const transfersOf = Effect.fnUntraced(function*(
  { collection, nft }: Scope
): Effect.fn.Return<LogQuery | undefined, ReadError> {
  if (collection === undefined) return undefined
  if (nft === undefined) return { address: [collection], topics: [transferTopic] }

  const standard = yield* standardOf(nft)
  if (standard === "erc1155" || standard === "erc6909") return undefined

  // A contract older than ERC-165 may index nothing, so its transfers are all read.
  return {
    address: [collection],
    topics: standard === undefined
      ? [transferTopic]
      : [transferTopic, null, null, numberToHex(nft.nft.tokenId, { size: 32 })]
  }
})

/** @internal */
export const openSource = Effect.fnUntraced(function*(
  scope: Scope,
  types: ReadonlyArray<Event.Type> = allTypes
): Effect.fn.Return<Source, IndexerError.IndexerError | ReadError> {
  const [agents, transfers] = yield* Effect.all([
    scope.nft === undefined ? Effect.succeed([]) : findAgents(scope.nft),
    types.includes("holder-changed") ? transfersOf(scope) : Effect.undefined
  ], { concurrency: "unbounded" })

  return { scope, types, transfers, agentIds: new Set(Arr.map(agents, (agent) => agent.agentId)), nfts: new Map() }
})

const isAbout = ({ collection, nft }: Scope, event: Event.Event): boolean =>
  collection === undefined || (event.nft !== null && isAddressEqual(event.nft.address, collection)
    && (nft === undefined || event.nft.tokenId === nft.nft.tokenId))

/**
 * The events of a source in `range`, in chain order.
 *
 * @internal
 */
export const readEvents = Effect.fnUntraced(function*(
  source: Source,
  scanner: Scanner,
  range: BlockRange
): Effect.fn.Return<ReadonlyArray<Event.Event>, ReadError> {
  const { agentIds, nfts, scope, transfers, types } = source
  const { collection, contracts, nft, reader } = scope
  const address = [contracts.adapter]
  const changes = Arr.flatMap(
    ["file-changed", "payments-changed", "metadata-changed"] as const,
    (type) => types.includes(type) ? Arr.map(adapterTopics[type], topicOf) : []
  )

  // The NFT's new agents come first, whatever was asked for: what happened to them since is theirs too.
  const isBindingRead = nft !== undefined || types.includes("registered")
  const bound = yield* scanLogs(
    scanner,
    isBindingRead
      ? [{
        address,
        topics: [topicOf("AgentBound"), null, null, collection === undefined ? null : pad(collection, { size: 32 })]
      }]
      : [],
    range
  )
  for (const log of bound) {
    const event = decodeLog(reader.chainId, contracts.adapter, log)
    if (event?.type !== "registered") continue
    nfts.set(event.args.agentId, bindingFrom(reader.chainId, event.args)?.nft ?? null)
    if (event.args.tokenId === nft?.nft.tokenId) agentIds.add(event.args.agentId)
  }

  const rest = yield* scanLogs(scanner, [
    ...(changes.length === 0 || (nft !== undefined && agentIds.size === 0) ? [] : [{
      address,
      topics: [changes, nft === undefined ? null : Arr.map([...agentIds], (id) => numberToHex(id, { size: 32 }))]
    }]),
    ...(transfers === undefined ? [] : [transfers])
  ], range)

  const events = Arr.filter(
    Arr.map(inChainOrder([...bound, ...rest]), (log) => decodeLog(reader.chainId, contracts.adapter, log)),
    Predicate.isNotUndefined
  )
  const unknown = new Set(
    Arr.filter(Arr.map(events, (event) => event.agentId), (agentId) => agentId !== null && !nfts.has(agentId))
  )
  yield* Effect.forEach(unknown, (agentId) =>
    agentId === null
      ? Effect.void
      : Effect.flatMap(
        // The adapter knows every agent it has an event of. A server that is behind does not, and fails here: an event
        // that nobody can place would be lost.
        readContractOrUndefined(reader, {
          address: contracts.adapter,
          abi: adapterAbi,
          functionName: "bindingOf",
          args: [agentId]
        }),
        (binding) =>
          binding === undefined
            ? Effect.fail(rpcBehind(reader, `it has an event of agent ${agentId}, and not the agent`))
            : Effect.sync(() => nfts.set(agentId, bindingFrom(reader.chainId, binding)?.nft ?? null))
      ), {
    concurrency: "unbounded",
    discard: true
  })

  return Arr.filter(
    Arr.map(
      events,
      (event) => event.type === "holder-changed" ? event : { ...event, nft: nfts.get(event.agentId) ?? null }
    ),
    (event) => types.includes(event.type) && isAbout(scope, event)
  )
})
