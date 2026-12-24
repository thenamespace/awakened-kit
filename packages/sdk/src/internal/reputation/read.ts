import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import type { Address } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as Reputation from "../../Reputation.ts"
import { reputationAbi } from "../abis.ts"
import { requireAddress } from "../errors/invalidArgument.ts"
import { findAgent } from "../identity/find.ts"
import { nftContext } from "../nft/reader.ts"
import { readToken } from "../nft/token.ts"
import { readContract } from "../rpc/readContract.ts"
import { countLeftOut, relate } from "../trust/relation.ts"
import { blocksOf } from "./blocks.ts"
import { requireTags } from "./input.ts"
import { reputationRegistry } from "./registry.ts"

const maxAuthors = 2000
// One call reads all feedback of this many authors, and an RPC limits the gas of a call.
const groupSize = 200

const tagsOf = (first: string, second: string): ReadonlyArray<string> =>
  second !== "" ? [first, second] : first !== "" ? [first] : []

const dedupeAuthors = (authors: ReadonlyArray<Address>) =>
  Arr.dedupeWith(authors, (a, b) => a.toLowerCase() === b.toLowerCase())

const read = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: Reputation.list.Parameters,
  operation: string,
  isRelated: boolean
): Effect.fn.Return<Reputation.Listed, Reputation.list.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation })
  const { nft, reader } = context
  const [firstTag, secondTag] = yield* requireTags(options.tags, reader.context)
  yield* Effect.forEach(options.authors ?? [], (author) => requireAddress("authors", author, reader.context))
  const registry = yield* reputationRegistry(context)
  const [token, agent] = yield* Effect.all([readToken(context), findAgent(context, options.agentId)], {
    concurrency: "unbounded"
  })
  if (agent === undefined) return { items: [], isComplete: true }

  const { agentId } = agent
  const authors = dedupeAuthors(
    options.authors ?? (yield* readContract(reader, {
      address: registry,
      abi: reputationAbi,
      functionName: "getClients",
      args: [agentId]
    }))
  )
  const groups = Arr.chunksOf(Arr.take(authors, maxAuthors), groupSize)
  // The contract reads everybody for an empty list, so nobody is no group.
  const feedback = Arr.flatten(
    yield* Effect.forEach(groups, (group) =>
      Effect.map(
        readContract(reader, {
          address: registry,
          abi: reputationAbi,
          functionName: "readAllFeedback",
          args: [agentId, group, firstTag, secondTag, false]
        }),
        ([clients, indexes, values, decimals, firstTags, secondTags]) =>
          Arr.map(clients, (author, index) => ({
            nft,
            agentId,
            author,
            index: indexes[index] ?? BigInt(0),
            value: values[index] ?? BigInt(0),
            decimals: decimals[index] ?? 0,
            tags: tagsOf(firstTags[index] ?? "", secondTags[index] ?? "")
          }))
      ))
  )
  const related = isRelated
    ? yield* relate(context, {
      token,
      agent,
      statements: feedback,
      blocksOf: (given) => blocksOf(reader, registry, given)
    })
    : { statements: Arr.map(feedback, (each) => ({ ...each, relation: null })), isComplete: true }

  return { items: related.statements, isComplete: related.isComplete && authors.length <= maxAuthors }
})

/** @internal */
export const list = Effect.fn("Reputation.list")(function*(
  awakened: Awakened.Awakened,
  options: Reputation.list.Parameters
): Effect.fn.Return<Reputation.Listed, Reputation.list.ErrorType> {
  return yield* read(awakened, options, "Reputation.list", true)
})

const maxDecimals = 18

// Each feedback has decimals of its own, so they are added up as whole numbers with the most there can be.
const averageOf = (feedback: ReadonlyArray<Reputation.Feedback>): number | null => {
  if (feedback.length === 0) return null
  const sum = feedback.reduce(
    (total, { decimals, value }) => total + value * BigInt(10) ** BigInt(maxDecimals - decimals),
    BigInt(0)
  )

  return Number(sum) / 10 ** maxDecimals / feedback.length
}

/** @internal */
export const getSummary = Effect.fn("Reputation.getSummary")(function*(
  awakened: Awakened.Awakened,
  { include, ...options }: Reputation.getSummary.Parameters
): Effect.fn.Return<Reputation.Summary, Reputation.getSummary.ErrorType> {
  const { isComplete, items: feedback } = yield* read(awakened, options, "Reputation.getSummary", include !== "all")
  const counted = Arr.filter(feedback, ({ relation }) => relation === null)

  return {
    count: counted.length,
    average: averageOf(counted),
    leftOut: countLeftOut(feedback),
    isComplete
  }
})
