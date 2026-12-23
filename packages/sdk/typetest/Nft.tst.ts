import type { InputError } from "@awakened-fun/sdk"
import { Nft } from "@awakened-fun/sdk"
import type { Result } from "effect"
import { describe, expect, it } from "tstyche"

describe("Nft", () => {
  it("can be written by hand", () => {
    expect<Nft.Nft>().type.toBeAssignableFrom({ chainId: 1, address: "0x00", tokenId: 1n } as const)
    expect<Nft.Nft>().type.not.toBeAssignableFrom({ chainId: 1, address: "0x00", tokenId: 1 } as const)
  })

  it("make takes any string as the address and fails with InputError", () => {
    expect(Nft.make({ chainId: 1, address: "" as string, tokenId: 1n })).type.toBe<
      Result.Result<Nft.Nft, InputError.InputError>
    >()
  })
})
