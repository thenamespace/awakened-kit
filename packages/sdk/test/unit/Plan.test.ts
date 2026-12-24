import { Plan, PlanError } from "@awakened-fun/sdk"
import { Plan as EffectPlan } from "@awakened-fun/sdk/effect"
import { assert, describe, it } from "@effect/vitest"
import { Effect } from "effect"

const owner = "0x00000000000000000000000000000000000000aa"

const plan = (overrides: Partial<Plan.Plan> = {}): Plan.Plan => ({
  id: "p1",
  operation: "Test.first",
  chainId: 1,
  account: owner,
  steps: [{ id: "set", description: "Set it", calls: [{ to: owner, data: "0x01", value: 5n }] }],
  calls: [{ to: owner, data: "0x01", value: 5n }],
  requirements: [],
  warnings: [],
  ...overrides
})

describe("Plan", () => {
  it("merges plans in order under a new id, keeping step ids unique", () => {
    const merged = Plan.merge([plan(), plan({ id: "p2", operation: "Test.second" })])

    assert.notInclude(["p1", "p2"], merged.id)
    assert.strictEqual(merged.operation, "Test.first+Test.second")
    assert.deepStrictEqual(merged.steps.map((step) => step.id), ["0.set", "1.set"])
    assert.strictEqual(merged.calls.length, 2)
  })

  it.effect("refuses to merge plans for different chains or accounts", () =>
    Effect.gen(function*() {
      const chain = yield* Effect.flip(Effect.fromResult(EffectPlan.merge([plan(), plan({ chainId: 10 })])))
      const account = yield* Effect.flip(Effect.fromResult(EffectPlan.merge([plan(), plan({ account: undefined })])))

      assert.deepInclude(chain.reason, { _tag: "PlanChainMismatch", expectedChainId: 1, actualChainId: 10 })
      assert.deepInclude(account.reason, { _tag: "PlanAccountMismatch", expected: owner, actual: undefined })
    }))

  it("round-trips a plan and its progress through JSON, bigints and preconditions included", () => {
    const progress: Plan.Progress = {
      plan: plan({
        steps: [{
          id: "wait",
          description: "Wait",
          calls: [],
          waitFor: { seconds: 60n, since: 5n },
          preconditions: [{ description: "unchanged", to: owner, data: "0x12", result: "0x00" }]
        }]
      }),
      status: "pending",
      submitted: { wait: ["0x1234"] },
      bundles: {},
      references: {},
      updatedAt: 1
    }

    assert.deepStrictEqual(Plan.fromJson(Plan.toJson(plan())), plan())
    assert.deepStrictEqual(Plan.progressFromJson(Plan.toJson(progress)), progress)
  })

  it.effect("fails with PlanInvalid on text that is not a plan", () =>
    Effect.gen(function*() {
      const notJson = yield* Effect.flip(Effect.fromResult(EffectPlan.fromJson("{")))
      const badAddress = yield* Effect.flip(
        Effect.fromResult(EffectPlan.fromJson(Plan.toJson(plan()).replace(owner, "0xnot")))
      )

      assert.isTrue(PlanError.isPlanError(notJson))
      assert.strictEqual(notJson.reason._tag, "PlanInvalid")
      assert.strictEqual(badAddress.reason._tag, "PlanInvalid")
    }))

  it("tells plans from other values by shape", () => {
    assert.isTrue(Plan.isPlan(plan()))
    assert.isFalse(Plan.isPlan({ ...plan(), steps: "none" }))
  })

  it("keeps progress in memory by plan id", async () => {
    const storage = Plan.memoryStorage()
    const progress: Plan.Progress = {
      plan: plan(),
      status: "completed",
      submitted: {},
      bundles: {},
      references: {},
      updatedAt: 1
    }

    await storage.set(progress)
    const saved = await storage.get("p1")
    await storage.delete("p1")

    assert.strictEqual(saved, progress)
    assert.deepStrictEqual(await storage.list(), [])
  })

  it("rejects on use where localStorage does not exist", async () => {
    const storage = Plan.localStorage()

    try {
      await storage.list()
      assert.fail("expected list to reject")
    } catch (error) {
      assert.match(String(error), /localStorage is not available/u)
    }
  })
})
