import { AgentFile as PromiseAgentFile, type AwakenedError } from "@awakened-fun/sdk"
import { AgentFile, Awakened, Identity, Write } from "@awakened-fun/sdk/effect"
import { afterAll, afterEach, assert, beforeAll } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Deferred, Effect, Fiber } from "effect"
import { TestClock } from "effect/testing"
import { delay, http, HttpResponse, passthrough } from "msw"
import { setupServer } from "msw/node"

import { nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const momo = { name: "Mömo #2222 🐵", description: "Plays chess, 100% of the time." }
const gateways = { ipfs: "https://ipfs.example/", arweave: "https://arweave.example" }

const server = setupServer(
  // The chains the test runs on.
  http.all("http://127.0.0.1:*/*", () => passthrough()),
  http.get("https://example.com/momo.json", () => HttpResponse.json(momo)),
  http.get("https://ipfs.example/ipfs/bafy/momo.json", () => HttpResponse.json(momo)),
  http.get("https://arweave.example/momo", () => HttpResponse.json(momo)),
  http.get("https://example.com/page", () => HttpResponse.html("<html></html>")),
  http.get("https://example.com/gone.json", () => HttpResponse.json(momo, { status: 404 })),
  http.get("https://example.com/large.json", () => HttpResponse.json({ name: "a".repeat(262_144) }))
)
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

// A client whose NFT has an agent with this file.
const withFile = Effect.fnUntraced(function*(fileUrl: string) {
  const setup = yield* withWallet({}, { gateways })
  yield* holdNft(setup.account.address)
  yield* Write.send(Identity.register({ nft, fileUrl })).pipe(Effect.provide(setup.layer))

  return setup.layer
})

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

DevnetTest.layer(Local, { isolate: true })("AgentFile.get", (it) => {
  it.effect.each([
    { title: "onchain", fileUrl: PromiseAgentFile.toDataUrl(momo) },
    { title: "in a data URL nobody encoded", fileUrl: `data:application/json;utf8,${JSON.stringify(momo)}` },
    { title: "in an encoded data URL", fileUrl: `data:application/json,${encodeURIComponent(JSON.stringify(momo))}` },
    { title: "on a server", fileUrl: "https://example.com/momo.json" },
    { title: "on IPFS", fileUrl: "ipfs://bafy/momo.json" },
    { title: "on Arweave", fileUrl: "ar://momo" }
  ])("loads a file $title", ({ fileUrl }) =>
    Effect.gen(function*() {
      const layer = yield* withFile(fileUrl)
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))

      const file = yield* AgentFile.get({ nft }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(file, momo)
      assert.deepStrictEqual(yield* Effect.promise(() => PromiseAgentFile.get(awakened, { nft })), momo)
    }))

  it.effect.each([
    { title: "an address in the local network", fileUrl: "http://localhost/momo.json", expected: "FILE_INVALID" },
    { title: "a file on disk", fileUrl: "file:///etc/hosts", expected: "FILE_INVALID" },
    { title: "a web page", fileUrl: "https://example.com/page", expected: "FILE_INVALID" },
    { title: "a file above 256 KB", fileUrl: "https://example.com/large.json", expected: "FILE_INVALID" },
    { title: "a file that is gone", fileUrl: "https://example.com/gone.json", expected: "FILE_UNAVAILABLE" }
  ])("refuses $title", ({ expected, fileUrl }) =>
    Effect.gen(function*() {
      const layer = yield* withFile(fileUrl)

      assert.strictEqual(yield* code(AgentFile.get({ nft })).pipe(Effect.provide(layer)), expected)
    }))

  it.effect("gives up on a server that never answers", () =>
    Effect.gen(function*() {
      const asked = yield* Deferred.make<void>()
      server.use(http.get("https://example.com/momo.json", async () => {
        Effect.runSync(Deferred.succeed(asked, undefined))
        await delay("infinite")
      }))
      const layer = yield* withFile("https://example.com/momo.json")

      const gaveUp = yield* Effect.gen(function*() {
        const fiber = yield* Effect.forkChild(code(AgentFile.get({ nft })).pipe(Effect.provide(layer)))
        yield* Deferred.await(asked)
        yield* TestClock.adjust("10 seconds")

        return yield* Fiber.join(fiber)
      }).pipe(Effect.provide(TestClock.layer()))

      assert.strictEqual(gaveUp, "FILE_UNAVAILABLE")
    }))

  it.effect("has nothing to load for an NFT without an agent, or an agent without a file", () =>
    Effect.gen(function*() {
      const { layer: before } = yield* withWallet()
      const none = yield* AgentFile.get({ nft }).pipe(Effect.provide(before))
      const layer = yield* withFile("")

      assert.deepStrictEqual([none, yield* AgentFile.get({ nft }).pipe(Effect.provide(layer))], [null, null])
    }))
})
