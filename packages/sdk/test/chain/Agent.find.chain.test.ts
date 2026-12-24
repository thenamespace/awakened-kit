import { AdapterScan, Agent as PromiseAgent, type AwakenedError, Indexer } from "@awakened-fun/sdk"
import { Agent, Awakened, Identity, Write } from "@awakened-fun/sdk/effect"
import { afterAll, afterEach, assert, beforeAll } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect, Stream } from "effect"
import { http, HttpResponse, type JsonBodyType, passthrough } from "msw"
import { setupServer } from "msw/node"

import { awakenedKitty, nft as ape, twiceRegisteredName } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { holdNft, nodeBehind, spender, withWallet } from "./clients.test-utils.ts"

const kitty = { chainId: 1, ...awakenedKitty } as const
const indexer = AdapterScan.make()

const server = setupServer(
  // The chains the test runs on.
  http.all("http://127.0.0.1:*/*", () => passthrough())
)
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const row = (token: { readonly address: string; readonly tokenId: bigint }, agentIds: ReadonlyArray<string>) => ({
  chain: "mainnet",
  boundAddress: token.address.toLowerCase(),
  tokenId: `${token.tokenId}`,
  agentIds,
  card: { name: "CryptoKitties #92044", agentName: "Pinky", description: "A kitty.", image: "/pic/pinky.webp" }
})

// Adapterscan with these agents, one page of `limit` after the other.
const adapterScan = (rows: ReadonlyArray<JsonBodyType>) => {
  const requests: Array<string> = []
  server.use(
    http.get("https://adapterscan.com/api/identities", ({ request }) => {
      const { search, searchParams } = new URL(request.url)
      requests.push(search)
      const offset = Number(searchParams.get("offset"))
      const limit = Number(searchParams.get("limit"))

      return HttpResponse.json({ items: rows.slice(offset, offset + limit), total: rows.length, offset, limit })
    })
  )

  return requests
}

const code = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.code)

DevnetTest.layer(Local, { isolate: true })("Agent.find", (it) => {
  it.effect("answers with what the chain says about each agent, and leaves out what it denies", () =>
    Effect.gen(function*() {
      const requests = adapterScan([row(ape, ["57013"]), row(awakenedKitty, ["57013"])])
      const { account, layer } = yield* withWallet({}, { indexer })
      yield* holdNft(account.address, awakenedKitty)

      const page = yield* Agent.find({ text: " pinky ", holder: account.address }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(page, {
        items: [{
          nft: kitty,
          standard: "erc721",
          holder: account.address,
          agentId: 57013n,
          ubid: "0x81857ade3fe8c82429a4a1a4aab4c904939d3d625760a96be453c726e888c21f",
          fileUrl: "https://awakened.fun/agents/21d28574d6264f1f/registration.json",
          profile: { name: "Pinky", description: "A kitty.", image: "https://adapterscan.com/pic/pinky.webp" }
        }],
        cursor: null
      })
      assert.deepStrictEqual(requests, [
        `?chain=mainnet%2Cbase&registration=registered&limit=50&offset=0&holder=${account.address}&q=pinky`
      ])
    }))

  // Anybody can make a collection, and one page has the agents of many.
  it.effect("leaves out an NFT whose contract never answers, and keeps the rest of the page", () =>
    Effect.gen(function*() {
      const { account, ethereum, layer, options } = yield* withWallet()
      yield* holdNft(account.address)
      const register = Write.send(Identity.register({ nft: { chainId: 1, ...ape }, fileUrl: "" }))
      const { value: { agentId } } = yield* register.pipe(Effect.provide(layer))
      adapterScan([row(ape, [`${agentId}`]), row(awakenedKitty, ["57013"])])
      const stuck = Awakened.layer({
        ...options,
        indexer,
        transports: nodeBehind(ethereum, ({ method, params }) => {
          if (method === "eth_call" && params[0].data.includes(ape.address.slice(2).toLowerCase())) {
            throw Object.assign(new Error("execution aborted (timeout = 5s)"), { code: -32000 })
          }
        })
      })

      const page = yield* Agent.find({ text: "pinky" }).pipe(Effect.provide(stuck))

      assert.deepStrictEqual(page.items.map(({ agentId }) => agentId), [57013n])
    }))

  it.effect("stops when an indexer names the same page again", () =>
    Effect.gen(function*() {
      const looping = Indexer.make({
        id: "looping",
        search: () => Effect.succeed({ items: [{ nft: kitty, agentId: 57013n, profile: null }], cursor: "again" })
      })
      const { layer } = yield* withWallet({}, { indexer: looping })

      const found = yield* Agent.findAll({ text: "pinky" }).pipe(
        Stream.take(5),
        Stream.runCollect,
        Effect.provide(layer)
      )

      assert.deepStrictEqual(found.map(({ agentId }) => agentId), [57013n, 57013n])
    }))

  it.effect("leaves out an NFT the account does not hold any more, of a token with one holder or many", () =>
    Effect.gen(function*() {
      adapterScan([row(twiceRegisteredName, ["55641", "55642"]), row(awakenedKitty, ["57013"])])
      const { account, layer } = yield* withWallet({}, { indexer })
      yield* holdNft(account.address, awakenedKitty)
      yield* holdNft(account.address, twiceRegisteredName)
      const held = Agent.find({ holder: account.address }).pipe(
        Effect.map(({ items }) => items.map(({ agentId, holder, standard }) => [agentId, standard, holder])),
        Effect.provide(layer)
      )

      const before = yield* held
      yield* holdNft(spender, awakenedKitty)
      yield* holdNft(spender, twiceRegisteredName)

      assert.deepStrictEqual(before, [[55642n, "erc1155", null], [57013n, "erc721", account.address]])
      assert.deepStrictEqual(yield* held, [])
    }))

  it.effect("goes through every page of a collection on the collection's chain", () =>
    Effect.gen(function*() {
      const requests = adapterScan([
        row(awakenedKitty, ["57013"]),
        row({ ...awakenedKitty, tokenId: 5n }, ["57013"]),
        row(awakenedKitty, ["57013"])
      ])
      const { layer } = yield* withWallet({}, { indexer })
      const awakened = yield* Awakened.Awakened.pipe(Effect.provide(layer))
      const options = { collection: { chainId: 1, address: awakenedKitty.address }, limit: 1 }

      const streamed = yield* Agent.findAll(options).pipe(Stream.runCollect, Effect.provide(layer))
      const iterated = yield* Stream.runCollect(
        Stream.fromAsyncIterable(PromiseAgent.findAll(awakened, options), (error) => error)
      )

      assert.deepStrictEqual(streamed.map(({ nft }) => nft), [kitty, kitty])
      assert.deepStrictEqual(iterated, streamed)
      const search = `?chain=mainnet&registration=registered&limit=1&offset=`
      const bound = `&bound=${awakenedKitty.address}`
      assert.deepStrictEqual(requests.slice(0, 3), [`${search}0${bound}`, `${search}1${bound}`, `${search}2${bound}`])
      assert.strictEqual(requests.length, 6)
    }))

  it.effect("finds the NFT of an agent ID without an indexer, and nothing for an ID that has none", () =>
    Effect.gen(function*() {
      adapterScan([])
      const { layer } = yield* withWallet({}, { indexer: null })

      const [found, none] = yield* Effect.all([
        Agent.find({ chainId: 1, agentId: 57013n }),
        Agent.find({ chainId: 1, agentId: 10n ** 30n })
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(found.items.map(({ nft, profile }) => [nft, profile]), [[kitty, null]])
      assert.deepStrictEqual(none, { items: [], cursor: null })
    }))

  it.effect("fails when a chain cannot confirm what the indexer found", () =>
    Effect.gen(function*() {
      adapterScan([{ ...row(awakenedKitty, ["57013"]), chain: "base" }])
      const { layer } = yield* withWallet({}, { indexer })

      // No adapter is on the local copy of Base.
      const error = yield* code(Agent.find({ text: "pinky" })).pipe(Effect.provide(layer))

      assert.strictEqual(error, "CONTRACT_NOT_DEPLOYED")
    }))
})
