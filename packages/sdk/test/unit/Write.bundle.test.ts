import type { Plan } from "@awakened-fun/sdk"
import { group } from "@awakened-fun/sdk/internal/write/bundle"
import { assert, describe, it } from "@effect/vitest"
import { Schema } from "effect"

const call: Plan.Call = { to: "0x00000000000000000000000000000000000000aa", data: "0x", value: 0n }
const Count = (maximum: number) => Schema.Int.pipe(Schema.check(Schema.isBetween({ minimum: 0, maximum })))
const Steps = Schema.Array(Schema.Struct({ calls: Count(4), waits: Schema.Boolean }))

const stepsOf = (shapes: typeof Steps.Type): ReadonlyArray<Plan.Step> =>
  shapes.map((shape, index) => ({
    id: String(index),
    description: "",
    calls: Array.from({ length: shape.calls }, () => call),
    ...(shape.waits ? { waitFor: { seconds: 60n } } : {})
  }))

describe("Write bundles", () => {
  it.prop(
    "keep step order, stay within maxCalls when they join steps, and never span a wait",
    {
      shapes: Steps,
      maxCalls: Count(12).pipe(Schema.check(Schema.isGreaterThanOrEqualTo(1))),
      bundled: Schema.Boolean
    },
    ({ bundled, maxCalls, shapes }) => {
      const steps = stepsOf(shapes)

      const groups = group(steps, { maxCalls, bundled })

      return groups.flat().map((step) => step.id).join() === steps.map((step) => step.id).join()
        && groups.every((members) =>
          members.length === 1
          || (bundled
            && members.reduce((total, step) => total + step.calls.length, 0) <= maxCalls
            && members.slice(1).every((step) => step.waitFor === undefined))
        )
    }
  )

  it("joins the steps it can, and leaves the steps `alone` names in groups of their own", () => {
    const steps = ["a", "b", "c", "d", "e"].map((id): Plan.Step => ({ id, description: "", calls: [call] }))

    const groups = group(steps, { maxCalls: 10, bundled: true, alone: (step) => step.id === "c" })

    assert.deepStrictEqual(groups.map((members) => members.map((step) => step.id)), [["a", "b"], ["c"], ["d", "e"]])
  })
})
