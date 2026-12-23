import { InputError, Nft } from "@awakened-fun/sdk"
import { assert, describe, it } from "@effect/vitest"
import { Result } from "effect"
import { maxUint256 } from "viem"

const kitty = { chainId: 1, address: "0x06012c8cf97bead5deae237070f9587f8e7a266d", tokenId: 92044n }

describe("Nft.make", () => {
  it("returns the address with its checksum", () => {
    assert.deepStrictEqual(
      Nft.make(kitty),
      Result.succeed({ ...kitty, address: "0x06012c8cf97BEaD5deAe237070F9587f8E7A266d" as const })
    )
  })

  it("accepts the first and the last possible token ID", () => {
    assert.isTrue(Result.isSuccess(Nft.make({ ...kitty, tokenId: 0n })))
    assert.isTrue(Result.isSuccess(Nft.make({ ...kitty, tokenId: maxUint256 })))
  })

  it("names the field it refuses", () => {
    const cases = [
      { field: "chainId", input: 0 },
      { field: "chainId", input: 1.5 },
      { field: "address", input: "vitalik.eth" },
      // The checksum of a mixed-case address has to match.
      { field: "address", input: "0x06012C8cf97BEaD5deAe237070F9587f8E7A266d" },
      { field: "tokenId", input: -1n },
      { field: "tokenId", input: maxUint256 + 1n }
    ] as const

    for (const { field, input } of cases) {
      assert.deepStrictEqual(
        Nft.make({ ...kitty, [field]: input }),
        Result.fail(
          new InputError.InputError({
            reason: new InputError.InvalidNft({ field, input }),
            operation: "Nft.make"
          })
        )
      )
    }
  })
})
