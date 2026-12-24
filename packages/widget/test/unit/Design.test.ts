import { Design } from "@awakened-fun/widget"
import { judge } from "@awakened-fun/widget/internal/design/art"
import { draft } from "@awakened-fun/widget/internal/design/designer"
import { assert, describe, it } from "@effect/vitest"

const side = 240

const paint = (colourAt: (x: number, y: number) => readonly [red: number, green: number, blue: number]) =>
  Uint8ClampedArray.from(
    { length: side * side * 4 },
    (_, i) => [...colourAt(Math.floor(i / 4) % side, Math.floor(i / 4 / side)), 255][i % 4] ?? 0
  )

const red = { l: 0.6, c: 0.2, h: 0.4 }
const grey = { l: 0.8, c: 0.01, h: 0 }
const cartoon = { pixel: 0, flat: 1, detail: 0.1, vivid: 0.7, grey: 0, dark: 0, light: 0.2, warm: 0.5, figure: 1 }
const nft = { art: cartoon, artwork: { colours: [red], behind: grey }, id: "1:0xabc:7" }

describe("reading a picture", () => {
  it("tells pixel art from a soft gradient", () => {
    // 24 squares across, as a CryptoPunk.
    const squares = paint((x, y) =>
      (Math.floor(x / 10) * 7 + Math.floor(y / 10) * 5) % 3 === 0 ? [220, 30, 30] : [20, 60, 200]
    )
    const wash = paint((x, y) => [x, y, 128])

    assert.isAbove(judge(squares, [red], false).pixel, 0.9)
    assert.strictEqual(judge(wash, [red], false).pixel, 0)
  })
})

describe("designing a pack", () => {
  it("keeps what the site has decided", () => {
    const pattern = { type: "camo" } as const
    const drafts = draft({ ...nft, site: { pattern, material: "chrome" } }, 4)

    assert.deepStrictEqual(drafts.map((each) => each.motif.pattern), [pattern, pattern, pattern, pattern])
    assert.deepStrictEqual(drafts.map((each) => each.finish.material.type), ["chrome", "chrome", "chrome", "chrome"])
  })

  it("comes to prefer what somebody keeps choosing", () => {
    const drafts = draft({ ...nft, site: {} }, 6)
    const [first, , , , , last] = drafts.map((each) => ({ ...each, appearance: {} }))
    const taste = Array.from({ length: 12 }).reduce<Design.Taste>((so) => Design.learn(so, last!, first!), {})
    const [favourite] = draft({ ...nft, site: { taste } }, 1)

    assert.notStrictEqual(drafts[0]?.motif.name, drafts[5]?.motif.name)
    assert.strictEqual(favourite?.motif.name, drafts[5]?.motif.name)
  })
})
