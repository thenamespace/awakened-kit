import type { Brush } from "../../Pattern.ts"
import { makeCanvas } from "../look/canvas.ts"
import { bytesOf } from "../look/colour.ts"

/** Draws one pattern. @internal */
export type Draw = (brush: Brush) => void

type Point = readonly [x: number, y: number]

/** @internal */
export const fillPolygon = (context: CanvasRenderingContext2D, points: ReadonlyArray<Point>, colour: string): void => {
  context.fillStyle = colour
  context.beginPath()
  for (const [x, y] of points) context.lineTo(x, y)
  context.closePath()
  context.fill()
}

/** @internal */
export const fillDisc = (context: CanvasRenderingContext2D, x: number, y: number, r: number, colour: string): void => {
  context.fillStyle = colour
  context.beginPath()
  context.arc(x, y, r, 0, Math.PI * 2)
  context.fill()
}

/** The corners of an even shape. @internal */
export const cornersOf = (x: number, y: number, r: number, corners: number, turn = 0): ReadonlyArray<Point> =>
  Array.from({ length: corners }, (_, i) => {
    const a = turn + (i / corners) * Math.PI * 2

    return [x + Math.cos(a) * r, y + Math.sin(a) * r]
  })

/** Calls `at` for each place of a grid that covers the brush's reach, middle out from `-reach`. @internal */
export const overGrid = (
  { reach }: Brush,
  dx: number,
  dy: number,
  at: (x: number, y: number, column: number, row: number) => void
): void => {
  const columns = Math.ceil(reach / dx)
  const rows = Math.ceil(reach / dy)
  for (let row = -rows; row <= rows; row++) {
    for (let column = -columns; column <= columns; column++) at(column * dx, row * dy, column, row)
  }
}

/** Strokes a line through points. @internal */
export const strokeLine = (
  context: CanvasRenderingContext2D,
  points: Iterable<Point>,
  colour: string,
  width: number
): void => {
  context.strokeStyle = colour
  context.lineWidth = width
  context.beginPath()
  for (const [x, y] of points) context.lineTo(x, y)
  context.stroke()
}

/**
 * Colours every point of the plane, for patterns without edges. `at` answers a colour's index and how much of it there is, and gets the
 * point in the brush's own units.
 *
 * @internal
 */
export const paintField = (
  { color, context, reach }: Brush,
  detail: number,
  at: (x: number, y: number) => readonly [index: number, amount: number]
): void => {
  const { canvas, context: field } = makeCanvas(detail, detail)
  const image = field.createImageData(detail, detail)
  for (let j = 0; j < detail; j++) {
    for (let i = 0; i < detail; i++) {
      const [index, amount] = at(((i + 0.5) / detail * 2 - 1) * reach, ((j + 0.5) / detail * 2 - 1) * reach)
      const [r, g, b, a] = bytesOf(color(index))
      image.data.set([r, g, b, a * Math.min(1, Math.max(0, amount))], (j * detail + i) * 4)
    }
  }
  field.putImageData(image, 0, 0)
  context.imageSmoothingQuality = "high"
  context.drawImage(canvas, -reach, -reach, reach * 2, reach * 2)
}
