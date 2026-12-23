import { Awakened, type Plan, PlanError } from "@awakened-fun/sdk"
import { fromRevert } from "@awakened-fun/sdk/internal/errors/revert"
import { make as makeReader } from "@awakened-fun/sdk/internal/rpc/reader"
import { explain } from "@awakened-fun/sdk/internal/write/explain"
import { assert, describe, it } from "@effect/vitest"
import { Effect, Option, Result } from "effect"
import { mainnet } from "viem/chains"

const plan: Plan.Plan = {
  id: "p1",
  operation: "Test.call",
  chainId: 1,
  steps: [],
  calls: [],
  requirements: [],
  warnings: []
}
const reader = Result.getOrThrow(makeReader(Awakened.make({ chain: mainnet }), {}, {}))
const own = new PlanError.PlanError({ reason: new PlanError.PlanStale({}) })
const knows = () => Effect.succeed(Option.some(own))
const passes = () => Effect.succeed(Option.none())

describe("Write revert explanations", () => {
  it.effect("come from the first of the write's explainers that knows why", () =>
    Effect.gen(function*() {
      const reverted = fromRevert({ errorName: "NotAuthorized", args: [] }, {}, { operation: "Test.call" })

      const explained = yield* explain(reverted, plan, reader, { explainers: [passes, knows] })
      const unexplained = yield* explain(reverted, plan, reader, { explainers: [passes] })

      assert.strictEqual(explained, own)
      assert.strictEqual(unexplained, reverted)
    }))

  it.effect("leave an error that came from no revert as it is", () =>
    Effect.gen(function*() {
      const error = new PlanError.PlanError({ reason: new PlanError.PlanInvalid({}) })

      const explained = yield* explain(error, plan, reader, { explainers: [knows] })

      assert.strictEqual(explained, error)
    }))
})
