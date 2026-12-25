import { assert, describe, it } from "@effect/vitest"

import { holdingsOf } from "../../src/holdings.ts"

const usd = (value: string) => [{ currency: "usd", value }]
const token = (symbol: string, decimals: number | null) => ({ name: symbol, symbol, decimals, logo: null })

describe("holdingsOf", () => {
  it("lists what is there by its worth, and what has no price last", () => {
    const held = holdingsOf([
      { tokenAddress: "0x01", tokenBalance: "0x0", tokenMetadata: token("SOLD", 18), tokenPrices: usd("9") },
      // A token can call itself anything. Without a price it must not look like money.
      { tokenAddress: "0x02", tokenBalance: "0xde0b6b3a7640000", tokenMetadata: token("ETH", 18), tokenPrices: [] },
      { tokenAddress: "0x03", tokenBalance: "0x989680", tokenMetadata: token("USDC", 6), tokenPrices: usd("1") },
      { tokenAddress: null, tokenBalance: "0x6f05b59d3b20000", tokenMetadata: null, tokenPrices: usd("3000") }
    ])

    assert.deepStrictEqual(
      held.map(({ address, amount, symbol, usd }) => [address, symbol, amount, usd]),
      [
        [null, "ETH", "500000000000000000", 1500],
        ["0x03", "USDC", "10000000", 10],
        ["0x02", "ETH", "1000000000000000000", null]
      ]
    )
  })
})
