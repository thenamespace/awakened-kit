import * as Arr from "effect/Array"
import * as BigInt_ from "effect/BigInt"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import { type Address, decodeEventLog, encodeEventTopics, encodeFunctionData, isAddressEqual, isHex } from "viem"

import * as AgentError from "../../AgentError.ts"
import * as ConfigError from "../../ConfigError.ts"
import * as IndexerError from "../../IndexerError.ts"
import { adapterAbi, identityRegistryAbi } from "../abis.ts"
import { fromRead, type ReadError } from "../errors/fromViem.ts"
import { makeScanner, scanLogs } from "../event/scan.ts"
import { callIndexer } from "../indexer/call.ts"
import type { NftContext } from "../nft/reader.ts"
import { rpcBehind } from "../rpc/behind.ts"
import { currentBlock, firstBlock, latestBlock } from "../rpc/block.ts"
import { failUnlessWrongChain } from "../rpc/chain.ts"
import { call, readContract, readContractOrUndefined } from "../rpc/readContract.ts"

// Registering mints an ERC-721 token, so the simulation runs from an address that has no code to refuse it.
const simulator: Address = "0x000000000000000000000000000000000000dEaD"
// An indexer this far behind is broken, not slow, and checking the rest one by one would take too many requests.
const maxUnread = 10_000
// As many as one multicall reads.
const fewUnread = 400
// Enough for Ethereum's history at 100,000 blocks a request, with some to spare.
const maxLogRequests = 64

/**
 * The ID the next registered agent gets.
 *
 * @internal
 */
export const nextAgentId = Effect.fnUntraced(function*(
  { contracts, reader }: NftContext
): Effect.fn.Return<bigint, ReadError> {
  const { identityRegistry } = contracts
  const data = yield* call(reader, {
    from: simulator,
    to: identityRegistry,
    data: encodeFunctionData({ abi: identityRegistryAbi, functionName: "register" }),
    // A list of NFTs asks this for each of them.
    isShared: true
  }).pipe(
    Effect.mapError((failure) =>
      fromRead(failure.cause, { ...reader.context, contract: identityRegistry, functionName: "register" })
    )
  )
  if (data !== undefined && data.length === 66) return BigInt(data)

  return yield* failUnlessWrongChain(
    reader,
    new ConfigError.ConfigError({
      reason: new ConfigError.ContractNotDeployed({ address: identityRegistry }),
      ...reader.context,
      contract: identityRegistry
    })
  )
})

/**
 * An agent the adapter binds to an NFT.
 *
 * @internal
 */
export interface BoundAgent {
  readonly agentId: bigint
  /** The adapter's number of the standard the agent was registered under. */
  readonly standard: number
}

/**
 * The standards whose agents belong to one token. The rest bind an account or a whole contract, with token ID 0.
 *
 * @internal
 */
export const tokenStandards: ReadonlyArray<number> = [0, 1, 2, 3, 4]

const newestFirst = Order.mapInput(Order.flip(Order.BigInt), (agent: BoundAgent) => agent.agentId)

/**
 * Which of `agentIds` are bound to the NFT, newest first: the adapter's own answer, whatever an indexer said.
 *
 * **Details**
 *
 * The standard is not compared. Another app can have registered the token under another one, and it is the same NFT.
 */
const confirm = (
  { contracts, nft, reader }: NftContext,
  agentIds: Iterable<bigint>
): Effect.Effect<ReadonlyArray<BoundAgent>, ReadError> =>
  Effect.forEach(new Set(agentIds), (agentId) =>
    Effect.map(
      readContractOrUndefined(reader, {
        address: contracts.adapter,
        abi: adapterAbi,
        functionName: "bindingOf",
        args: [agentId]
      }),
      (binding) =>
        binding !== undefined && binding.tokenId === nft.tokenId && isAddressEqual(binding.boundAddress, nft.address)
          && tokenStandards.includes(binding.standard)
          ? [{ agentId, standard: binding.standard }]
          : []
    ), { concurrency: "unbounded" }).pipe(Effect.map((matches) => Arr.sort(Arr.flatten(matches), newestFirst)))

/**
 * The same context at one block. A public RPC has many servers, and one that is behind the others says of a new agent that
 * there is none.
 */
const atOneBlock = Effect.fnUntraced(function*(context: NftContext): Effect.fn.Return<NftContext, ReadError> {
  const { reader } = context
  const blockNumber = reader.blockNumber
    ?? (yield* reader.blockTag === "latest" || reader.blockTag === "pending"
      ? latestBlock(reader)
      : currentBlock(reader))

  return { ...context, reader: { ...reader, blockNumber } }
})

/**
 * Where the unread agents begin: the first ID nobody looked at, and the block it cannot be older than.
 *
 * @internal
 */
export interface Unread {
  readonly firstAgentId: bigint
  readonly fromBlock?: bigint | undefined
}

// The IDs that can be the NFT's of those from `firstAgentId` to `next`: each one, or the ones in the adapter's events when
// there are many. Anybody can register agents that no NFT has, thousands at a time.
const unreadIds = Effect.fnUntraced(function*(context: NftContext, { firstAgentId, fromBlock }: Unread, next: bigint) {
  const { reader } = context
  const count = Number(next - firstAgentId)
  const eachId = Effect.gen(function*() {
    if (count <= maxUnread) return Array.from({ length: count }, (_, index) => firstAgentId + BigInt(index))

    return yield* failUnlessWrongChain(
      reader,
      new IndexerError.IndexerError({
        reason: new IndexerError.IndexerBehind({
          indexer: reader.awakened.config.indexer?.id,
          detail: `it has not read the last ${count} agents`
        }),
        ...reader.context
      })
    )
  })

  return yield* count <= fewUnread || fromBlock === undefined
    ? eachId
    : Effect.catchReason(fromLogs(context, fromBlock), "ChainError", "LogRangeTooLarge", () => eachId)
})

// The indexer's answer, plus every agent registered since it last read the chain. Agent IDs count up, so those are the
// IDs between its newest and the next.
const fromIndexer = Effect.fnUntraced(function*(context: NftContext) {
  const { nft, reader } = context
  const [indexed, { next, pinned }] = yield* Effect.all([
    callIndexer(reader.awakened, "getAgents", { nft }, nft.chainId, reader.context),
    Effect.gen(function*() {
      const pinned = yield* atOneBlock(context)

      return { pinned, next: yield* nextAgentId(pinned) }
    })
  ], { concurrency: "unbounded" })
  const newest = Arr.reduce(indexed.agentIds, indexed.newestAgentId ?? BigInt(-1), BigInt_.max)
  if (newest >= next) {
    return yield* failUnlessWrongChain(
      reader,
      rpcBehind(
        reader,
        `the indexer has read agent ${newest}, and the RPC has only those below ${next}`
      )
    )
  }

  const firstAgentId = indexed.newestAgentId === null ? BigInt(0) : indexed.newestAgentId + BigInt(1)
  const unread = yield* unreadIds(pinned, { firstAgentId, fromBlock: indexed.newestAgentBlock }, next)

  return { pinned, next, agentIds: [...indexed.agentIds, ...unread] }
})

// Every agent the adapter bound to a token of the NFT's contract. Only the contract is indexed in the event.
const fromLogs = Effect.fnUntraced(function*({ contracts, nft, reader }: NftContext, fromBlock?: bigint) {
  const toBlock = reader.blockNumber ?? (yield* latestBlock(reader))
  const topics = encodeEventTopics({
    abi: adapterAbi,
    eventName: "AgentBound",
    args: { boundAddress: nft.address }
  })
  const logs = yield* scanLogs(
    makeScanner(reader, maxLogRequests),
    [{ address: [contracts.adapter], topics: Arr.map(topics, (topic) => isHex(topic) ? topic : null) }],
    { fromBlock: fromBlock ?? firstBlock(reader, toBlock), toBlock }
  )

  return Arr.flatMap(logs, (log) => {
    const { args } = decodeEventLog({ abi: adapterAbi, eventName: "AgentBound", topics: log.topics, data: log.data })

    return args.tokenId === nft.tokenId ? [args.agentId] : []
  })
})

/**
 * An NFT's agents, and where the lookup saw them.
 *
 * @internal
 */
export interface Found {
  /** Newest first, confirmed on the adapter. */
  readonly agents: ReadonlyArray<BoundAgent>
  /** The NFT at the block of the lookup. */
  readonly pinned: NftContext
  /** The ID the next registered agent got there, when the lookup needed it. */
  readonly next: bigint | undefined
}

/**
 * Looks an NFT's agents up.
 *
 * **Details**
 *
 * Registering an NFT twice makes a second agent, so this never answers "none" without knowing: a failed lookup fails.
 *
 * - With an indexer: its answer, and every agent registered since it last read the chain.
 * - Without one, or with one that does not serve the chain: the adapter's events since it was deployed.
 *
 * @internal
 */
export const lookUp = Effect.fnUntraced(function*(
  context: NftContext
): Effect.fn.Return<Found, IndexerError.IndexerError | ReadError> {
  const { reader } = context
  const history = Effect.gen(function*() {
    const pinned = yield* atOneBlock(context)

    return { pinned, next: undefined, agentIds: yield* fromLogs(pinned) }
  }).pipe(
    // A public RPC that refuses the whole history: only an indexer helps.
    Effect.catchReason("ChainError", "LogRangeTooLarge", (cause) =>
      Effect.fail(
        new ConfigError.ConfigError({
          reason: new ConfigError.IndexerNotConfigured({
            detail: "the RPC does not serve the adapter's whole event history",
            cause
          }),
          ...reader.context
        })
      ))
  )
  const { agentIds, next, pinned } = yield* reader.awakened.config.indexer === undefined
    ? history
    : fromIndexer(context).pipe(Effect.catchReason("IndexerError", "IndexerUnsupported", () => history))

  return { agents: yield* confirm(pinned, agentIds), pinned, next }
})

/**
 * The NFT's agents, newest first, confirmed on the adapter. Fails rather than answer "none" without knowing.
 *
 * @internal
 */
export const findAgents = (
  context: NftContext
): Effect.Effect<ReadonlyArray<BoundAgent>, IndexerError.IndexerError | ReadError> =>
  Effect.map(lookUp(context), ({ agents }) => agents)

/**
 * The NFT's agents registered from `unread.firstAgentId` on, without asking the indexer: for a lookup that is old by now.
 *
 * @internal
 */
export const findNewAgents = Effect.fnUntraced(function*(
  context: NftContext,
  unread: Unread
): Effect.fn.Return<ReadonlyArray<BoundAgent>, IndexerError.IndexerError | ReadError> {
  const pinned = yield* atOneBlock(context)
  const next = yield* nextAgentId(pinned)
  if (next < unread.firstAgentId) {
    return yield* rpcBehind(context.reader, `it had agent ${unread.firstAgentId - BigInt(1)} before`)
  }

  return next === unread.firstAgentId ? [] : yield* confirm(pinned, yield* unreadIds(pinned, unread, next))
})

/**
 * The NFT's agent: the given one, or its newest. `undefined` when the NFT has none. A given agent of another NFT fails
 * with `NotRegistered`.
 *
 * @internal
 */
export const findAgent = Effect.fnUntraced(function*(
  context: NftContext,
  given: bigint | undefined
): Effect.fn.Return<BoundAgent | undefined, AgentError.AgentError | IndexerError.IndexerError | ReadError> {
  if (given === undefined) return (yield* findAgents(context))[0]

  const [agent] = yield* confirm(context, [given])

  return agent ?? (yield* new AgentError.AgentError({
    reason: new AgentError.NotRegistered({ agentId: given }),
    ...context.reader.context
  }))
})

/**
 * `findAgent` for a call that needs one: it fails with `NotRegistered` when the NFT has none.
 *
 * @internal
 */
export const requireAgent = Effect.fnUntraced(function*(
  context: NftContext,
  given: bigint | undefined
): Effect.fn.Return<BoundAgent, AgentError.AgentError | IndexerError.IndexerError | ReadError> {
  const agent = yield* findAgent(context, given)

  return agent ?? (yield* new AgentError.AgentError({
    reason: new AgentError.NotRegistered({}),
    ...context.reader.context
  }))
})

/**
 * Where the agent's file is.
 *
 * @internal
 */
export const readFileUrl = (
  { contracts, reader }: NftContext,
  agentId: bigint
): Effect.Effect<string, ReadError> =>
  readContract(reader, { address: contracts.adapter, abi: adapterAbi, functionName: "tokenURI", args: [agentId] })
