import { loadLook } from "@awakened-fun/widget/internal/look/loadLook"
import { assert, it } from "@effect/vitest"

import { nftOf } from "./site.ts"

type Paint = (context: CanvasRenderingContext2D) => void

const draw = (...paints: ReadonlyArray<Paint>): string => {
  const canvas = document.createElement("canvas")
  canvas.width = canvas.height = 240
  const context = canvas.getContext("2d")!
  for (const paint of paints) paint(context)

  return canvas.toDataURL()
}

const disc: Paint = (context) => {
  context.fillStyle = "#f9a03c"
  context.beginPath()
  context.arc(120, 130, 60, 0, 7)
  context.fill()
}

/** Darker to the right and downwards, as a lamp from one side leaves it. */
const graded: Paint = (context) => {
  const wash = context.createLinearGradient(0, 0, 240, 240)
  wash.addColorStop(0, "#7ec8f0")
  wash.addColorStop(1, "#2c4f8c")
  context.fillStyle = wash
  context.fillRect(0, 0, 240, 240)
}

const lined: Paint = (context) => {
  context.fillStyle = "#0b5d2a"
  context.fillRect(0, 0, 240, 240)
  context.strokeStyle = "#7ee08f"
  context.lineWidth = 5
  for (let x = 12; x < 240; x += 24) {
    context.beginPath()
    context.moveTo(x, 0)
    context.lineTo(120, 130)
    context.stroke()
  }
}

/** Who was lifted out of a picture: how solid they are in the middle, over their head and beside their feet. */
const figureOf = async (url: string, cutout?: string) => {
  const nft = nftOf(7)
  const { artwork: { figure } } = await loadLook({ ...nft, image: { ...nft.image, url } }, { cutout })
  if (figure === null) return null
  const { height: h, width: w } = figure.self
  const context = figure.self.getContext("2d")!

  return [[w / 2, h / 2], [w / 2, h * 0.1], [w * 0.1, h * 0.95]].map(([x = 0, y = 0]) =>
    context.getImageData(x, y, 1, 1).data[3]
  )
}

it("lifts somebody off a wall with a lamp on it", async () => {
  assert.deepStrictEqual(await figureOf(draw(graded, disc)), [255, 0, 0])
})

it("leaves a picture whole when its wall is drawn on", async () => {
  assert.isNull(await figureOf(draw(lined, disc)))
})

it("takes the site's own cut-out for a picture it cannot cut", async () => {
  assert.deepStrictEqual(await figureOf(draw(lined, disc), draw(disc)), [255, 0, 0])
  // Not cut out after all.
  assert.isNull(await figureOf(draw(lined, disc), draw(graded, disc)))
})
