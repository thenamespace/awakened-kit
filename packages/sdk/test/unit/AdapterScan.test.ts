import { AdapterScan, Awakened as PromiseAwakened, Deployments, type Nft } from "@awakened-fun/sdk"
import { Awakened, Indexer } from "@awakened-fun/sdk/effect"
import * as Claim from "@awakened-fun/sdk/effect/Claim"
import { afterAll, afterEach, assert, beforeAll, describe, it } from "@effect/vitest"
import { Effect, Fiber, Layer, Queue } from "effect"
import { TestClock } from "effect/testing"
import { delay, http, HttpResponse, type JsonBodyType } from "msw"
import { setupServer } from "msw/node"
import { http as rpc } from "viem"
import { mainnet } from "viem/chains"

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

      assert.deepStrictEqual(yield* lookUp(), { agentIds: [57013n, 57500n], newestAgentId: 58258n })
      assert.deepStrictEqual(requests, [
        "?chain=mainnet&registration=registered&limit=1",
        "?chain=mainnet&bound=0x06012c8cf97BEaD5deAe237070F9587f8E7A266d&tokenId=92044"
      ])
    }))

  it.effect("returns no agents for an NFT nobody registered", () =>
    Effect.gen(function*() {
      server.use(adapterScan(page()))

      assert.deepStrictEqual(yield* lookUp(), { agentIds: [], newestAgentId: 58258n })
    }))

  it.effect("names the NFT's chain, not the client's", () =>
    Effect.gen(function*() {
      const requests: Array<string> = []
      server.use(adapterScan(page(), requests))

      yield* lookUp({ nft: { ...kitty, chainId: 4663 } })

      assert.include(requests[0], "chain=robinhood")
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
      const ubid = "0x6982a1f515ec2dfa20b54f931861af1109f99d87f23fca6bb542f83a5827cf0d"
      const fileUrl = "https://example.com/momo.json"

      server.use(adapterScan(page({ ...row([]), ubid, claimed: true, agentURI: fileUrl })))
      const claimed = yield* claim
      server.use(adapterScan(page({ ...row(["57013"]), claimed: false, agentURI: null })))
      const registered = yield* claim
      server.use(adapterScan(page()))

      assert.deepStrictEqual([claimed, registered, yield* claim], [{ ubid, fileUrl }, null, null])
    }))
})
