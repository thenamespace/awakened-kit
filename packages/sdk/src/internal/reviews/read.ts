import * as Arr from "effect/Array"
import * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import * as Result from "effect/Result"
import { decodeEventLog, type Hex, isAddressEqual, type Log, toEventSelector } from "viem"
import { getBlock } from "viem/actions"

import type * as Awakened from "../../Awakened.ts"
import type * as Indexer from "../../Indexer.ts"
import type * as IndexerError from "../../IndexerError.ts"
import type * as Reviews from "../../Reviews.ts"
import { attestationAbi } from "../abis.ts"
import { fromRead, type ReadError } from "../errors/fromViem.ts"
import { requireAddress } from "../errors/invalidArgument.ts"
import { bindingHash } from "../identity/bindingHash.ts"
import { type BoundAgent, findAgent } from "../identity/find.ts"
import { callIndexer } from "../indexer/call.ts"
import { type NftContext, nftContext } from "../nft/reader.ts"
import { readToken, standardIds, type Token } from "../nft/token.ts"
import { readHistory } from "../nftWallet/history.ts"
import { firstBlock, latestBlock } from "../rpc/block.ts"
import type { Reader } from "../rpc/reader.ts"
import { countLeftOut, relate } from "../trust/relation.ts"
import { type Content, decode } from "./content.ts"

const [attested, revoked] = [
  toEventSelector("Attested(address,uint8,bytes32,bytes32,bytes32,bytes)"),
  toEventSelector("AttestationRevoked(bytes32,address)")
]

// The most reviewed agent has far less.
const maxReviews = 2000
const pageSize = 200
// An RPC that indexes logs answers at once. The rest would keep the call waiting, and an indexer has it all.
const maxLogRequests = 20
// An RPC takes at most 1,000 values for one topic.
const maxTopics = 500

/**
 * The hash that reviews of the NFT's agent name (ERC-8217). A token that many can hold can have an agent under a second
 * number of its standard, so its agent says which.
 *
 * @internal
 */
export const reviewedUbid = (context: NftContext, { standard }: Token, agent: BoundAgent | undefined): Hex =>
  bindingHash(context, standard === "erc721" ? standardIds.erc721 : agent?.standard ?? standardIds[standard])

interface Loaded {
  readonly reviews: ReadonlyArray<Indexer.IndexedReview>
  readonly isComplete: boolean
}

const fromIndexer = Effect.fnUntraced(function*(
  { nft, reader }: NftContext,
  ubid: Hex
): Effect.fn.Return<Loaded, IndexerError.IndexerError | ReadError> {
  const reviews: Array<Indexer.IndexedReview> = []
  let cursor: string | undefined
  while (reviews.length < maxReviews) {
    const page = yield* callIndexer(
      reader.awakened,
      "getReviews",
      { nft, ubid, limit: pageSize, cursor },
      nft.chainId,
      reader.context
    )
    reviews.push(...page.items)
    if (page.cursor === null) return { reviews, isComplete: true }
    // An indexer that names the same page again, or has nothing on one, would be asked forever.
    if (page.cursor === cursor || page.items.length === 0) break
    cursor = page.cursor
  }

  return { reviews, isComplete: false }
})

const decodeLog = (log: Log) =>
  Result.getOrUndefined(
    Result.try(() => decodeEventLog({ abi: attestationAbi, topics: log.topics, data: log.data }))
  )

const position = (log: Log) => (log.blockNumber ?? BigInt(0)) * BigInt(1_000_000) + BigInt(log.logIndex ?? 0)

const readTimestamp = (reader: Reader, blockNumber: bigint) =>
  Effect.map(
    Effect.tryPromise({
      try: () => getBlock(reader.client, { blockNumber }),
      catch: (cause) => fromRead(cause, { ...reader.context, functionName: "eth_getBlockByNumber" })
    }),
    ({ timestamp }) => timestamp
  )

const fromLogs = Effect.fnUntraced(function*(
  { contracts, reader }: NftContext,
  ubid: Hex
): Effect.fn.Return<Loaded, ReadError> {
  const address = [contracts.adapter]
  const made = yield* readHistory(
    reader,
    { address, topics: [attested, null, null, ubid] },
    firstBlock(reader, yield* latestBlock(reader)),
    { maxRequests: maxLogRequests }
  )
  const newest = made.logs.slice(-maxReviews)
  const [first] = newest
  if (first === undefined) return { reviews: [], isComplete: made.isComplete }

  const attestations = Arr.flatMap(newest, (log) => {
    const event = decodeLog(log)

    return event?.eventName === "Attested" ? [{ log, args: event.args }] : []
  })
  const gone = yield* Effect.forEach(
    Arr.chunksOf(Arr.dedupe(Arr.map(attestations, ({ args }) => args.attestationId)), maxTopics),
    (ids) =>
      readHistory(reader, { address, topics: [revoked, ids] }, first.blockNumber ?? BigInt(0), {
        maxRequests: maxLogRequests
      })
  )
  const revokes = Arr.flatMap(gone.flatMap(({ logs }) => logs), (log) => {
    const event = decodeLog(log)

    return event?.eventName === "AttestationRevoked" ? [{ log, args: event.args }] : []
  })
  const blocks = new Map(Arr.map(attestations, ({ log }) => [log.blockNumber, log.blockTimestamp]))
  const dates = new Map(
    yield* Effect.forEach(blocks, ([blockNumber, timestamp]) =>
      Effect.map(
        // Most RPCs say it with the event. An event without a block is left out below.
        blockNumber === null || timestamp ? Effect.succeed(timestamp ?? BigInt(0)) : readTimestamp(reader, blockNumber),
        (seconds) => [blockNumber, new Date(Number(seconds) * 1000)] as const
      ), { concurrency: 10 })
  )

  return {
    reviews: Arr.flatMap(attestations, ({ args, log }) => {
      const { blockNumber, logIndex, transactionHash } = log
      const date = dates.get(blockNumber)
      if (blockNumber === null || logIndex === null || transactionHash === null || date === undefined) return []

      return [{
        id: args.attestationId,
        author: args.attester,
        type: args.attestationType,
        data: args.data,
        blockNumber,
        logIndex,
        transactionHash,
        date,
        // Anybody can send a revoke, and only the author's counts. The same words again in the same block bring it back.
        isRevoked: Arr.some(
          revokes,
          (revoke) =>
            revoke.args.attestationId === args.attestationId && isAddressEqual(revoke.args.revoker, args.attester)
            && position(revoke.log) > position(log)
        )
      }]
    }),
    isComplete: made.isComplete && made.logs.length <= maxReviews && Arr.every(gone, ({ isComplete }) => isComplete)
  }
})

const load = (context: NftContext, ubid: Hex) =>
  context.reader.awakened.config.indexer === undefined
    ? fromLogs(context, ubid)
    : fromIndexer(context, ubid).pipe(
      // It has no reviews, or not those of this chain or adapter. The chain does.
      Effect.catchReason("IndexerError", "IndexerUnsupported", () => fromLogs(context, ubid))
    )

const newestFirst = Order.combine(
  Order.mapInput(Order.flip(Order.BigInt), (review: Indexer.IndexedReview) => review.blockNumber),
  Order.mapInput(Order.flip(Order.Number), (review: Indexer.IndexedReview) => review.logIndex)
)

type Live = Omit<Indexer.IndexedReview, "type" | "data" | "isRevoked"> & { readonly content: Content }

/**
 * The attestations that count, newest first, by the rules the adapter's authors published: revoked and invalid ones do
 * not, and of each author's stars and ratings only the newest does.
 */
const liveOf = (reviews: ReadonlyArray<Indexer.IndexedReview>): ReadonlyArray<Live> => {
  const decided = new Set<string>()
  const ids = new Set<Hex>()

  return Arr.flatMap([...reviews].sort(newestFirst), (review): ReadonlyArray<Live> => {
    const content = decode(review)
    // The same words twice in one block have one ID, and a page can repeat what the one before had.
    if (content === undefined || ids.has(review.id)) return []
    ids.add(review.id)
    if (review.isRevoked) return []

    if (content.type === "star" || content.type === "rating") {
      const opinion = `${content.type}:${review.author.toLowerCase()}`
      if (decided.has(opinion)) return []
      decided.add(opinion)
    }

    return content.type === "star" && !content.isStarred ? [] : [{ ...review, content }]
  })
}

const toReview = (
  nft: Reviews.Review["nft"],
  { author, content, date, id, relation, transactionHash }: Live & { readonly relation: Reviews.Relation | null }
): Reviews.Review => {
  const base = { nft, id, author, relation, date, transactionHash }

  return content.type === "star" ? { type: "star", ...base } : { ...content, ...base }
}

const read = Effect.fnUntraced(function*(
  awakened: Awakened.Awakened,
  options: Reviews.list.Parameters,
  operation: string,
  isRelated: boolean
): Effect.fn.Return<Reviews.Listed, Reviews.list.ErrorType> {
  const context = yield* nftContext(awakened, options.nft, { operation })
  const { author, type } = options
  yield* requireAddress("author", author, context.reader.context)
  const [token, agent] = yield* Effect.all([readToken(context), findAgent(context, options.agentId)], {
    concurrency: "unbounded"
  })
  const { isComplete, reviews } = yield* load(context, reviewedUbid(context, token, agent))
  const live = Arr.filter(
    liveOf(reviews),
    (review) =>
      (type === undefined || review.content.type === type)
      && (author === undefined || isAddressEqual(review.author, author))
  )
  const related = isRelated
    ? yield* relate(context, {
      token,
      agent,
      statements: live,
      blocksOf: (reviews) => Effect.succeed(Arr.map(reviews, ({ blockNumber }) => blockNumber))
    })
    : { statements: Arr.map(live, (review) => ({ ...review, relation: null })), isComplete: true }

  return {
    items: Arr.map(related.statements, (review) => toReview(context.nft, review)),
    isComplete: isComplete && related.isComplete
  }
})

/** @internal */
export const list = Effect.fn("Reviews.list")(function*(
  awakened: Awakened.Awakened,
  options: Reviews.list.Parameters
): Effect.fn.Return<Reviews.Listed, Reviews.list.ErrorType> {
  return yield* read(awakened, options, "Reviews.list", true)
})

const scoreOf = (ratings: ReadonlyArray<number>): Reviews.Score => ({
  count: ratings.length,
  average: ratings.length === 0 ? null : ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
})

/** @internal */
export const getSummary = Effect.fn("Reviews.getSummary")(function*(
  awakened: Awakened.Awakened,
  { include, ...options }: Reviews.getSummary.Parameters
): Effect.fn.Return<Reviews.Summary, Reviews.getSummary.ErrorType> {
  const { isComplete, items: reviews } = yield* read(awakened, options, "Reviews.getSummary", include !== "all")
  const counted = Arr.filter(reviews, ({ relation }) => relation === null)
  const ratingsOf = (type: "rating" | "transaction") =>
    scoreOf(Arr.flatMap(counted, (review) => review.type === type ? [review.rating] : []))

  return {
    stars: Arr.filter(counted, ({ type }) => type === "star").length,
    ratings: ratingsOf("rating"),
    transactions: ratingsOf("transaction"),
    comments: Arr.filter(counted, ({ type }) => type === "comment").length,
    leftOut: countLeftOut(reviews),
    isComplete
  }
})
