import { AdapterScan, Awakened as PromiseAwakened, Deployments, type Nft } from "@awakened-fun/sdk"
import { Agent, Awakened, Indexer } from "@awakened-fun/sdk/effect"
import * as Claim from "@awakened-fun/sdk/effect/Claim"
import { callIndexer } from "@awakened-fun/sdk/internal/indexer/call"
import { afterAll, afterEach, assert, beforeAll, describe, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Queue } from "effect"
import { TestClock } from "effect/testing"
import { delay, http, HttpResponse, type JsonBodyType } from "msw"
import { setupServer } from "msw/node"
import { http as rpc } from "viem"
import { mainnet, sepolia } from "viem/chains"

const kitty = { chainId: 1, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d", tokenId: 92044n } as const

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

// What Adapterscan answered for a CryptoKitty with an agent, without the fields the SDK does not read.
const row = (agentIds: ReadonlyArray<string>) => ({
  ubid: "0x81857ade3fe8c82429a4a1a4aab4c904939d3d625760a96be453c726e888c21f",
  standard: 0,
  boundAddress: "0x06012c8cf97bead5deae237070f9587f8e7a266d",
  tokenId: "92044",
  created: { blockNumber: "25510437", logIndex: 9, timestamp: 1798124439 },
  agentIds
})
const page = (...items: ReadonlyArray<JsonBodyType>) => ({ items, total: items.length, offset: 0, limit: 25 })

// Answers the NFT's rows with `rows`, and the newest registration with agent 58258.
const adapterScan = (rows: JsonBodyType, requests: Array<string> = []) =>
  http.get("https://adapterscan.com/api/identities", ({ request }) => {
    const { search, searchParams } = new URL(request.url)
    requests.push(search)

    return HttpResponse.json(searchParams.has("bound") ? rows : page(row(["58258"])))
  })

interface LookUp extends AdapterScan.Options {
  readonly nft?: Nft.Nft
  readonly deployments?: PromiseAwakened.Awakened.Options["deployments"]
}

const clientWith = ({ deployments, ...rest }: Omit<LookUp, "nft"> = {}) => {
  const awakened = PromiseAwakened.make({
    chain: mainnet,
    // Nothing here reads a chain.
    transports: { [mainnet.id]: rpc("http://127.0.0.1:9") },
    deployments,
    indexer: AdapterScan.make(rest)
  })

  return Layer.succeed(Awakened.Awakened, awakened)
}

const lookUp = ({ nft = kitty, ...options }: LookUp = {}) =>
  Indexer.getAgents({ nft }).pipe(Effect.provide(clientWith(options)))

describe("AdapterScan", () => {
  it.effect("returns the NFT's agents and the newest agent it has read, asking for the newest first", () =>
    Effect.gen(function*() {
      const requests: Array<string> = []
      server.use(adapterScan(page(row(["57013", "57500"])), requests))

      assert.deepStrictEqual(yield* lookUp(), {
        agentIds: [57013n, 57500n],
        newestAgentId: 58258n,
        newestAgentBlock: 25510437n
      })
      assert.deepStrictEqual(requests, [
        "?chain=mainnet&registration=registered&limit=1",
        "?chain=mainnet&bound=0x06012c8cf97BEaD5deAe237070F9587f8E7A266d&tokenId=92044"
      ])
    }))

  it.effect("asks once for the newest agent when it looks many NFTs up, and again later", () =>
    Effect.gen(function*() {
      const requests: Array<string> = []
      const refused = http.get(
        "https://adapterscan.com/api/identities",
        () => HttpResponse.json({ error: "no" }, { status: 400 }),
        { once: true }
      )
      server.use(refused, adapterScan(page(), requests))
      const newest = () => requests.splice(0).filter((search) => search.endsWith("&limit=1")).length
      const nfts = [1n, 2n, 3n].map((tokenId) => ({ ...kitty, tokenId }))

      const counts = yield* Effect.gen(function*() {
        const all = Effect.forEach(nfts, (nft) => Indexer.getAgents({ nft }), { concurrency: "unbounded" })
        const error = yield* Effect.flip(all)
        yield* all
        const first = newest()
        yield* TestClock.adjust("4 seconds")
        yield* all
        const soon = newest()
        yield* TestClock.adjust("1 second")
        yield* all

        return [error.code, first, soon, newest()]
      }).pipe(Effect.provide(clientWith()))

      assert.deepStrictEqual(counts, ["INDEXER_REQUEST_REJECTED", 1, 0, 1])
    }))

  it.effect("returns no agents for an NFT nobody registered", () =>
    Effect.gen(function*() {
      server.use(adapterScan(page()))

      assert.deepStrictEqual(yield* lookUp(), {
        agentIds: [],
        newestAgentId: 58258n,
        newestAgentBlock: 25510437n
      })
    }))

  it.effect("names the NFT's chain, not the client's", () =>
    Effect.gen(function*() {
      const requests: Array<string> = []
      server.use(adapterScan(page(), requests))

      yield* lookUp({ nft: { ...kitty, chainId: 4663 } })

      assert.include(requests[0], "chain=robinhood")
    }))

  // A testnet's agents in a search of real ones would look like real ones.
  it.effect("asks Sepolia's own server about Sepolia, and never about another chain with it", () =>
    Effect.gen(function*() {
      const requests: Array<string> = []
      const answer = ({ request }: { readonly request: Request }) => {
        const { hostname, searchParams } = new URL(request.url)
        requests.push(`${hostname} ${searchParams.get("chain")}`)

        return HttpResponse.json(page())
      }
      server.use(
        http.get("https://adapterscan.com/api/identities", answer),
        http.get("https://testnet.adapterscan.com/api/identities", answer)
      )
      const find = (chain: typeof mainnet | typeof sepolia, chains?: ReadonlyArray<number>) =>
        Agent.find({ text: "chess", chains }).pipe(Effect.provide(Awakened.layer({ chain })))

      yield* lookUp({ nft: { ...kitty, chainId: 11155111 } })
      yield* find(mainnet)
      yield* find(sepolia)
      const mixed = yield* Effect.flip(find(mainnet, [1, 11155111]))

      assert.deepStrictEqual(requests, [
        "testnet.adapterscan.com sepolia",
        "testnet.adapterscan.com sepolia",
        "adapterscan.com mainnet,robinhood,base",
        "testnet.adapterscan.com sepolia"
      ])
      assert.strictEqual(mixed.code, "INDEXER_UNSUPPORTED")
    }))

  // An answer that reads as "no agent" by mistake would register the NFT a second time.
  it.effect.each([
    { answer: () => HttpResponse.json({ rows: [] }), title: "has another shape" },
    {
      answer: () => HttpResponse.json(page({ ...row([]), agentIds: ["latest"] })),
      title: "has an ID that is no number"
    },
    { answer: () => HttpResponse.html("<html></html>"), title: "is not JSON" }
  ])("fails when the answer $title", ({ answer }) =>
    Effect.gen(function*() {
      server.use(http.get("https://adapterscan.com/api/identities", answer))

      const error = yield* Effect.flip(lookUp())

      assert.strictEqual(error.code, "INDEXER_RESPONSE_INVALID")
    }))

  it.effect("says what Adapterscan rejected, and does not ask again", () =>
    Effect.gen(function*() {
      let requests = 0
      server.use(http.get("https://adapterscan.com/api/identities", () => {
        requests += 1

        return HttpResponse.json({ error: "unknown chain" }, { status: 400 })
      }))

      const error = yield* Effect.flip(lookUp())

      assert.strictEqual(error.code, "INDEXER_REQUEST_REJECTED")
      assert.include(error.message, "unknown chain")
      assert.strictEqual(requests, 1)
    }))

  it.effect("asks again when it is told to, after Retry-After", () =>
    Effect.gen(function*() {
      server.use(
        http.get(
          "https://adapterscan.com/api/identities",
          () => HttpResponse.json({ error: "slow down" }, { status: 429, headers: { "retry-after": "0" } }),
          { once: true }
        ),
        adapterScan(page(row(["57013"])))
      )

      assert.deepStrictEqual((yield* lookUp()).agentIds, [57013n])
    }))

  it.effect("fails when Adapterscan does not answer in time", () =>
    Effect.gen(function*() {
      const received = yield* Queue.unbounded<void>()
      server.use(http.get("https://adapterscan.com/api/identities", () => {
        Queue.offerUnsafe(received, undefined)

        return delay("infinite")
      }))

      const read = yield* lookUp({ timeout: 1000, retryCount: 0 }).pipe(Effect.flip, Effect.forkChild)
      yield* Queue.take(received)
      yield* TestClock.adjust("1 second")

      assert.strictEqual((yield* Fiber.join(read)).code, "INDEXER_UNAVAILABLE")
    }))

  it.effect("refuses a chain it does not index and an adapter it does not read", () =>
    Effect.gen(function*() {
      const other = {
        ...Deployments.ethereum,
        contracts: { ...Deployments.ethereum.contracts, adapter: "0x00000000000000000000000000000000000000aa" }
      } as const

      const chain = yield* Effect.flip(lookUp({
        nft: { ...kitty, chainId: 31337 },
        deployments: { 31337: { ...Deployments.ethereum, chainId: 31337 } }
      }))
      const adapter = yield* Effect.flip(lookUp({ deployments: { 1: other } }))

      assert.deepStrictEqual([chain.code, adapter.code], ["INDEXER_UNSUPPORTED", "INDEXER_UNSUPPORTED"])
    }))

  it.effect("returns the claim of an NFT nobody registered, and none for one that is only registered", () =>
    Effect.gen(function*() {
      const claim = Claim.get({ nft: kitty }).pipe(Effect.provide(clientWith()))
      const { ubid } = row([])
      const fileUrl = "https://example.com/momo.json"
      const claimedRow = { ...row([]), claimed: true, agentURI: fileUrl }
      const ofContract = { ...claimedRow, standard: 5, agentURI: "https://example.com/contract.json" }

      server.use(adapterScan(page(ofContract, claimedRow)))
      const claimed = yield* claim
      server.use(adapterScan(page({ ...row(["57013"]), claimed: false, agentURI: null })))
      const registered = yield* claim
      server.use(adapterScan(page()))

      assert.deepStrictEqual([claimed, registered, yield* claim], [{ ubid, fileUrl }, null, null])
    }))

  it.effect("reads the reviews of an NFT page by page, newest first", () =>
    Effect.gen(function*() {
      const requests: Array<string> = []
      const ubid = "0x81857ade3fe8c82429a4a1a4aab4c904939d3d625760a96be453c726e888c21f"
      // As Adapterscan answered on 2026-12-24, without the fields the SDK does not read.
      const attestation = {
        attestationId: "0x67d4a02ee18bece5d1ecbd0c99d6eaed2720ec31a7c080866da48f997941684a",
        attester: "0x56609a8e0601b9afabc90923bf20df0523993ca6",
        attestationType: 3,
        data: "0x5a",
        order: { blockNumber: "24999999", logIndex: 7, timestamp: 1777000000 },
        transactionHash: "0x816b7cf88134dcf43aed9923d03b83d7809d122d6ccc989511f368cdd878381a",
        revoked: true
      } as const
      server.use(http.get("https://adapterscan.com/api/attestations", ({ request }) => {
        requests.push(new URL(request.url).search)

        return HttpResponse.json({ items: [attestation], total: 2, offset: requests.length - 1, limit: 1 })
      }))
      const getReviews = (cursor: string | undefined) =>
        Effect.flatMap(Awakened.Awakened, (awakened) =>
          callIndexer(awakened, "getReviews", { nft: kitty, ubid, limit: 1, cursor }, 1, {})).pipe(
            Effect.provide(clientWith())
          )

      const first = yield* getReviews(undefined)
      const second = yield* getReviews(first.cursor ?? undefined)

      assert.deepStrictEqual(first, {
        items: [{
          id: attestation.attestationId,
          author: "0x56609a8e0601B9aFAbC90923bF20DF0523993cA6",
          type: 3,
          data: "0x5a",
          blockNumber: 24999999n,
          logIndex: 7,
          transactionHash: attestation.transactionHash,
          date: new Date("2026-04-24T03:06:40.000Z"),
          isRevoked: true
        }],
        cursor: "1"
      })
      assert.strictEqual(second.cursor, null)
      assert.deepStrictEqual(requests, [
        `?chain=mainnet&ubid=${ubid}&limit=1&offset=0`,
        `?chain=mainnet&ubid=${ubid}&limit=1&offset=1`
      ])
    }))
})
