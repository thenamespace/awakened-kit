/**
 * The pieces a block breaks into. Its cracks are the lines between them, so it breaks where it was cracked. They are smaller around the eyes,
 * where the light comes from.
 */
import { faceOut, Shape } from "../../gpu/shape.ts"
import { type Canvas, makeCanvas } from "../../look/canvas.ts"
import { noiseFrom, randomFrom } from "../../look/random.ts"
import { block, picture } from "./shape.ts"

type Flat = readonly [x: number, y: number]

/** One of them, around its own middle. @internal */
export interface Piece {
  readonly x: number
  readonly y: number
  /** From its middle to its furthest corner. */
  readonly reach: number
}

/** The cracks as a drawing: how far a point is from the nearest one, when that gets there, and how far it is from a hairline. */
const map = { w: 220, h: 256 } as const
/** Further than this from a crack is far. */
const far = 0.12

/** Close together in the middle, and further apart outwards. */
const seeds = (random: () => number): ReadonlyArray<Flat> =>
  [[1, 0], [7, 0.24], [11, 0.52], [15, 0.86]].flatMap(([count = 1, ring = 0]) =>
    Array.from({ length: count }, (_, i): Flat => {
      const a = ((i + (random() - 0.5) * 0.7) / count) * Math.PI * 2 + ring * 5
      const r = ring * (0.82 + random() * 0.36)

      return [Math.cos(a) * r * 0.92, Math.sin(a) * r * 1.06 + picture.y * (1 - ring)]
    })
  ).filter(([x, y]) => Math.abs(x) < block.w - 0.03 && Math.abs(y) < block.h - 0.03)

/** What is left of a shape on the side of a line that is closer to `a` than to `b`. */
const cut = (shape: ReadonlyArray<Flat>, [ax, ay]: Flat, [bx, by]: Flat): ReadonlyArray<Flat> => {
  const [nx, ny] = [bx - ax, by - ay]
  const middle = ((ax + bx) * nx + (ay + by) * ny) / 2
  const over = ([x, y]: Flat) => x * nx + y * ny - middle

  return shape.flatMap((p, i) => {
    const q = shape[(i + 1) % shape.length] ?? p
    const [from, to] = [over(p), over(q)]
    const t = from / (from - to)
    const meet: ReadonlyArray<Flat> = from * to < 0 ? [[p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]] : []

    return from <= 0 ? [p, ...meet] : meet
  })
}

/** How far a point is from the lines between scattered points, one to each square. */
const lines = (noise: (x: number, y: number) => number) => (x: number, y: number): number => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  let [first, second] = [Infinity, Infinity]
  for (let n = 0; n < 9; n++) {
    const [ci, cj] = [i + (n % 3) - 1, j + Math.floor(n / 3) - 1]
    const d = Math.hypot(ci + noise(ci + 128, cj + 40) - x, cj + noise(ci + 60, cj + 128) - y)
    if (d < first) [second, first] = [first, d]
    else if (d < second) second = d
  }

  return (second - first) / 2
}

const drawCracks = (points: ReadonlyArray<Flat>, noise: (x: number, y: number) => number): Canvas => {
  const made = makeCanvas(map.w, map.h)
  const image = made.context.createImageData(map.w, map.h)
  const { data } = image
  const fineAt = lines(noise)
  for (let j = 0; j < map.h; j++) {
    for (let i = 0; i < map.w; i++) {
      const [px, py] = [((i + 0.5) / map.w) * 2 - 1, 1 - ((j + 0.5) / map.h) * 2]
      // Ice does not break in straight lines.
      const x = px * block.w + (noise(px * 7 + 50, py * 7) - 0.5) * 0.035 + (noise(px * 34, py * 34) - 0.5) * 0.016
      const y = py + (noise(px * 7, py * 7 + 50) - 0.5) * 0.035 + (noise(px * 34 + 80, py * 34) - 0.5) * 0.016
      let [first, second] = [Infinity, Infinity]
      let [ox, oy, tx, ty] = [0, 0, 0, 0]
      for (const [sx, sy] of points) {
        const d = (sx - x) ** 2 + (sy - y) ** 2
        if (d < first) {
          ;[second, tx, ty] = [first, ox, oy]
          ;[first, ox, oy] = [d, sx, sy]
        } else if (d < second) [second, tx, ty] = [d, sx, sy]
      }
      const off = (second - first) / 2 / (Math.hypot(ox - tx, oy - ty) || 1)
      // Each line sets off at a time of its own.
      const wait = noise((ox + tx) * 7 + 100, (oy + ty) * 7 + 100)
      const at = (j * map.w + i) * 4
      data[at] = Math.min(1, off / far) * 255
      data[at + 1] = Math.min(1, Math.hypot(x, y - picture.y) * 0.62 + wait * 0.3 - 0.08) * 255
      data[at + 2] = Math.min(
        1,
        (fineAt(x * 5.5, y * 5.5) + Math.max(0, 0.56 - noise(px * 5 + 20, py * 5 + 60)) * 1.4) / (far * 5.5)
      ) * 255
      data[at + 3] = 255
    }
  }
  made.context.putImageData(image, 0, 0)

  return made
}

interface Outline {
  readonly piece: Piece
  readonly around: ReadonlyArray<Flat>
}

/** What crumbles off where they part: the same shapes again, much smaller. */
const splintersOf = (outlines: ReadonlyArray<Outline>, random: () => number): ReadonlyArray<Outline> =>
  outlines.slice(0, 26).map(({ around, piece }) => {
    const size = 0.16 + random() ** 2 * 0.26
    const [x, y] = [(random() * 2 - 1) * block.w * 0.9, (random() * 2 - 1) * block.h * 0.9]

    return {
      piece: { x, y, reach: piece.reach * size },
      around: around.map(([px, py]): Flat => [x + (px - piece.x) * size, y + (py - piece.y) * size])
    }
  })

/** Every piece as a thick shard with a narrower face. The points know which one they belong to, and how close to its rim they are. */
const shardsOf = (
  outlines: ReadonlyArray<Outline>,
  random: () => number
): Shape => {
  const points: Array<number> = []
  const corners: Array<number> = []
  for (const [index, { around, piece: { reach, x, y } }] of outlines.entries()) {
    // Small ones are thin too.
    const deep = Math.min(0.08 + random() * 0.09, reach * 0.6)
    const bevel = Math.min(0.035, deep * 0.5)
    const [leanX, leanY] = [(random() - 0.5) * 0.08, (random() - 0.5) * 0.08]
    const put = (px: number, py: number, z: number, rim: number): number => {
      points.push(px, py, z, 0, 0, 0, index, rim)

      return points.length / 8 - 1
    }
    const ring = (size: number, z: number, lean: number, rim: number) =>
      around.map(([px, py]) => put((px - x) * size + leanX * lean, (py - y) * size + leanY * lean, z, rim))
    const face = (size: number, z: number, lean: number, isFront: boolean) => {
      const middle = put(leanX * lean, leanY * lean, z, 0)
      const edge = ring(size, z, lean, 1)
      for (const [i, a] of edge.entries()) {
        const b = edge[(i + 1) % edge.length] ?? a
        corners.push(...(isFront ? [middle, a, b] : [middle, b, a]))
      }
    }
    const band = (from: readonly [number, number, number], to: readonly [number, number, number], rim: number) => {
      // Each side has points of its own, so its edges stay sharp.
      for (const [i, p] of around.entries()) {
        const q = around[(i + 1) % around.length] ?? p
        const at = ([px, py]: Flat, [size, z, lean]: readonly [number, number, number]) =>
          put((px - x) * size + leanX * lean, (py - y) * size + leanY * lean, z, rim)
        const [a, b, c, d] = [at(p, from), at(q, from), at(p, to), at(q, to)]
        corners.push(a, b, c, b, d, c)
      }
    }
    face(0.86, deep, 0, true)
    band([1, deep - bevel, 0], [0.86, deep, 0], 1)
    band([0.84, -deep, 1], [1, deep - bevel, 0], 0.5)
    face(0.84, -deep, 1, false)
  }
  const shape = new Shape(new Float32Array(points), corners)
  faceOut(shape)

  return shape
}

const make = () => {
  const random = randomFrom("ice")
  const points = seeds(random)
  const all: ReadonlyArray<Flat> = [[-block.w, -block.h], [block.w, -block.h], [block.w, block.h], [-block.w, block.h]]
  const parts = points.map((point): Outline => {
    const around = points.reduce<ReadonlyArray<Flat>>(
      (left, other) => other === point ? left : cut(left, point, other),
      all
    )
    const n = around.length || 1
    const [x, y] = [around.reduce((sum, p) => sum + p[0], 0) / n, around.reduce((sum, p) => sum + p[1], 0) / n]

    return { around, piece: { x, y, reach: Math.max(...around.map(([px, py]) => Math.hypot(px - x, py - y))) } }
  })

  const outlines = [...parts, ...splintersOf(parts, random)]

  return {
    cracks: drawCracks(points, noiseFrom(randomFrom("cracks"))),
    pieces: outlines.map(({ piece }) => piece),
    shape: () => shardsOf(outlines, randomFrom("shards"))
  }
}

let made: ReturnType<typeof make> | null = null

/** Every block breaks in the same way: nobody sees two of them break at once. @internal */
export const breaks = (): ReturnType<typeof make> => {
  made ??= make()

  return made
}
