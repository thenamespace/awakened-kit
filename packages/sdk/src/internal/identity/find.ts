import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import { type Address, decodeEventLog, encodeEventTopics, encodeFunctionData, isAddressEqual, isHex } from "viem"
import { getBlockNumber } from "viem/actions"

import * as AgentError from "../../AgentError.ts"
import type * as AwakenedError from "../../AwakenedError.ts"
import * as ConfigError from "../../ConfigError.ts"
import * as IndexerError from "../../IndexerError.ts"
import { adapterAbi, identityRegistryAbi } from "../abis.ts"
import { fromViem } from "../errors/fromViem.ts"
import { makeScanner, scanLogs } from "../event/scan.ts"
import { callIndexer } from "../indexer/call.ts"
import type { NftContext } from "../nft/reader.ts"
import { call, readContract, readContractOrUndefined } from "../rpc/readContract.ts"

// Registering mints an ERC-721 token, so the simulation runs from an address that has no code to refuse it.
const simulator: Address = "0x000000000000000000000000000000000000dEaD"
// An indexer this far behind is broken, not slow, and checking the rest one by one would take too many requests.
const maxUnread = 10_000
// Enough for Ethereum's history at 100,000 blocks a request, with some to spare.
const maxLogRequests = 64

/**
 * The ID the next registered agent gets.
 *
 * @internal
 */
export const nextAgentId = Effect.fnUntraced(function*(
  { contracts, reader }: NftContext
): Effect.fn.Return<bigint, AwakenedError.AwakenedError> {
  const { identityRegistry } = contracts
  const data = yield* call(reader, {
    from: simulator,
    to: identityRegistry,
    data: encodeFunctionData({ abi: identityRegistryAbi, functionName: "register" })
  }).pipe(
    Effect.mapError((failure) =>
      fromViem(failure.cause, { ...reader.context, contract: identityRegistry, functionName: "register" })
    )
  )
  if (data !== undefined && data.length === 66) return BigInt(data)

  return yield* new ConfigError.ConfigError({
    reason: new ConfigError.ContractNotDeployed({ address: identityRegistry }),
    ...reader.context,
    contract: identityRegistry
  })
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

// The standards whose agents belong to one token. The rest bind an account or a whole contract, with token ID 0.
const tokenStandards: ReadonlyArray<number> = [0, 1, 2, 3, 4]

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
): Effect.Effect<ReadonlyArray<BoundAgent>, AwakenedError.AwakenedError> =>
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

// The indexer's answer, plus every agent registered since it last read the chain. Agent IDs count up, so those are the
// IDs between its newest and the next.
const fromIndexer = Effect.fnUntraced(function*(context: NftContext) {
  const { nft, reader } = context
  const indexed = yield* callIndexer(reader.awakened, "getAgents", { nft }, nft.chainId, reader.context)
  const next = yield* nextAgentId(context)
  const first = indexed.newestAgentId === null ? BigInt(0) : indexed.newestAgentId + BigInt(1)
  const unread = next > first ? Number(next - first) : 0
  if (unread > maxUnread) {
    return yield* new IndexerError.IndexerError({
      reason: new IndexerError.IndexerBehind({
        indexer: reader.awakened.config.indexer?.id,
        detail: `it has not read the last ${unread} agents`
      }),
      ...reader.context
    })
  }

  return [...indexed.agentIds, ...Array.from({ length: unread }, (_, index) => first + BigInt(index))]
})

// Every agent the adapter bound to a token of the NFT's contract. Only the contract is indexed in the event.
const fromLogs = Effect.fnUntraced(function*({ contracts, nft, reader }: NftContext) {
  const toBlock = yield* Effect.tryPromise({
    try: () => getBlockNumber(reader.client),
    catch: (cause) => fromViem(cause, { ...reader.context, functionName: "eth_blockNumber" })
  })
  const { startBlock = BigInt(0) } = reader.awakened.deployments[nft.chainId] ?? {}
  const topics = encodeEventTopics({
    abi: adapterAbi,
    eventName: "AgentBound",
    args: { boundAddress: nft.address }
  })
  const logs = yield* scanLogs(
    makeScanner(reader, maxLogRequests),
    [{ address: [contracts.adapter], topics: Arr.map(topics, (topic) => isHex(topic) ? topic : null) }],
    // A local copy of a chain counts its blocks from 0, and an empty range would read as "no agent".
    { fromBlock: startBlock <= toBlock ? startBlock : BigInt(0), toBlock }
  )

  return Arr.flatMap(logs, (log) => {
    const { args } = decodeEventLog({ abi: adapterAbi, eventName: "AgentBound", topics: log.topics, data: log.data })

    return args.tokenId === nft.tokenId ? [args.agentId] : []
  })
})

/**
 * The NFT's agents, newest first, confirmed on the adapter.
 *
 * **Details**
 *
 * Registering an NFT twice makes a second agent, so this never answers "none" without knowing: a failed lookup fails.
 *
 * - With an indexer: its answer, and every agent registered since it last read the chain.
 * - Without one: the adapter's events since it was deployed.
 *
 * @internal
 */
export const findAgents = Effect.fnUntraced(function*(
  context: NftContext
): Effect.fn.Return<ReadonlyArray<BoundAgent>, AwakenedError.AwakenedError> {
  const { reader } = context
  const agentIds = yield* reader.awakened.config.indexer === undefined
    ? fromLogs(context).pipe(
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
    : fromIndexer(context)

  return yield* confirm(context, agentIds)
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
): Effect.fn.Return<BoundAgent | undefined, AwakenedError.AwakenedError> {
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
): Effect.fn.Return<BoundAgent, AwakenedError.AwakenedError> {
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
): Effect.Effect<string, AwakenedError.AwakenedError> =>
  readContract(reader, { address: contracts.adapter, abi: adapterAbi, functionName: "tokenURI", args: [agentId] })
