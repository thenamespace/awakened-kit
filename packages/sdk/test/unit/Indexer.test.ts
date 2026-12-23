import { AdapterScan, Agent, Awakened, type AwakenedError, ConfigError, Indexer } from "@awakened-fun/sdk"
import { callIndexer } from "@awakened-fun/sdk/internal/indexer/call"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { http } from "viem"
import { mainnet } from "viem/chains"

const nft = { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n } as const

const failure = (indexer?: Indexer.Indexer) => {
  const awakened = Awakened.make({ chain: mainnet, transports: { [mainnet.id]: http("http://127.0.0.1:9") }, indexer })

  return Effect.map(
    Effect.flip(Effect.tryPromise(() => Indexer.getAgents(awakened, { nft }))),
    (error) => error.cause as ConfigError.ConfigError
  )
}

const pinky = { nft, agentId: 57013n, profile: null }

const failedSearch = (indexer: Indexer.Indexer | undefined, options: Agent.find.Filters = {}) => {
  const awakened = Awakened.make({ chain: mainnet, transports: { [mainnet.id]: http("http://127.0.0.1:9") }, indexer })

  return Effect.map(
    Effect.flip(Effect.tryPromise(() => Agent.find(awakened, options))),
    (error) => error.cause as AwakenedError.AwakenedError
  )
}

describe("Indexer", () => {
  it.effect("fails for a client without an indexer", () =>
    Effect.gen(function*() {
      assert.strictEqual((yield* failure()).code, "INDEXER_NOT_CONFIGURED")
    }))

  it.effect("keeps an Awakened error an adapter rejects with, and reports any other as unavailable", () =>
    Effect.gen(function*() {
      const own = new ConfigError.ConfigError({ reason: new ConfigError.UnknownChain({ chainId: 1 }) })

      const kept = yield* failure(Indexer.fromPromise({ id: "own", getAgents: () => Promise.reject(own) }))
      const other = yield* failure(
        Indexer.fromPromise({ id: "own", getAgents: () => Promise.reject(new Error("offline")) })
      )

      assert.strictEqual(kept, own)
      assert.strictEqual(other.code, "INDEXER_UNAVAILABLE")
    }))

  // A plain JavaScript adapter that forgets a field must not read as "no agent".
  it.effect("refuses an adapter's answer without the newest agent", () =>
    Effect.gen(function*() {
      const error = yield* failure(
        Indexer.fromPromise({ id: "own", getAgents: () => Promise.resolve({ agentIds: [] } as never) })
      )

      assert.strictEqual(error.code, "INDEXER_RESPONSE_INVALID")
    }))

  it.effect.each([
    { title: "a page above 100 agents", options: { limit: 101 }, expected: "INVALID_ARGUMENT" },
    { title: "an empty page", options: { limit: 0 }, expected: "INVALID_ARGUMENT" },
    { title: "no chain", options: { chains: [] }, expected: "INVALID_ARGUMENT" },
    { title: "a holder that is no address", options: { holder: "momo.eth" as never }, expected: "INVALID_ARGUMENT" },
    { title: "a chain it does not know", options: { chains: [137] }, expected: "UNKNOWN_CHAIN" },
    // Adapterscan reads such an offset as 0, so the pages would never end.
    { title: "a cursor of another indexer", options: { cursor: "eyJ9" }, expected: "INDEXER_REQUEST_REJECTED" }
  ])("refuses a search for $title", ({ expected, options }) =>
    Effect.gen(function*() {
      assert.strictEqual((yield* failedSearch(AdapterScan.make(), options)).code, expected)
    }))

  it.effect("searches for nothing without an indexer, or with one that cannot search", () =>
    Effect.gen(function*() {
      const lookUpOnly = Indexer.fromPromise({
        id: "own",
        getAgents: () => Promise.resolve({ agentIds: [], newestAgentId: null })
      })

      assert.strictEqual((yield* failedSearch(undefined)).code, "INDEXER_NOT_CONFIGURED")
      assert.strictEqual((yield* failedSearch(lookUpOnly)).code, "INDEXER_UNSUPPORTED")
    }))

  it.effect.each([
    { title: "without a cursor", page: { agents: [] } },
    {
      title: "with a token ID that is no bigint",
      page: { agents: [{ ...pinky, nft: { ...nft, tokenId: 92044 } }], cursor: null }
    },
    { title: "without a profile", page: { agents: [{ nft, agentId: 57013n }], cursor: null } }
  ])("refuses a page $title", ({ page }) =>
    Effect.gen(function*() {
      const indexer = Indexer.fromPromise({ id: "own", search: () => Promise.resolve(page as never) })

      assert.strictEqual((yield* failedSearch(indexer)).code, "INDEXER_RESPONSE_INVALID")
    }))

  it.effect("refuses a review whose block is no bigint", () =>
    Effect.gen(function*() {
      const hash = `0x${"ab".repeat(32)}`
      const review = {
        id: hash,
        author: nft.address,
        type: 4,
        data: "0x486921",
        logIndex: 0,
        transactionHash: hash,
        date: new Date(0),
        isRevoked: false
      }
      const answer = (blockNumber: unknown) =>
        callIndexer(
          Awakened.make({
            chain: mainnet,
            transports: { [mainnet.id]: http("http://127.0.0.1:9") },
            indexer: Indexer.fromPromise({
              id: "own",
              getReviews: () => Promise.resolve({ reviews: [{ ...review, blockNumber }], cursor: null } as never)
            })
          }),
          "getReviews",
          { nft, ubid: "0x00", limit: 1, cursor: undefined },
          1,
          {}
        )

      assert.strictEqual((yield* answer(1n)).reviews.length, 1)
      assert.strictEqual((yield* Effect.flip(answer(1))).code, "INDEXER_RESPONSE_INVALID")
    }))
})
