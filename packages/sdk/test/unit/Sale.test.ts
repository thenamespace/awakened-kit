import { Awakened } from "@awakened-fun/sdk"
import { getListing, type Order } from "@awakened-fun/sdk/Sale"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { zeroAddress, zeroHash } from "viem"
import { mainnet } from "viem/chains"

const nft = { chainId: 1, address: "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D", tokenId: 2222n } as const
const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"
const seller = "0x00000000000000000000000000000000000000aa"
const awakened = Awakened.make({ chain: mainnet })

const ape = { itemType: 2, token: nft.address, identifierOrCriteria: 2222n, startAmount: 1n, endAmount: 1n } as const
const money = {
  itemType: 0,
  token: zeroAddress,
  identifierOrCriteria: 0n,
  startAmount: 5n,
  endAmount: 5n,
  recipient: seller
} as const
const order: Order = {
  offerer: seller,
  zone: zeroAddress,
  offer: [ape],
  consideration: [money],
  orderType: 0,
  startTime: 0n,
  endTime: 1n,
  zoneHash: zeroHash,
  salt: 0n,
  conduitKey: zeroHash,
  counter: 0n
}

const read = (found: unknown) =>
  Effect.promise(() =>
    getListing(awakened, {
      nft,
      orders: {
        getTerms: () => Promise.reject(new Error("nobody lists here")),
        publish: () => Promise.resolve(),
        find: () => Promise.resolve(found as Order),
        getSignature: () => Promise.resolve({ signature: "0x" })
      }
    }).then(() => "found", (error) => error.code)
  )

describe("Sale.getListing", () => {
  it.effect.each<readonly [string, unknown]>([
    ["another NFT", { ...order, offer: [{ ...ape, identifierOrCriteria: 2223n }] }],
    ["an NFT of another collection", { ...order, offer: [{ ...ape, token: usdc }] }],
    ["any NFT of the collection", { ...order, offer: [{ ...ape, itemType: 4 }] }],
    ["two things", { ...order, offer: [ape, ape] }],
    ["nothing", { ...order, offer: [] }],
    ["an auction", { ...order, consideration: [{ ...money, endAmount: 1n }] }],
    ["two currencies", { ...order, consideration: [money, { ...money, itemType: 1, token: usdc }] }],
    ["a swap for another NFT", { ...order, consideration: [{ ...money, itemType: 2, token: usdc }] }],
    ["ETH named as a token", { ...order, consideration: [{ ...money, token: usdc }] }],
    ["a gift", { ...order, consideration: [] }],
    ["a price of 0", { ...order, consideration: [{ ...money, startAmount: 0n, endAmount: 0n }] }],
    ["an order a contract makes up", { ...order, orderType: 4 }],
    ["numbers as text", { ...order, salt: "nonsense" }],
    ["no order at all", { price: 5 }]
  ])("refuses %s", ([, found]) => Effect.map(read(found), (code) => assert.strictEqual(code, "ORDER_MISMATCH")))
})
