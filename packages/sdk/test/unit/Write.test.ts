import { Awakened, NftWallet, Write } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { privateKeyToAccount } from "viem/accounts"
import { base, mainnet } from "viem/chains"

const signer = privateKeyToAccount("0x0123456789012345678901234567890123456789012345678901234567890123")
const other = "0x00000000000000000000000000000000000000aa"
const call = (data: `0x${string}`, chainId?: number) =>
  Write.fromCalls({ operation: `Test.${data}`, calls: [{ to: other, data }], chainId })
const signed = Awakened.layer({ chain: mainnet, account: signer })
const unsigned = Awakened.layer({ chain: mainnet })

describe("Write", () => {
  it("keys writes by operation and options, whatever their field order", () => {
    const keys = [
      Write.key(Write.fromCalls({ calls: [{ to: other, data: "0x01", value: 1n }], chainId: 1 })),
      Write.key(
        Write.fromCalls({ chainId: 1, calls: [{ value: 1n, data: "0x01", to: other }], description: undefined })
      ),
      Write.key(Write.fromCalls({ calls: [{ to: other, data: "0x01", value: 2n }], chainId: 1 }))
    ]

    assert.strictEqual(
      keys[0],
      `Write.fromCalls:{"calls":[{"data":"0x01","to":"${other}","value":"1n"}],"chainId":1}`
    )
    assert.strictEqual(keys[1], keys[0])
    assert.notStrictEqual(keys[2], keys[0])
  })

  it("keys writes by the dates in their options", () => {
    const nft = { chainId: 1, address: other, tokenId: 1n } as const

    assert.notStrictEqual(
      Write.key(NftWallet.lock({ nft, until: new Date("2027-01-01") })),
      Write.key(NftWallet.lock({ nft, until: new Date("2027-01-02") }))
    )
  })

  it.effect("plans calls on the main chain for the client's account, value 0 unless given", () =>
    Effect.gen(function*() {
      const plan = yield* Write.prepare(call("0x01"))

      assert.deepInclude(plan, { operation: "Test.0x01", chainId: 1, account: signer.address })
      assert.deepStrictEqual(plan.calls, [{ to: other, data: "0x01", value: 0n }])
    }).pipe(Effect.provide(signed)))

  it.effect("merges a tuple of writes into one plan, in order", () =>
    Effect.gen(function*() {
      const plan = yield* Write.prepare([call("0x01"), call("0x02")])

      assert.strictEqual(plan.operation, "Test.0x01+Test.0x02")
      assert.deepStrictEqual(plan.calls.map(({ data }) => data), ["0x01", "0x02"])
    }).pipe(Effect.provide(unsigned)))

  it.effect("fails with PlanChainMismatch for writes on two chains", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(Write.send([call("0x01"), call("0x02", base.id)]))

      assert.deepInclude(error.reason, { _tag: "PlanChainMismatch", expectedChainId: 1, actualChainId: 8453 })
    }).pipe(Effect.provide(signed)))

  it.effect("fails with WalletNotConfigured without a wallet or local account", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(Write.send(call("0x01")))

      assert.strictEqual(error.reason._tag, "WalletNotConfigured")
    }).pipe(Effect.provide(unsigned)))

  it.effect("refuses a plan prepared for another account", () =>
    Effect.gen(function*() {
      const plan = yield* Write.prepare(call("0x01"), { account: other })

      const error = yield* Effect.flip(Write.send(plan))

      assert.deepInclude(error.reason, { _tag: "PlanAccountMismatch", expected: other, actual: signer.address })
    }).pipe(Effect.provide(signed)))

  it.effect("refuses a plan with nothing to send", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(Write.send(Write.fromCalls({ calls: [] })))

      assert.strictEqual(error.reason._tag, "PlanInvalid")
    }).pipe(Effect.provide(signed)))
})
