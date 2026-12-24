import type { Brush } from "../../Pattern.ts"
import { makeCanvas } from "../look/canvas.ts"
import { type Draw, fillDisc, overGrid } from "./shapes.ts"

const pixelsOf = (picture: HTMLCanvasElement, side: number) => {
  const { context } = makeCanvas(side, side, { willReadFrequently: true })
  context.drawImage(picture, 0, 0, side, side)
  const { data } = context.getImageData(0, 0, side, side)

  return (x: number, y: number): readonly [number, number, number] => {
    const i = (Math.min(side - 1, Math.max(0, y)) * side + Math.min(side - 1, Math.max(0, x))) * 4

    return [data[i] ?? 0, data[i + 1] ?? 0, data[i + 2] ?? 0]
  }
}

// The whole pack, from its top left corner. The brush's middle is the middle of the eyes.
const sheet = { x: -126, y: -170, w: 252, h: 378 } as const

/** Fills the pack with the picture, cropped to its shape. */
const cover = ({ context, picture }: Pick<Brush, "context" | "picture">, zoom = 1) => {
  const side = sheet.h * zoom
  context.drawImage(picture, -side / 2, sheet.y + (sheet.h - side) / 2, side, side)
}

/** @internal */
export const picture: Record<
  "art-tiles" | "art-blur" | "art-crop" | "art-pixels" | "art-halftone" | "art-outline",
  Draw
> = {
  "art-tiles": (brush) => {
    const side = 63 / brush.density
    overGrid(brush, side, side, (x, y, column, row) => {
      brush.context.globalAlpha = (column + row) % 2 === 0 ? 1 : 0.55
      brush.context.drawImage(brush.picture, x, y, side, side)
    })
    brush.context.globalAlpha = 1
  },
  "art-blur": (brush) => {
    // A tiny copy made large again is a blur in every browser, also where canvas has no filters.
    const { canvas, context } = makeCanvas(9, 9)
    context.drawImage(brush.picture, 0, 0, 9, 9)
    brush.context.imageSmoothingQuality = "high"
    cover({ context: brush.context, picture: canvas }, 1.5)
  },
  "art-crop": (brush) => cover(brush),
  "art-pixels": ({ context, density, picture }) => {
    const count = Math.round(20 * density)
    const at = pixelsOf(picture, count)
    const side = sheet.h / count
    for (let j = 0; j < count; j++) {
      for (let i = 0; i < count; i++) {
        context.fillStyle = `rgb(${at(i, j).join(" ")})`
        context.fillRect(i * side - sheet.h / 2, sheet.y + j * side, side + 0.3, side + 0.3)
      }
    }
  },
  "art-halftone": ({ color, context, density, picture }) => {
    const count = Math.round(62 * density)
    const at = pixelsOf(picture, count)
    const side = sheet.h / count
    for (let j = 0; j < count; j++) {
      for (let i = 0; i < count; i++) {
        const [r, g, b] = at(i, j)
        const dark = 1 - (r * 0.3 + g * 0.59 + b * 0.11) / 255
        const x = (i + (j % 2 === 0 ? 0 : 0.5)) * side - sheet.h / 2
        fillDisc(context, x, sheet.y + (j + 0.5) * side, side * 0.68 * Math.sqrt(dark), color(1))
      }
    }
  },
  "art-outline": ({ color, context, density, figure, picture }) => {
    const count = Math.round(260 * Math.min(1.6, density))
    const at = pixelsOf(figure ?? picture, count)
    const side = 252 / count
    context.fillStyle = color(0)
    for (let j = 1; j < count - 1; j++) {
      for (let i = 1; i < count - 1; i++) {
        const [right, left, below, above] = [at(i + 1, j), at(i - 1, j), at(i, j + 1), at(i, j - 1)]
        const edge = [0, 1, 2].reduce(
          (sum, k) => sum + Math.abs(right[k]! - left[k]!) + Math.abs(below[k]! - above[k]!),
          0
        )
        if (edge < 90) continue
        context.globalAlpha = Math.min(1, edge / 330)
        context.fillRect(i * side - 126, j * side - 106, side * 1.1, side * 1.1)
      }
    }
    context.globalAlpha = 1
  }
}
