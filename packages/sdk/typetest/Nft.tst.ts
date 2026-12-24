import type { InputError } from "@awakened-fun/sdk"
import { Nft } from "@awakened-fun/sdk"
import { Nft as EffectNft } from "@awakened-fun/sdk/effect"
import type { Result } from "effect"
import { describe, expect, it } from "tstyche"

describe("Nft", () => {
  it("can be written by hand", () => {
    expect<Nft.Nft>().type.toBeAssignableFrom({ chainId: 1, address: "0x00", tokenId: 1n } as const)
    expect<Nft.Nft>().type.not.toBeAssignableFrom({ chainId: 1, address: "0x00", tokenId: 1 } as const)
  })

  it("make takes any string as the address, and says what it fails with in the Effect API only", () => {
    const options = { chainId: 1, address: "" as string, tokenId: 1n }

    expect(Nft.make(options)).type.toBe<Nft.Nft>()
    expect(EffectNft.make(options)).type.toBe<Result.Result<Nft.Nft, InputError.InputError>>()
  })
})
