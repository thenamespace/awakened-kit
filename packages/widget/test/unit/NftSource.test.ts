import { Awakened } from "@awakened-fun/sdk"
import { NftSource, type NftSourceError } from "@awakened-fun/widget"
import { list } from "@awakened-fun/widget/internal/nftSource/list"
import { afterAll, afterEach, assert, beforeAll, describe, it } from "@effect/vitest"
import { Effect, Fiber, Queue } from "effect"
import { TestClock } from "effect/testing"
import { http, HttpResponse, type JsonBodyType } from "msw"
import { setupServer } from "msw/node"
import { http as rpc } from "viem"
import { base, mainnet, sepolia } from "viem/chains"

const owner = "0x00000000000000000000000000000000000000AA"
const apes = "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D"
const breakers = "0x0bEed7099AF7514cCEDF642CfEA435731176Fb02"

// Nothing here reads a chain.
const awakened = Awakened.make({ chain: mainnet, transports: { [mainnet.id]: rpc("http://127.0.0.1:9") } })

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const requestsTo = (url: string, ...answers: ReadonlyArray<JsonBodyType>) => {
  const requests: Array<URL> = []
  server.use(http.get(url, ({ request }) => HttpResponse.json(answers[requests.push(new URL(request.url)) - 1])))

  return requests
}

// `tokenUri` keeps the widget from reading the chain for it.
const ape = (tokenId: string, chainId = 1) => ({ chainId, address: apes, tokenId, tokenUri: "https://example.com" })
const idsOf = ({ items }: NftSource.list.Page) => items.map(({ tokenId }) => tokenId)
const failureOf = (promise: Promise<unknown>) =>
  Effect.flip(Effect.tryPromise({ try: () => promise, catch: (error) => error as NftSourceError.NftSourceError }))

describe("NftSource.list", () => {
  it.effect("shows the chains that work, and tries the one that failed again from its cursor", () =>
    Effect.gen(function*() {
      const asked: Array<number> = []
      const source = NftSource.fromPromise({
        id: "test",
        list: ({ chainId }) => {
          asked.push(chainId)

          return chainId === base.id && asked.length < 3
            ? Promise.reject(new Error("down"))
            : Promise.resolve({ items: [ape("7", chainId)] })
        }
      })

      const page = yield* Effect.promise(() => NftSource.list(awakened, { owner, source, chains: [1, base.id] }))
      const [failure] = page.failures
      const again = yield* Effect.promise(() => NftSource.list(awakened, { owner, source, cursor: failure?.cursor }))

      assert.deepStrictEqual([idsOf(page), page.failures.length], [[7n], 1])
      assert.deepStrictEqual([failure?.chainId, failure?.error.code], [base.id, "SOURCE_UNAVAILABLE"])
      assert.deepStrictEqual(again.items.map(({ chainId }) => chainId), [base.id])
      assert.deepStrictEqual(asked, [1, base.id, base.id])
    }))

  it.effect("leaves out what the site does not allow, spam and doubles, when the source did not", () =>
    Effect.gen(function*() {
      const source = NftSource.fromPromise({
        id: "test",
        list: () =>
          Promise.resolve({
            items: [
              ape("1"),
              ape("1"),
              { ...ape("2"), isSpam: true },
              { ...ape("3"), address: breakers },
              ape("4", base.id),
              ape("5")
            ]
          })
      })
      const collections = [{ chainId: 1, address: apes }] as const

      const page = yield* Effect.promise(() =>
        NftSource.list(awakened, { owner, source, collections, filter: ({ tokenId }) => tokenId !== 5n })
      )

      assert.deepStrictEqual(idsOf(page), [1n])
    }))

  it.effect("reads on past pages the filter empties, and goes on from the cursor", () =>
    Effect.gen(function*() {
      const source = NftSource.fromPromise({
        id: "test",
        list: ({ cursor = "1" }) =>
          Promise.resolve({ items: [ape(cursor)], cursor: cursor === "4" ? null : `${Number(cursor) + 1}` })
      })
      const options = {
        owner,
        source,
        chains: [1],
        filter: ({ tokenId }: { readonly tokenId: bigint }) => tokenId % 2n === 0n
      } as const

      const first = yield* Effect.promise(() => NftSource.list(awakened, options))
      const second = yield* Effect.promise(() =>
        NftSource.list(awakened, { ...options, cursor: first.cursor ?? undefined })
      )

      assert.deepStrictEqual([idsOf(first), idsOf(second), second.cursor], [[2n], [4n], null])
    }))

  it.effect("asks the client's chains, and testnets only for a client of one", () =>
    Effect.gen(function*() {
      const source = NftSource.fromPromise({
        id: "test",
        list: ({ chainId }) => Promise.resolve({ items: [ape("1", chainId)] })
      })
      const chainsOf = (client: Awakened.Awakened) =>
        Effect.map(
          Effect.promise(() => NftSource.list(client, { owner, source })),
          ({ items }) => items.map(({ chainId }) => chainId)
        )

      assert.sameMembers(yield* chainsOf(awakened), [1, 8453, 4663])
      assert.deepStrictEqual(yield* chainsOf(Awakened.make({ chain: sepolia })), [sepolia.id])
    }))

  it.effect("names the field of an answer that is wrong", () =>
    Effect.gen(function*() {
      const source = NftSource.fromPromise({
        id: "my-api",
        list: () => Promise.resolve({ items: [{ ...ape("1"), tokenId: "0x1" }] })
      })

      const error = yield* failureOf(NftSource.list(awakened, { owner, source, chains: [1] }))

      assert.strictEqual(error.code, "RESPONSE_INVALID")
      assert.include(error.detail, `["items"][0]["tokenId"]`)
    }))

  it.effect("stops the source and rejects with the reason when it is aborted", () =>
    Effect.gen(function*() {
      const controller = new AbortController()
      const stopped: Array<boolean> = []
      const source = NftSource.fromPromise({
        id: "test",
        list: (_, { signal }) =>
          new Promise(() => {
            signal.addEventListener("abort", () => stopped.push(true))
            controller.abort("closed")
          })
      })

      const reason = yield* failureOf(
        NftSource.list(awakened, { owner, source, chains: [1], signal: controller.signal })
      )

      assert.deepStrictEqual([reason, stopped], ["closed", [true]])
    }))
})

// Alchemy's own example of an answer, without the fields the widget does not read.
const breaker = {
  contract: {
    address: breakers,
    name: "DuskBreakers",
    symbol: "DUSK",
    openSeaMetadata: { imageUrl: "https://i.seadn.io/breakers" },
    isSpam: null
  },
  tokenId: "28",
  tokenType: "ERC721",
  name: "DuskBreaker #28",
  description: "Breakers serve humanity.",
  image: {
    cachedUrl: "https://nft-cdn.alchemy.com/28",
    thumbnailUrl: "https://res.cloudinary.com/thumbnail/28",
    pngUrl: "https://res.cloudinary.com/png/28",
    contentType: "image/png",
    originalUrl: "ipfs://breakers/28.png"
  },
  raw: { metadata: { attributes: [{ value: "Thin", trait_type: "Eyebrows" }, { value: { odd: true } }] } },
  tokenUri: "https://api.duskbreakers.gg/metadata/duskbreakers/28",
  balance: "1"
}

describe("NftSource.alchemy", () => {
  const url = "https://eth-mainnet.g.alchemy.com/nft/v3/secret/getNFTsForOwner"
  const source = NftSource.alchemy({ apiKey: "secret" })

  it.effect("lists NFTs with their names, pictures and traits", () =>
    Effect.gen(function*() {
      const requests = requestsTo(url, { ownedNfts: [breaker], pageKey: null })

      const { items } = yield* Effect.promise(() =>
        NftSource.list(awakened, { owner, source, collections: [{ chainId: 1, address: breakers }] })
      )

      assert.deepStrictEqual(requests[0]?.searchParams.getAll("contractAddresses[]"), [breakers])
      assert.deepStrictEqual(items, [{
        chainId: 1,
        address: breakers,
        tokenId: 28n,
        standard: "erc721",
        amount: 1n,
        name: "DuskBreaker #28",
        description: "Breakers serve humanity.",
        image: {
          url: "https://res.cloudinary.com/png/28",
          thumbnailUrl: "https://res.cloudinary.com/thumbnail/28",
          originalUrl: "ipfs://breakers/28.png",
          contentType: "image/png"
        },
        traits: [{ name: "Eyebrows", value: "Thin" }],
        collection: { name: "DuskBreakers", symbol: "DUSK", imageUrl: "https://i.seadn.io/breakers" },
        tokenUri: "https://api.duskbreakers.gg/metadata/duskbreakers/28",
        isSpam: null
      }])
    }))

  it.effect("asks for 45 collections at a time", () =>
    Effect.gen(function*() {
      const requests = requestsTo(url, { ownedNfts: [], pageKey: "more" }, { ownedNfts: [] }, { ownedNfts: [] })
      const collections = Array.from(
        { length: 46 },
        (_, i) => ({ chainId: 1, address: `0x${`${i + 1}`.padStart(40, "0")}` }) as const
      )

      const page = yield* Effect.promise(() => NftSource.list(awakened, { owner, source, collections }))

      assert.deepStrictEqual(
        requests.map(({ searchParams }) => [
          searchParams.getAll("contractAddresses[]").length,
          searchParams.get("pageKey")
        ]),
        [[45, null], [45, "more"], [1, null]]
      )
      assert.strictEqual(page.cursor, null)
    }))

  it.effect("says that the key is wrong without showing it", () =>
    Effect.gen(function*() {
      server.use(http.get(url, () => HttpResponse.text("secret is not a key", { status: 401 })))

      const error = yield* failureOf(NftSource.list(awakened, { owner, source, chains: [1] }))

      assert.strictEqual(error.code, "KEY_REJECTED")
      assert.strictEqual(error.detail, "<key> is not a key")
    }))

  it.effect("goes through a proxy, and sends a request again that was rate limited", () =>
    Effect.gen(function*() {
      const attempts = yield* Queue.unbounded<string>()
      const statuses = [429, 503, 200]
      server.use(
        http.get("https://example.com/api/nfts/base-mainnet/getNFTsForOwner", ({ request }) => {
          Queue.offerUnsafe(attempts, request.url)

          return HttpResponse.json({ ownedNfts: [breaker] }, { status: statuses.shift()! })
        })
      )
      const proxied = NftSource.alchemy({ url: "https://example.com/api/nfts/" })

      const fiber = yield* Effect.forkChild(list(awakened, { owner, source: proxied, chains: [base.id] }))
      yield* Queue.take(attempts)
      yield* TestClock.adjust("250 millis")
      yield* Queue.take(attempts)
      yield* TestClock.adjust("500 millis")
      const page = yield* Fiber.join(fiber)

      assert.deepStrictEqual(idsOf(page), [28n])
    }))
})

describe("NftSource.awakened", () => {
  const url = `https://nfts.example/v1/nfts/${owner}`
  // What the Worker answers.
  const nft = {
    nft: { chainId: 1, address: breakers, tokenId: "28" },
    standard: "erc721",
    amount: "1",
    collection: "DuskBreakers",
    openSeaUrl: "https://opensea.io/item/ethereum/breakers/28",
    display: {
      name: "DuskBreaker #28",
      description: "Breakers serve humanity.",
      image: "https://nfts.example/v1/images/1/breakers/28?v=a-b&size=720",
      thumbnail: "https://nfts.example/v1/images/1/breakers/28?v=a-b&size=256",
      originalImage: "ipfs://breakers/28.png",
      tokenUri: "ipfs://breakers/28",
      traits: [{ name: "Eyebrows", value: "Thin" }],
      isUnrevealed: false
    }
  }

  it.effect("lists the allowed NFTs of a chain, with pictures to draw and the link the NFT itself names", () =>
    Effect.gen(function*() {
      const requests = requestsTo(
        url,
        { items: [nft], cursor: "[[1,\"more\"]]", failedChains: [] },
        { items: [{ ...nft, nft: { ...nft.nft, tokenId: "29" } }], cursor: null, failedChains: [] }
      )
      const options = {
        owner,
        source: NftSource.awakened({ url: "https://nfts.example/" }),
        collections: [{ chainId: 1, address: breakers }]
      } as const

      const first = yield* Effect.promise(() => NftSource.list(awakened, options))
      const second = yield* Effect.promise(() =>
        NftSource.list(awakened, { ...options, cursor: first.cursor ?? undefined })
      )

      assert.deepStrictEqual(requests.map(({ searchParams }) => Object.fromEntries(searchParams)), [
        { chainId: "1", collections: `1:${breakers}` },
        { chainId: "1", collections: `1:${breakers}`, cursor: "[[1,\"more\"]]" }
      ])
      assert.deepStrictEqual([idsOf(second), second.cursor], [[29n], null])
      assert.deepStrictEqual(first.items, [{
        chainId: 1,
        address: breakers,
        tokenId: 28n,
        standard: "erc721",
        amount: 1n,
        name: "DuskBreaker #28",
        description: "Breakers serve humanity.",
        image: {
          url: nft.display.image,
          thumbnailUrl: nft.display.thumbnail,
          originalUrl: "ipfs://breakers/28.png",
          contentType: null
        },
        traits: [{ name: "Eyebrows", value: "Thin" }],
        collection: { name: "DuskBreakers", symbol: null, imageUrl: null },
        tokenUri: "ipfs://breakers/28",
        isSpam: null
      }])
    }))
})

describe("NftSource.openSea", () => {
  const api = "https://api.opensea.io/api/v2/chain/ethereum"
  // What OpenSea answered for a Bored Ape, whose own metadata has no name.
  const nft = {
    identifier: "940",
    collection: "boredapeyachtclub",
    contract: apes.toLowerCase(),
    token_standard: "erc721",
    name: "",
    description: "",
    image_url: "https://i2c.seadn.io/940.png",
    display_image_url: "https://i2c.seadn.io/940-small.png",
    metadata_url: "https://ipfs2.seadn.io/ipfs/apes/940",
    original_image_url: "ipfs://ape940",
    traits: [{ trait_type: "Fur", value: "Black" }],
    quantity_string: "1"
  }

  it.effect("finds the collection's name on OpenSea once, and lists the NFTs in it", () =>
    Effect.gen(function*() {
      const lookups = requestsTo(`${api}/contract/${apes}`, {
        collection: "boredapeyachtclub",
        name: "Bored Ape Yacht Club"
      })
      const requests = requestsTo(
        `${api}/account/${owner}/nfts`,
        { nfts: [nft], next: "more" },
        { nfts: [{ ...nft, identifier: "941" }], next: null }
      )
      const options = {
        owner,
        source: NftSource.openSea({ apiKey: "secret" }),
        collections: [{ chainId: 1, address: apes }]
      } as const

      const first = yield* Effect.promise(() => NftSource.list(awakened, options))
      const second = yield* Effect.promise(() =>
        NftSource.list(awakened, { ...options, cursor: first.cursor ?? undefined })
      )

      assert.deepStrictEqual(
        requests.map(({ searchParams }) => [searchParams.get("collection"), searchParams.get("next")]),
        [["boredapeyachtclub", null], ["boredapeyachtclub", "more"]]
      )
      assert.strictEqual(lookups.length, 1)
      assert.deepStrictEqual([idsOf(second), second.cursor], [[941n], null])
      assert.deepStrictEqual(first.items, [{
        chainId: 1,
        address: apes,
        tokenId: 940n,
        standard: "erc721",
        amount: 1n,
        name: null,
        description: null,
        image: {
          url: "https://i2c.seadn.io/940.png",
          thumbnailUrl: "https://i2c.seadn.io/940-small.png",
          originalUrl: "ipfs://ape940",
          contentType: null
        },
        traits: [{ name: "Fur", value: "Black" }],
        collection: { name: "Bored Ape Yacht Club", symbol: null, imageUrl: null },
        tokenUri: "https://ipfs2.seadn.io/ipfs/apes/940",
        isSpam: null
      }])
    }))

  it.effect("never follows a redirect with the key", () =>
    Effect.gen(function*() {
      const reached: Array<string> = []
      server.use(
        http.get("https://api.opensea.io/*", () => HttpResponse.redirect("https://elsewhere.example.com/nfts", 302)),
        http.get("https://elsewhere.example.com/nfts", ({ request }) => {
          reached.push(request.url)

          return HttpResponse.json({ nfts: [] })
        })
      )

      const source = NftSource.openSea({ apiKey: "secret" })
      const error = yield* failureOf(NftSource.list(awakened, { owner, source, chains: [1] }))

      assert.deepStrictEqual([error.code, reached], ["REQUEST_REJECTED", []])
    }))
})
