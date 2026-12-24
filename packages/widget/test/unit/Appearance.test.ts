import { labelOf } from "@awakened-fun/widget/internal/element/label"
import { resolve } from "@awakened-fun/widget/internal/look/resolve"
import { assert, describe, it } from "@effect/vitest"

describe("a site's appearance", () => {
  it("wins over the preset it starts from", () => {
    const look = resolve({
      preset: "luxury",
      material: "chrome",
      pattern: null,
      print: { align: "left", strip: { text: "Tear here" } }
    })

    assert.strictEqual(look.material.type, "chrome")
    // The preset stamps its matte gold on the print only, which was never meant for chrome.
    assert.strictEqual(look.material.on, "all")
    assert.deepStrictEqual(look.patterns, [])
    assert.strictEqual(look.print.align, "left")
    assert.strictEqual(look.print.edition, "{id}")
    assert.deepStrictEqual(look.print.strip, { text: "Tear here", color: "#d9b25c", ink: "#17150f" })
  })
})

it.each([
  ["Alfred the Great", "alfred-the-great"],
  [" Noël! ", "noel"],
  ["🎩", ""]
])("a character called %s gets the label %s", (name, label) => {
  assert.strictEqual(labelOf(name), label)
})
