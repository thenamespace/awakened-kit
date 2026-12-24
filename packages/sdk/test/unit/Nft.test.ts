import { InputError, Nft } from "@awakened-fun/sdk"
import { Nft as EffectNft } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Result } from "effect"
import { maxUint256 } from "viem"

const kitty = { chainId: 1, address: "0x06012c8cf97bead5deae237070f9587f8e7a266d", tokenId: 92044n }
const checked = { ...kitty, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d" } as const

describe("Nft.make", () => {
  it("returns the address with its checksum", () => {
    assert.deepStrictEqual(Nft.make(kitty), checked)
  })

  it("accepts the first and the last possible token ID", () => {
    assert.strictEqual(Nft.make({ ...kitty, tokenId: 0n }).tokenId, 0n)
    assert.strictEqual(Nft.make({ ...kitty, tokenId: maxUint256 }).tokenId, maxUint256)
  })

  it.each(
    [
      { field: "chainId", input: 0 },
      { field: "chainId", input: 1.5 },
      { field: "address", input: "vitalik.eth" },
      // The checksum of a mixed-case address has to match.
      { field: "address", input: "0x06012C8cf97BEaD5deAe237070F9587f8E7A266d" },
      { field: "tokenId", input: -1n },
      { field: "tokenId", input: maxUint256 + 1n }
    ] as const
  )("names the $field it refuses", ({ field, input }) => {
    assert.deepStrictEqual(
      EffectNft.make({ ...kitty, [field]: input }),
      Result.fail(
        new InputError.InputError({ reason: new InputError.InvalidNft({ field, input }), operation: "Nft.make" })
      )
    )
  })

  it("throws the InputError in the Promise API", () => {
    assert.throws(() => Nft.make({ ...kitty, chainId: 0 }), InputError.InputError)
  })
})

describe("Nft.parse", () => {
  it.each([
    { title: "a URL's parameters", input: { chainId: "1", address: kitty.address, tokenId: "92044", tab: "bids" } },
    { title: "JSON", input: { chainId: 1, address: kitty.address, tokenId: 92044 } },
    { title: "an NFT", input: kitty }
  ])("reads $title", ({ input }) => {
    assert.deepStrictEqual(Nft.parse(input), checked)
  })

  it("keeps every digit of a token ID", () => {
    assert.strictEqual(Nft.parse({ ...kitty, tokenId: String(maxUint256) }).tokenId, maxUint256)
  })

  it.each(
    [
      // JavaScript reads each of these as a number.
      { field: "tokenId", input: "" },
      { field: "tokenId", input: " 7" },
      { field: "tokenId", input: "0x7" },
      { field: "tokenId", input: true },
      // The digits past 2^53 are already wrong.
      { field: "tokenId", input: 2 ** 53 },
      { field: "tokenId", input: "-1" },
      { field: "chainId", input: "1e3" },
      { field: "chainId", input: undefined },
      { field: "address", input: ["0x06012c8cf97bead5deae237070f9587f8e7a266d"] }
    ] as const
  )("refuses the $field $input", ({ field, input }) => {
    const parsed = EffectNft.parse({ ...kitty, [field]: input })

    assert.deepInclude(Result.isFailure(parsed) && parsed.failure.reason, { _tag: "InvalidNft", field, input })
  })

  it("refuses JSON that is no object", () => {
    assert.throws(() => Nft.parse(null), InputError.InputError)
  })
})
