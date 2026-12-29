import { createPace } from "@awakened-fun/widget/internal/stage/pace"
import { assert, describe, it } from "@effect/vitest"

/** Draws for a while on a card that takes `cost` seconds for a full picture, on a screen that shows one every `wait` seconds. */
const drawnOn = (cost: number, wait: number): number => {
  const pace = createPace()
  for (let frame = 0; frame < 600; frame++) {
    pace.count(Math.max(1, Math.ceil(cost * pace.sharpness ** 2 / wait)) * wait)
  }

  return pace.sharpness
}

describe("the pace of a scene", () => {
  it("draws fewer pixels until a slow graphics card keeps up", () => {
    assert.strictEqual(drawnOn(0.024, 1 / 60), 0.8)
  })

  it("stays sharp on a card that keeps up, and on a screen that is slow by itself", () => {
    assert.strictEqual(drawnOn(0.012, 1 / 60), 1)
    assert.strictEqual(drawnOn(0.012, 1 / 30), 1)
  })
})
