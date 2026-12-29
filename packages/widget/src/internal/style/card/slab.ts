/** A flat box with round corners. */
import { Shape } from "../../gpu/shape.ts"

/** Each corner has this many sides. */
const steps = 16

/** Its outline from the bottom left, the way round that faces out of the screen, and which way each point faces. */
const outline = (
  w: number,
  h: number,
  r: number
): ReadonlyArray<readonly [x: number, y: number, dx: number, dy: number]> =>
  [[1, -1], [1, 1], [-1, 1], [-1, -1]].flatMap(([sx = 0, sy = 0], i) =>
    Array.from({ length: steps + 1 }, (_, step) => {
      const a = (i - 1 + step / steps) * (Math.PI / 2)
      const [dx, dy] = [Math.cos(a), Math.sin(a)]

      return [sx * (w / 2 - r) + dx * r, sy * (h / 2 - r) + dy * r, dx, dy] as const
    })
  )

/** The `face` has a picture that fits it, and the `edge` goes around it, `deep` units towards the front. @internal */
export const slab = (w: number, h: number, r: number, deep: number): { readonly face: Shape; readonly edge: Shape } => {
  const line = outline(w, h, r)
  const n = line.length
  const face = [0, 0, 0, 0, 0, 1, 0.5, 0.5, ...line.flatMap(([x, y]) => [x, y, 0, 0, 0, 1, x / w + 0.5, y / h + 0.5])]
  const edge = line.flatMap(([x, y, dx, dy]) => [x, y, 0, dx, dy, 0, 0, 0, x, y, deep, dx, dy, 0, 0, 0])

  return {
    face: new Shape(new Float32Array(face), line.flatMap((_, i) => [0, i + 1, (i + 1) % n + 1])),
    edge: new Shape(
      new Float32Array(edge),
      line.flatMap((_, i) => {
        const [a, b] = [i * 2, ((i + 1) % n) * 2]

        return [a, b, a + 1, b, b + 1, a + 1]
      })
    )
  }
}
