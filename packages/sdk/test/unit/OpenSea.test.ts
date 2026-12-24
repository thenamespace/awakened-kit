import * as OpenSea from "@awakened-fun/sdk/effect/OpenSea"
import * as PromiseOpenSea from "@awakened-fun/sdk/OpenSea"
import type { Listing } from "@awakened-fun/sdk/Sale"
import { afterAll, afterEach, assert, beforeAll, describe, it } from "@effect/vitest"
import { Effect, Fiber, Queue } from "effect"
import { TestClock } from "effect/testing"
import { delay, http, HttpResponse, type JsonBodyType } from "msw"
import { setupServer } from "msw/node"
import { zeroAddress, zeroHash } from "viem"

const nft = { chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const
const robinhoodNft = { ...nft, chainId: 4663 } as const
const seaport = "0x0000000000000068F116a894984e2DB1123eB395"
const seller = "0x00000000000000000000000000000000000000AA"
const buyer = "0x00000000000000000000000000000000000000bb"
const [openSeaFee, creator] = [
  "0x00000000000000000000000000000000000000f1",
  "0x00000000000000000000000000000000000000F2"
] as const
const conduitKey = "0x0000007b02230091a7ed01230072f7006a004d60a8d4e71d599b8104250f0000"
const signature = "0x51"

const api = "https://api.opensea.io/api/v2"
const paths = {
  collection: `${api}/chain/ethereum/contract/${nft.address}/nfts/2222/collection`,
  best: `${api}/listings/collection/apes/nfts/2222/best`,
  publish: `${api}/orders/ethereum/seaport/listings`,
  fulfil: `${api}/listings/fulfillment_data`
}
const notFound = { errors: ["there is none"], codes: ["NOT_FOUND"] }

const server = setupServer()
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

const answer = (path: string, body: JsonBodyType, init?: { readonly status: number }) =>
  http.all(path, () => HttpResponse.json(body, init))

const collection = { collection: "apes", fees: [{ fee: 1, recipient: openSeaFee.toLowerCase(), required: true }] }

const money = { itemType: 0, token: zeroAddress, identifierOrCriteria: 0n, startAmount: 5n, endAmount: 5n } as const
const listing: Listing = {
  nft,
  hash: `0x${"ab".repeat(32)}`,
  seller,
  price: 5n,
  currency: null,
  fees: [],
  expires: new Date(9000),
  order: {
    offerer: seller,
    zone: zeroAddress,
    offer: [{ itemType: 2, token: nft.address, identifierOrCriteria: 2222n, startAmount: 1n, endAmount: 1n }],
    consideration: [{ ...money, recipient: seller }],
    orderType: 0,
    startTime: 7n,
    endTime: 9n,
    zoneHash: zeroHash,
    salt: 255n,
    conduitKey,
    counter: 3n
  }
}
// The same order as OpenSea writes it.
const parameters = {
  offerer: seller,
  zone: zeroAddress,
  offer: [{ itemType: 2, token: nft.address, identifierOrCriteria: "2222", startAmount: "1", endAmount: "1" }],
  consideration: [{
    itemType: 0,
    token: zeroAddress,
    identifierOrCriteria: "0",
    startAmount: "5",
    endAmount: "5",
    recipient: seller
  }],
  orderType: 0,
  startTime: "7",
  endTime: "9",
  zoneHash: zeroHash,
  salt: "255",
  conduitKey,
  counter: "3",
  totalOriginalConsiderationItems: 1
}
const best = (changes: object = {}) => ({
  protocol_address: seaport.toLowerCase(),
  protocol_data: { parameters: { ...parameters, salt: "0xff" }, signature: null },
  ...changes
})

const orders = OpenSea.make({ apiKey: "key-1" })
const failure = <A, E extends { readonly reason: unknown }, R>(effect: Effect.Effect<A, E, R>) =>
  Effect.map(Effect.flip(effect), ({ reason }) => reason as E["reason"])

describe("OpenSea", () => {
  it.effect("reads the order of the best listing, with the app's key", () =>
    Effect.gen(function*() {
      const seen: Array<readonly [string, string | null]> = []
      server.use(
        answer(paths.collection, collection),
        http.get(paths.best, ({ request }) => {
          seen.push([new URL(request.url).search, request.headers.get("x-api-key")])

          return HttpResponse.json(best())
        })
      )

      const found = yield* orders.find(nft)

      assert.deepStrictEqual(found, listing.order)
      assert.deepStrictEqual(seen, [[`?contract_address=${nft.address}`, "key-1"]])
    }))

  it.effect("finds nothing only when OpenSea says so, or the order is for another Seaport", () =>
    Effect.gen(function*() {
      server.use(answer(paths.collection, notFound, { status: 404 }))
      const unknown = yield* orders.find(nft)
      server.use(answer(paths.collection, collection), answer(paths.best, notFound, { status: 404 }))
      const unlisted = yield* orders.find(nft)
      server.use(answer(paths.best, best({ protocol_address: buyer })))
      const otherSeaport = yield* orders.find(nft)
      server.use(answer(paths.best, { errors: ["Path does not exist"], codes: ["PATH_NOT_FOUND"] }, { status: 404 }))
      const wrongUrl = yield* failure(orders.find(nft))
      server.use(answer(paths.best, best({ protocol_data: { parameters: { ...parameters, salt: "many" } } })))
      const unreadable = yield* failure(orders.find(nft))

      assert.deepStrictEqual([unknown, unlisted, otherSeaport], [null, null, null])
      assert.deepInclude(wrongUrl, {
        code: "MARKET_FAILED",
        method: "find",
        status: 404,
        detail: "Path does not exist"
      })
      assert.deepInclude(unreadable, { code: "MARKET_FAILED", method: "find" })
    }))

  it.effect("charges the fees OpenSea requires, and the creators' when asked to", () =>
    Effect.gen(function*() {
      const fees = [...collection.fees, { fee: 0.55, recipient: creator, required: false }]
      server.use(
        answer(paths.collection, { ...collection, fees }),
        answer(`${api}/chain/robinhood/contract/${nft.address}/nfts/2222/collection`, {
          ...collection,
          required_zone: buyer
        })
      )

      const required = yield* orders.getTerms({ nft, currency: null })
      const all = yield* OpenSea.make({ creatorFees: true }).getTerms({ nft, currency: null })
      const robinhood = yield* orders.getTerms({ nft: robinhoodNft, currency: null })
      const sepolia = yield* failure(orders.getTerms({ nft: { ...nft, chainId: 11155111 }, currency: null }))

      const openSea = { recipient: openSeaFee, basisPoints: 100 }
      assert.deepStrictEqual(required, { fees: [openSea], conduitKey, zone: undefined })
      assert.deepStrictEqual(all.fees, [openSea, { recipient: creator, basisPoints: 55 }])
      assert.deepStrictEqual(robinhood, {
        fees: [openSea],
        conduitKey: "0x61159fefdfada89302ed55f8b9e89e2d67d8258712b3a3f89aa88525877f1d5e",
        zone: buyer
      })
      assert.strictEqual(sepolia._tag, "MarketFailed")
    }))

  it.effect("publishes the signed order once, and passes on why OpenSea refuses it", () =>
    Effect.gen(function*() {
      const bodies: Array<unknown> = []
      const refuseWith = (status: number) =>
        http.post(paths.publish, async ({ request }) => {
          bodies.push(await request.json())

          return HttpResponse.json({ errors: ["too cheap", "too short"], codes: [] }, { status })
        })
      server.use(refuseWith(503))
      const down = yield* failure(orders.publish({ listing, signature }))
      server.use(refuseWith(400))
      const refused = yield* failure(orders.publish({ listing, signature }))
      server.use(answer(paths.publish, {}))
      yield* orders.publish({ listing, signature })

      assert.deepInclude(down, { method: "publish", status: 503, isRetryable: true })
      assert.deepInclude(refused, { status: 400, isRetryable: false, detail: "too cheap; too short" })
      const body = { parameters, protocol_address: seaport, signature }
      assert.deepStrictEqual(bodies, [body, body])
    }))

  it.effect("gets the signature of a listing for its buyer, and what a zone wants to see", () =>
    Effect.gen(function*() {
      const bodies: Array<unknown> = []
      const fulfilWith = (input_data: JsonBodyType) =>
        http.post(paths.fulfil, async ({ request }) => {
          bodies.push(await request.json())

          return HttpResponse.json({ fulfillment_data: { orders: [{ signature }], transaction: { input_data } } })
        })
      server.use(fulfilWith({ parameters: {} }))
      const open = yield* orders.getSignature({ listing, buyer })
      server.use(fulfilWith({ advancedOrder: { extraData: "0xee" } }))
      const restricted = yield* orders.getSignature({ listing, buyer })

      assert.deepStrictEqual([open, restricted], [{ signature, extraData: undefined }, {
        signature,
        extraData: "0xee"
      }])
      assert.deepStrictEqual(bodies[0], {
        listing: { hash: listing.hash, chain: "ethereum", protocol_address: seaport },
        fulfiller: { address: buyer }
      })
    }))

  it.effect("asks again when OpenSea is busy, and gives up when it does not answer", () =>
    Effect.gen(function*() {
      server.use(
        http.get(
          paths.collection,
          () => HttpResponse.json(null, { status: 429, headers: { "retry-after": "0" } }),
          { once: true }
        ),
        answer(paths.collection, collection)
      )
      const busy = yield* orders.getTerms({ nft, currency: null })
      const received = yield* Queue.unbounded<void>()
      server.use(http.get(paths.collection, () => {
        Queue.offerUnsafe(received, undefined)

        return delay("infinite")
      }))
      const silent = yield* failure(OpenSea.make({ timeout: 1000, retryCount: 0 }).getTerms({ nft, currency: null }))
        .pipe(Effect.forkChild)
      yield* Queue.take(received)
      yield* TestClock.adjust("1 second")

      assert.strictEqual(busy.fees.length, 1)
      assert.deepInclude(yield* Fiber.join(silent), { method: "getTerms", status: undefined, isRetryable: true })
    }))

  it.effect("never repeats a key in an error", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(OpenSea.make({ apiKey: "secret\nkey" }).find(nft))

      assert.notInclude(JSON.stringify(error) + String(error.cause.cause) + error.message, "secret")
      assert.strictEqual(error.code, "MARKET_FAILED")
    }))

  it.effect("sends the key to no other server, also when it is redirected there", () =>
    Effect.gen(function*() {
      const keys: Array<string | null> = []
      server.use(
        http.get(paths.collection, () => HttpResponse.redirect("https://elsewhere.example/", 307)),
        http.get("https://elsewhere.example/", ({ request }) => {
          keys.push(request.headers.get("x-api-key"))

          return HttpResponse.json(collection)
        })
      )

      const refused = yield* failure(orders.getTerms({ nft, currency: null }))

      assert.deepInclude(refused, { code: "MARKET_FAILED", status: 307 })
      assert.deepStrictEqual(keys, [])
    }))

  it.effect("reaches a proxy without a key, and stops when the caller does", () =>
    Effect.gen(function*() {
      const headers: Array<readonly [string | null, string | null]> = []
      server.use(
        http.get(
          "https://proxy.example/opensea/api/v2/chain/ethereum/contract/:a/nfts/:id/collection",
          ({ request }) => {
            headers.push([request.headers.get("x-api-key"), request.headers.get("x-proxy")])

            return HttpResponse.json(collection)
          }
        )
      )
      const proxied = PromiseOpenSea.make({ url: "https://proxy.example/opensea/", headers: { "x-proxy": "1" } })
      const reason = new Error("the page is closed")

      const terms = yield* Effect.promise(() =>
        proxied.getTerms({ nft, currency: null }, { signal: new AbortController().signal })
      )
      const aborted = yield* Effect.promise(() =>
        proxied.find(nft, { signal: AbortSignal.abort(reason) }).catch((error) => error)
      )

      assert.deepStrictEqual([terms.fees.length, headers, aborted], [1, [[null, "1"]], reason])
    }))
})
