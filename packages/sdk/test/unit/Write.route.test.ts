import { PlanError, Write as PromiseWrite } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { make as makePlan } from "@awakened-fun/sdk/internal/plan/plan"
import { make } from "@awakened-fun/sdk/internal/write/write"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { privateKeyToAccount } from "viem/accounts"
import { base, mainnet } from "viem/chains"

const signer = privateKeyToAccount("0x0123456789012345678901234567890123456789012345678901234567890123")
const nftWallet = "0x00000000000000000000000000000000000000bb"
const target = "0x00000000000000000000000000000000000000aa"
const layer = Awakened.layer({ chain: mainnet, account: signer })
const write = Write.fromCalls({ operation: "Test.call", calls: [{ to: target, data: "0x01" }] })

describe("Write routes", () => {
  it.effect("let a route rewrite the plan, which keeps its id", () =>
    Effect.gen(function*() {
      const via = PromiseWrite.via({
        id: "relayer",
        prepare: async (plan) => ({ ...plan, id: "replaced", operation: `relayed:${plan.operation}` })
      })

      const routed = yield* Write.prepare(write, { via })

      assert.strictEqual(routed.operation, "relayed:Test.call")
      assert.notStrictEqual(routed.id, "replaced")
    }).pipe(Effect.provide(layer)))

  // An NFT on Base has its wallet on Base, whatever the client's main chain is.
  it.effect("ask a route's sender on the chain the write goes to, once per plan", () =>
    Effect.gen(function*() {
      const asked: Array<number> = []
      const via = Write.via({
        id: "nft-wallet",
        sender: ({ chainId }) => Effect.sync(() => (asked.push(chainId), nftWallet))
      })
      const readsSender = make({
        operation: "Test.sender",
        options: undefined,
        plan: ({ sender }) =>
          Effect.map(sender(base.id), (address) =>
            makePlan({
              operation: "Test.sender",
              chainId: base.id,
              steps: [{ id: "s", description: "", calls: [{ to: address ?? target, data: "0x", value: 0n }] }]
            })),
        value: () => undefined
      })

      const plan = yield* Write.prepare([readsSender, readsSender], { via })

      assert.deepStrictEqual(asked, [base.id])
      assert.strictEqual(plan.chainId, base.id)
      assert.deepStrictEqual(plan.calls.map(({ to }) => to), [nftWallet, nftWallet])
    }).pipe(Effect.provide(layer)))

  it.effect("turn a Promise route's foreign rejection into RouteFailed, and pass an Awakened error through", () =>
    Effect.gen(function*() {
      const boom = new Error("relayer down")
      const stale = new PlanError.PlanError({ reason: new PlanError.PlanStale({}) })
      const failing = (rejection: unknown) =>
        PromiseWrite.via({ id: "relayer", prepare: () => Promise.reject(rejection) })

      const foreign = yield* Effect.flip(Write.prepare(write, { via: failing(boom) }))
      const passed = yield* Effect.flip(Write.prepare(write, { via: failing(stale) }))

      assert.deepInclude(foreign.reason, { _tag: "RouteFailed", via: "relayer", cause: boom })
      assert.strictEqual(passed, stale)
    }).pipe(Effect.provide(layer)))
})
