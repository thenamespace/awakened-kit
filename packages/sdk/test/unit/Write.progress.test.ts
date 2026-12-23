import type { Plan } from "@awakened-fun/sdk"
import { Awakened, Write } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"
import { mainnet } from "viem/chains"

const alice: `0x${string}` = "0x00000000000000000000000000000000000000aa"
const bob: `0x${string}` = "0x00000000000000000000000000000000000000bb"

const progress = (id: string, account: `0x${string}`, status: Plan.Progress["status"], updatedAt: number) => ({
  plan: {
    id,
    operation: "Test.call",
    chainId: 1,
    account,
    steps: [{ id: "calls", description: "", calls: [{ to: alice, data: "0x01" as const, value: 0n }] }],
    calls: [{ to: alice, data: "0x01" as const, value: 0n }],
    requirements: [],
    warnings: []
  },
  status,
  submitted: {},
  bundles: {},
  references: {},
  updatedAt
})

// A client whose storage holds three plans: two of alice's (one pending), one of bob's. The storage is an app's own
// Promise store over a map.
const entries = new Map(
  [progress("old", alice, "pending", 1), progress("new", alice, "completed", 3), progress("bob", bob, "pending", 2)]
    .map((saved): [string, Plan.Progress] => [saved.plan.id, saved])
)
const storage: Plan.Storage = {
  get: async (id) => entries.get(id),
  set: async () => undefined,
  delete: async () => undefined,
  list: async () => [...entries.values()]
}
const layer = Awakened.layer({ chain: mainnet, storage })

describe("Write progress", () => {
  it.effect("lists saved plans by account and status, most recently changed first", () =>
    Effect.gen(function*() {
      const all = yield* Write.listProgress()
      const alices = yield* Write.listProgress({ account: alice })
      const pending = yield* Write.listProgress({ status: "pending" })

      assert.deepStrictEqual([all, alices, pending].map((list) => list.map(({ plan }) => plan.id)), [
        ["new", "bob", "old"],
        ["new", "old"],
        ["bob", "old"]
      ])
    }).pipe(Effect.provide(layer)))

  it.effect("fails with PlanNotFound for an id the storage does not have", () =>
    Effect.gen(function*() {
      const error = yield* Effect.flip(Write.getProgress({ id: "missing" }))

      assert.deepInclude(error.reason, { _tag: "PlanNotFound", id: "missing" })
    }).pipe(Effect.provide(layer)))

  it.effect("refuses to reconcile a malformed hash or a step the plan does not have", () =>
    Effect.gen(function*() {
      const hash = `0x${"ab".repeat(32)}` as const

      const malformed = yield* Effect.flip(Write.reconcile({ id: "old", step: "calls", hash: "0x1234" }))
      const unknown = yield* Effect.flip(Write.reconcile({ id: "old", step: "approve", hash }))

      assert.deepInclude(malformed.reason, { _tag: "InvalidArgument", argument: "hash" })
      assert.deepInclude(unknown.reason, { _tag: "InvalidArgument", argument: "step" })
    }).pipe(Effect.provide(layer)))
})
