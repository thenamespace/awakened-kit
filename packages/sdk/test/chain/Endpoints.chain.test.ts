import { AgentFile, type AwakenedError, Endpoints as PromiseEndpoints } from "@awakened-fun/sdk"
import { Awakened, Endpoints, Identity, Name, Write } from "@awakened-fun/sdk/effect"
import { afterAll, afterEach, assert, beforeAll } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { http, HttpResponse, passthrough } from "msw"
import { setupServer } from "msw/node"
import { createWalletClient, http as rpc, stringToHex } from "viem"

import { ensName, newestAgentId, nft as ape } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, nodeBehind, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const agentId = newestAgentId + 1n
const registry = "eip155:1:0x8004A169FB4a3325136EB29fA0ceB6D2e539a432"

const server = setupServer(http.all("http://127.0.0.1:*/*", () => passthrough()))
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

// An ape with an agent whose file has these services.
const withServices = Effect.fnUntraced(function*(services: ReadonlyArray<AgentFile.Service>) {
  const setup = yield* withWallet()
  yield* holdNft(setup.account.address)
  const file = AgentFile.make({ name: "Momo", description: "", image: "", ensName: ensName.name, services })
  yield* Write.send(Identity.register({ nft, fileUrl: AgentFile.toDataUrl(file) })).pipe(Effect.provide(setup.layer))

  return setup.layer
})

// A client that sends as the owner of `fox.eth`.
const asNameOwner = Effect.gen(function*() {
  const { ethereum, options } = yield* withWallet()
  const { chain, rpcUrl } = ethereum
  yield* ethereum.setBalance({ address: ensName.owner, value: 10n ** 18n })
  yield* ethereum.use((client) => client.impersonateAccount({ address: ensName.owner }))

  return Awakened.layer({
    ...options,
    wallet: createWalletClient({ account: ensName.owner, chain, transport: rpc(rpcUrl) })
  })
})

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

DevnetTest.layer(Local, { isolate: true })("Endpoints.get", (it) => {
  it.effect("reads the file and the name, and gives both where they differ", () =>
    Effect.gen(function*() {
      const layer = yield* withServices([
        { name: "mcp", endpoint: "https://momo.example.com/mcp" },
        { name: "A2A", endpoint: "https://old.example.com/card.json" },
        { name: "web", endpoint: "javascript:alert(1)" },
        { name: "email", endpoint: "momo@example.com" }
      ])
      const owner = yield* asNameOwner
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))

      const unconfirmed = yield* Endpoints.get({ nft }).pipe(Effect.provide(layer))
      yield* Write.send(Name.set({
        nft,
        name: ensName.name,
        endpoints: { mcp: "https://momo.example.com/mcp", a2a: "https://new.example.com/card.json" },
        context: "I play chess."
      })).pipe(Effect.provide(owner))
      const published = yield* Effect.promise(() => PromiseEndpoints.get(awakened, { nft }))

      assert.deepStrictEqual(unconfirmed, {
        endpoints: [
          { kind: "mcp", url: "https://momo.example.com/mcp", source: "file" },
          { kind: "a2a", url: "https://old.example.com/card.json", source: "file" }
        ],
        context: null
      })
      assert.deepStrictEqual(published, {
        endpoints: [
          { kind: "mcp", url: "https://momo.example.com/mcp", source: "both" },
          { kind: "a2a", url: "https://old.example.com/card.json", source: "file" },
          { kind: "a2a", url: "https://new.example.com/card.json", source: "name" }
        ],
        context: "I play chess."
      })
    }))

  // Anybody can write any name into a file, so what it publishes is not the agent's.
  it.effect("ignores the endpoints of a name that does not confirm the agent", () =>
    Effect.gen(function*() {
      const layer = yield* withServices([])
      const owner = yield* asNameOwner
      const { ethereum, options } = yield* withWallet()
      const withoutRecords = Awakened.layer({
        ...options,
        transports: nodeBehind(ethereum, ({ params }) => {
          if (JSON.stringify(params ?? []).includes(stringToHex("agent-endpoint").slice(2))) {
            throw new Error("no answer")
          }
        })
      })
      const elsewhere = { ...nft, tokenId: 2223n }
      yield* holdNft((yield* Awakened.Awakened.pipe(Effect.provide(layer))).account ?? "0x", elsewhere)
      yield* Write.send(Identity.register({ nft: elsewhere, fileUrl: "" })).pipe(Effect.provide(layer))
      yield* Write.send(
        Name.set({ nft: elsewhere, name: ensName.name, endpoints: { mcp: "https://else.example.com" }, context: "Hi" })
      ).pipe(Effect.provide(owner))

      const published = yield* Endpoints.get({ nft }).pipe(Effect.provide(layer))
      const unread = yield* Endpoints.get({ nft }).pipe(Effect.provide(withoutRecords))
      const error = yield* Effect.flip(Endpoints.get({ nft: elsewhere, agentId })).pipe(Effect.provide(withoutRecords))

      assert.deepStrictEqual(published, { endpoints: [], context: null })
      assert.deepStrictEqual(unread, published)
      assert.strictEqual(error.code, "NOT_REGISTERED")
    }))

  it.effect("puts only https URLs on a name", () =>
    Effect.gen(function*() {
      yield* withServices([])
      const owner = yield* asNameOwner

      const refused = yield* code(
        Write.send(Name.set({ nft, name: ensName.name, endpoints: { web: "http://momo.example.com" } }))
      ).pipe(Effect.provide(owner))

      assert.strictEqual(refused, "INVALID_ARGUMENT")
    }))
})

DevnetTest.layer(Local, { isolate: true })("Endpoints.check", (it) => {
  it.effect.each([
    {
      title: "names the agent",
      answer: () => HttpResponse.json({ registrations: [{ agentId: Number(agentId), agentRegistry: registry }] }),
      expected: true
    },
    {
      title: "names the same ID in another registry",
      answer: () =>
        HttpResponse.json({
          registrations: [{ agentId: Number(agentId), agentRegistry: registry.replace("eip155:1:", "eip155:8453:") }]
        }),
      expected: false
    },
    {
      title: "names another agent",
      answer: () => HttpResponse.json({ registrations: [{ agentId: 1, agentRegistry: registry }] }),
      expected: false
    },
    { title: "names no agents", answer: () => HttpResponse.json({ name: "Momo" }), expected: null },
    { title: "has a page for people there", answer: () => HttpResponse.html("<html></html>"), expected: null },
    { title: "has nothing there", answer: () => new HttpResponse(null, { status: 404 }), expected: null }
  ])("asks a domain that $title", ({ answer, expected }) =>
    Effect.gen(function*() {
      server.use(http.get("https://momo.example.com:8443/.well-known/agent-registration.json", answer))
      const layer = yield* withServices([])
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      const url = "https://momo.example.com:8443/mcp"

      assert.strictEqual(yield* Endpoints.check({ nft, url }).pipe(Effect.provide(layer)), expected)
      assert.strictEqual(yield* Effect.promise(() => PromiseEndpoints.check(awakened, { nft, url })), expected)
    }))

  it.effect("takes the domain of the agent's own file for proven, and no other", () =>
    Effect.gen(function*() {
      const asked: Array<string> = []
      server.use(http.get("https://*/.well-known/agent-registration.json", ({ request }) => {
        asked.push(new URL(request.url).host)

        return new HttpResponse(null, { status: 404 })
      }))
      const layer = yield* withServices([])

      const answers = yield* Effect.gen(function*() {
        yield* Write.send(Identity.setFileUrl({ nft, fileUrl: "https://momo.example.com/agent.json" }))

        return [
          yield* Endpoints.check({ nft, url: "https://momo.example.com/mcp" }),
          yield* Endpoints.check({ nft, url: "https://example.com/mcp" })
        ]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual({ answers, asked }, { answers: [true, null], asked: ["example.com"] })
    }))

  it.effect("does not answer for a domain that is down", () =>
    Effect.gen(function*() {
      server.use(http.get("https://momo.example.com/*", () => new HttpResponse(null, { status: 503 })))
      const layer = yield* withServices([])

      const error = yield* code(Endpoints.check({ nft, url: "https://momo.example.com/mcp" })).pipe(
        Effect.provide(layer)
      )

      assert.strictEqual(error, "FILE_UNAVAILABLE")
    }))
})
