import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Option from "effect/Option"
import * as Predicate from "effect/Predicate"
import * as Result from "effect/Result"
import * as Stream from "effect/Stream"
import * as Str from "effect/String"
import { type Address, getAddress, isAddress, isAddressEqual } from "viem"

import type * as Agent from "../../Agent.ts"
import type * as Awakened from "../../Awakened.ts"
import * as InputError from "../../InputError.ts"
import { clientOf, deploymentOf } from "../awakened/awakened.ts"
import { callIndexer } from "../indexer/call.ts"
import { chainContext } from "../nft/reader.ts"
import { confirmAgent } from "./confirm.ts"

const context = { operation: "Agent.find" }
const maxLimit = 100

const invalid = (argument: string, input: unknown, detail?: string) =>
  new InputError.InputError({ reason: new InputError.InvalidArgument({ argument, input, detail }), ...context })

const checkAddress = (argument: string, address: string): Result.Result<Address, InputError.InputError> =>
  isAddress(address, { strict: false }) ? Result.succeed(getAddress(address)) : Result.fail(invalid(argument, address))

// Every chain the client knows the agent contracts of and can read. Agents made for testing never mix with real ones.
const defaultChains = (awakened: Awakened.Awakened): ReadonlyArray<number> => {
  const isTestnet = (chainId: number) => awakened.deployments[chainId]?.isTestnet === true

  return Arr.filter(
    Arr.map(Object.keys(awakened.deployments), Number),
    (chainId) => isTestnet(chainId) === isTestnet(awakened.chain.id) && Result.isSuccess(clientOf(awakened, chainId))
  )
}

/** @internal */
export const find = Effect.fn("Agent.find")(function*(
  awakened: Awakened.Awakened,
  options: Agent.find.Parameters
): Effect.fn.Return<Agent.Page, Agent.find.ErrorType> {
  if (options.agentId !== undefined) {
    const { agentId, chainId } = options
    if (agentId < BigInt(0)) return yield* invalid("agentId", agentId)

    const chain = yield* Effect.fromResult(chainContext(awakened, chainId, context))

    const found = yield* confirmAgent(chain, { agentId, profile: null })

    return { items: found === undefined ? [] : [found], cursor: null }
  }

  const { chains, collection, cursor, limit = 50 } = options
  if (!Number.isInteger(limit) || limit < 1 || limit > maxLimit) {
    return yield* invalid("limit", limit, `it is a whole number from 1 to ${maxLimit}`)
  }
  const chainIds = collection === undefined ? chains ?? defaultChains(awakened) : [collection.chainId]
  if (!Arr.isReadonlyArrayNonEmpty(chainIds)) return yield* invalid("chains", chainIds, "it needs one chain at least")

  const holder = options.holder === undefined
    ? undefined
    : yield* Effect.fromResult(checkAddress("holder", options.holder))
  const address = collection === undefined
    ? undefined
    : yield* Effect.fromResult(checkAddress("collection", collection.address))
  const text = Str.trim(options.text ?? "")
  const deployments = yield* Effect.forEach(
    chainIds,
    (chainId) =>
      Effect.map(Effect.fromResult(deploymentOf(awakened, chainId)), (deployment) => ({ chainId, deployment }))
  )
  const page = yield* callIndexer(
    awakened,
    "search",
    {
      chains: deployments,
      holder,
      collection: address,
      text: text === "" ? undefined : text,
      limit,
      cursor
    },
    chainIds[0],
    context
  )

  const chainOf = new Map(
    yield* Effect.forEach(chainIds, (chainId) =>
      Effect.map(
        Effect.fromResult(chainContext(awakened, chainId, context)),
        (chain) => [chainId, chain] as const
      ))
  )
  const confirmed = yield* Effect.forEach(page.items, (agent) => {
    const context = chainOf.get(agent.nft.chainId)
    const isWanted = address === undefined || isAddressEqual(agent.nft.address, address)

    return context === undefined || !isWanted ? Effect.undefined : confirmAgent(context, agent, holder)
  }, { concurrency: "unbounded" })

  return { items: Arr.filter(confirmed, Predicate.isNotUndefined), cursor: page.cursor }
})

/** @internal */
export const findAll = (
  awakened: Awakened.Awakened,
  options: Agent.find.Parameters
): Stream.Stream<Agent.Found, Agent.find.ErrorType> =>
  Stream.paginate(
    options.cursor,
    (cursor) =>
      Effect.map(find(awakened, { ...options, cursor } as Agent.find.Parameters), (page) =>
        // An indexer that names the same page again would be asked forever.
        [
          page.items,
          page.cursor === null || page.cursor === cursor ? Option.none() : Option.some<string | undefined>(page.cursor)
        ] as const)
  )
