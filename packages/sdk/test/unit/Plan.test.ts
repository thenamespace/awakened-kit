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
        }],
        calls: []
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

  it.effect("refuses a plan that shows other calls than it sends, or names two steps alike", () =>
    Effect.gen(function*() {
      const [step] = plan().steps
      const other = plan({ calls: [{ to: owner, data: "0x01", value: 6n }] })
      const twice = plan({ steps: [step!, step!], calls: [...plan().calls, ...plan().calls] })
      const refuse = (value: Plan.Plan) =>
        Effect.map(
          Effect.flip(Effect.fromResult(EffectPlan.fromJson(Plan.toJson(value)))),
          (error) => error.reason.detail
        )

      assert.strictEqual(yield* refuse(other), "its calls are not the calls of its steps")
      assert.strictEqual(yield* refuse(twice), "two of its steps have one id")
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

  it("forgets the oldest finished plans, and never one that is pending", async () => {
    const storage = Plan.memoryStorage()
    const save = (index: number, status: Plan.Progress["status"]) =>
      storage.set({
        plan: plan({ id: `p${index}` }),
        status,
        submitted: {},
        bundles: {},
        references: {},
        updatedAt: index
      })

    await save(0, "pending")
    await Promise.all(Array.from({ length: 1001 }, (_, index) => save(index + 1, "completed")))

    assert.isDefined(await storage.get("p0"))
    assert.isUndefined(await storage.get("p1"))
    assert.isDefined(await storage.get("p2"))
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
