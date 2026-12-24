import { X402 } from "@awakened-fun/sdk"
import { X402 as EffectX402 } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Result } from "effect"

const payTo = "0x00000000000000000000000000000000000000cc"

describe("X402.toService", () => {
  it("lists the payees as ERC-8478 does", () => {
    const service = X402.toService({
      url: "https://momo.example/answer",
      payees: [{ chainId: 4663, payTo }, { chainId: 8453, payTo }]
    })

    assert.deepStrictEqual(service, {
      name: "x402",
      endpoint: "https://momo.example/answer",
      payees: [{ network: "eip155:4663", payTo }, { network: "eip155:8453", payTo }]
    })
  })

  // An empty list says that nobody may be paid.
  it("leaves the list out when there are no payees", () => {
    assert.deepStrictEqual(X402.toService({ url: "https://momo.example/answer" }), {
      name: "x402",
      endpoint: "https://momo.example/answer"
    })
  })

  it("refuses a URL that is not https", () => {
    const service = EffectX402.toService({ url: "http://momo.example/answer" })

    assert.strictEqual(Result.isFailure(service) && service.failure.code, "INVALID_ARGUMENT")
  })
})
