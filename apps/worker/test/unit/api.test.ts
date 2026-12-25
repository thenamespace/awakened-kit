import { afterAll, afterEach, assert, beforeAll, describe, it } from "@effect/vitest"
import { Effect, Layer, Redacted } from "effect"
import { http, HttpResponse } from "msw"
import { setupServer } from "msw/node"
import {
  decodeFunctionData,
  encodeFunctionResult,
  type Hex,
  isAddressEqual,
  multicall3Abi,
  numberToHex,
  parseAbi
} from "viem"

import { Visitors } from "../../src/api/Visitors.ts"
import { makeApp } from "../../src/app.ts"
import { DisplayCache, type Entry } from "../../src/display/DisplayCache.ts"
import { Settings } from "../../src/Settings.ts"

const wallet = "0x00000000000000000000000000000000000000AA"
const nft = "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D"
const placeholder = "ipfs://bafyold/unrevealed.json"
const revealed = "ipfs://bafynew/7"

const abi = parseAbi([
  "function name() view returns (string)",
  "function supportsInterface(bytes4 id) view returns (bool)",
  "function symbol() view returns (string)",
  "function tokenURI(uint256 id) view returns (string)"
])

// The chain as the API sees it: one contract, whose token URI a test sets.
const answerCall = (to: Hex, data: Hex, tokenUri: string): Hex => {
  if (!isAddressEqual(to, nft)) {
    const { args } = decodeFunctionData({ abi: multicall3Abi, data })
    const calls = args[0] as ReadonlyArray<{ readonly target: Hex; readonly callData: Hex }>

    return encodeFunctionResult({
      abi: multicall3Abi,
      functionName: "aggregate3",
      result: calls.map(({ callData, target }) => ({
        success: true,
        returnData: answerCall(target, callData, tokenUri)
      }))
    })
  }
  const { args, functionName } = decodeFunctionData({ abi, data })
  if (functionName === "supportsInterface") {
    return encodeFunctionResult({ abi, functionName, result: args[0] === "0x80ac58cd" })
  }

  return encodeFunctionResult({ abi, functionName, result: functionName === "tokenURI" ? tokenUri : "Apes" })
}

interface Call {
  readonly id: number
  readonly method: string
  readonly params: readonly [{ readonly to: Hex; readonly data: Hex }]
}

const chain = (tokenUri: string) =>
  http.post("https://eth-mainnet.g.alchemy.com/v2/alchemy-key", async ({ request }) => {
    const body = await request.json() as Call | ReadonlyArray<Call>
    const answer = ({ id, method, params }: Call) => ({
      jsonrpc: "2.0",
      id,
      result: method === "eth_call" ? answerCall(params[0].to, params[0].data, tokenUri) : numberToHex(1)
    })

    return HttpResponse.json(Array.isArray(body) ? body.map(answer) : answer(body as Call))
  })

const alchemyLists = (name: string, tokenUri: string) =>
  http.get("https://eth-mainnet.g.alchemy.com/nft/v3/alchemy-key/getNFTsForOwner", () =>
    HttpResponse.json({
      ownedNfts: [{
        contract: { address: nft, name: "Apes", isSpam: false },
        tokenId: "7",
        tokenType: "ERC721",
        tokenUri,
        name,
        image: { cachedUrl: `https://alchemy.example/${encodeURIComponent(name)}.png` }
      }]
    }))

const alchemyKnowsNothing = http.post(
  "https://eth-mainnet.g.alchemy.com/nft/v3/alchemy-key/getNFTMetadataBatch",
  () => HttpResponse.json({ nfts: [] })
)

const openSea = "https://api.opensea.io/api/v2/nfts/batch"

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const nobodyIsAwake = http.get("https://adapterscan.com/api/*", () => HttpResponse.json({ items: [], total: 0 }))

const start = ({ isAdmitted = true, openSeaKey = null }: {
  readonly isAdmitted?: boolean
  readonly openSeaKey?: string | null
} = {}) => {
  const kept = new Map<string, Entry>()
  const app = makeApp(Layer.mergeAll(
    Layer.succeed(DisplayCache, {
      read: (keys) => Effect.sync(() => new Map([...kept].filter(([key]) => keys.includes(key)))),
      write: (entries) => Effect.sync(() => entries.forEach(({ entry, key }) => kept.set(key, entry)))
    }),
    Layer.succeed(Visitors, { admit: () => Effect.succeed(isAdmitted) }),
    Layer.succeed(Settings, {
      alchemyKey: Redacted.make("alchemy-key"),
      openSeaKey: openSeaKey === null ? null : Redacted.make(openSeaKey),
      ipfsGateway: "https://ipfs.example"
    })
  ))

  return (path: string) =>
    Effect.promise(async () => {
      const response = await app(new Request(`https://api.example${path}`))

      return {
        status: response.status,
        cacheControl: response.headers.get("cache-control"),
        body: await response.json()
      }
    })
}

const sleeping = `/v1/sleeping/${wallet}?chainId=1`
const shown = { image: "https://seadn.example/7.png", name: "Ape #7", isUnrevealed: false }

describe("how an NFT looks", () => {
  it.effect("is read from the contract's own link when every provider is behind a reveal or down", () =>
    Effect.gen(function*() {
      server.use(
        nobodyIsAwake,
        chain(revealed),
        alchemyLists("Unrevealed ape", placeholder),
        alchemyKnowsNothing,
        http.post(openSea, () => HttpResponse.json({}, { status: 500 })),
        http.get(
          "https://ipfs.example/ipfs/bafynew/7",
          () => HttpResponse.json({ name: "Ape #7", image: "ipfs://bafypicture" })
        )
      )
      const { body } = yield* start({ openSeaKey: "opensea-key" })(sleeping)

      assert.deepInclude(body.items[0].display, {
        name: "Ape #7",
        image: "https://ipfs.example/ipfs/bafypicture",
        isUnrevealed: false
      })
    }))

  it.effect("is asked for once, and again as soon as the contract has another link", () =>
    Effect.gen(function*() {
      let asked = 0
      const get = start({ openSeaKey: "opensea-key" })
      server.use(
        nobodyIsAwake,
        chain(placeholder),
        // Alchemy never saw the link the contract has now, so OpenSea is asked.
        alchemyLists("Ape", "ipfs://bafyolder/hidden.json"),
        http.post(openSea, () => {
          asked += 1

          return HttpResponse.json({
            nfts: [{
              identifier: "7",
              contract: nft.toLowerCase(),
              name: asked === 1 ? "Unrevealed ape" : shown.name,
              image_url: asked === 1 ? "https://seadn.example/box.png" : shown.image,
              metadata_url: `https://ipfs2.seadn.io/ipfs/${asked === 1 ? "bafyold/unrevealed.json" : "bafynew/7"}`
            }]
          })
        })
      )
      const before = yield* get(sleeping)
      yield* get(sleeping)
      assert.deepInclude(before.body.items[0].display, { name: "Unrevealed ape", isUnrevealed: true })
      assert.strictEqual(asked, 1)

      server.use(chain(revealed))
      const after = yield* get(sleeping)
      assert.deepInclude(after.body.items[0].display, shown)
    }))
})

describe("what a cache in front may keep", () => {
  it.effect("is an answer, for a minute", () =>
    Effect.gen(function*() {
      server.use(nobodyIsAwake, chain(revealed), alchemyLists("Ape #7", revealed))
      const { cacheControl, status } = yield* start()(sleeping)

      assert.deepStrictEqual([status, cacheControl], [200, "public, max-age=60, stale-while-revalidate=300"])
    }))

  it.effect.each([
    { why: "a bad address", path: "/v1/portfolio/nope", status: 400 },
    // Each position is a request to a provider, so a visitor must not choose how many.
    { why: "a cursor with one chain twice", path: `/v1/sleeping/${wallet}?cursor=[[1,null],[1,null]]`, status: 400 },
    { why: "too many requests", path: sleeping, status: 429, isAdmitted: false },
    { why: "a provider that is down", path: sleeping, status: 502 },
    { why: "no OpenSea key", path: `/v1/portfolio/${wallet}/value`, status: 501 }
  ])("is not a failure: $why", ({ isAdmitted, path, status }) =>
    Effect.gen(function*() {
      server.use(
        nobodyIsAwake,
        http.get("https://eth-mainnet.g.alchemy.com/*", () => HttpResponse.json({}, { status: 503 }))
      )
      const answer = yield* start({ isAdmitted: isAdmitted ?? true })(path)

      assert.deepStrictEqual([answer.status, answer.cacheControl], [status, "no-store"])
    }))
})
