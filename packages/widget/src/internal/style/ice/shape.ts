/** The block and the slab: boxes with round edges, and a chunk whose sides were chopped. A unit is half of the block's height. */
import { Shape } from "../../gpu/shape.ts"
import { noiseFrom, randomFrom } from "../../look/random.ts"

/** Half of each side, and how round its edges are. @internal */
export interface Box3 {
  readonly w: number
  readonly h: number
  readonly d: number
  readonly round: number
}

/** What it is frozen in, and what is left of that. @internal */
export const block: Box3 = { w: 0.86, h: 1, d: 0.25, round: 0.1 }
/** @internal */
export const slab: Box3 = { w: 0.83, h: 0.97, d: 0.14, round: 0.045 }

/** The picture in it: half of its side, and how far its middle is over that of the block. @internal */
export const picture = { half: 0.735, y: 0.155 } as const

type Point = readonly [x: number, y: number, z: number]

const cross = ([ax, ay, az]: Point, [bx, by, bz]: Point): Point => [
  ay * bz - az * by,
  az * bx - ax * bz,
  ax * by - ay * bx
]

/** Where a chunk was hit: which way each of the flat places looks, and how far from the middle it is. @internal */
export const hits: ReadonlyArray<readonly [x: number, y: number, z: number, far: number]> = [
  [0.66, 0.7, 0.27, 1.19],
  [-0.78, 0.55, 0.3, 1.18],
  [-0.62, -0.74, 0.26, 1.2],
  [0.86, -0.42, 0.29, 1.13],
  [0.9, 0.1, 0.42, 0.845],
  [-0.93, -0.12, 0.34, 0.85],
  [0.12, 0.92, 0.37, 0.995],
  [-0.1, -0.93, 0.35, 0.995]
]

/** Along one side: close together where it bends. */
const along = (half: number, round: number, bends: number, flat: number): ReadonlyArray<number> => {
  const inner = half - round
  const bend = Array.from({ length: bends }, (_, i) => inner + round * Math.tan(((i + 1) / bends) * (Math.PI / 4)))

  return [
    ...bend.map((v) => -v).reverse(),
    ...Array.from({ length: flat + 1 }, (_, i) => inner * ((i / flat) * 2 - 1)),
    ...bend
  ]
}

/** Which way each side looks, with the two that go along it. */
const sides: ReadonlyArray<readonly [out: 0 | 1 | 2, sign: 1 | -1]> = [[2, 1], [2, -1], [0, 1], [0, -1], [1, 1], [
  1,
  -1
]]

/**
 * `chop` is how much was hit off it: 0 is a block from a mould. The points of a picture on it are where they are from the front.
 *
 * @internal
 */
export const boxShape = (box: Box3, chop = 0): Shape => {
  const half = [box.w, box.h, box.d] as const
  const noise = noiseFrom(randomFrom("chunk"))
  /** A point of a sharp box, on the round and chopped one. */
  const place = (sharp: Point): Point => {
    const inner = sharp.map((v, axis) => {
      const most = (half[axis] ?? 0) - box.round

      return Math.min(most, Math.max(-most, v))
    }) as unknown as Point
    const off = sharp.map((v, axis) => v - (inner[axis] ?? 0))
    const far = Math.hypot(...off) || 1
    const out = off.map((v) => v / far)
    const [x, y, z] = sharp
    const dent = chop * (0.03 * noise(x * 1.7 + 9, y * 1.7 + z * 2 + 70) + 0.006 * noise(x * 9 + 9, y * 9 + z * 9 + 30))
    const at = inner.map((v, axis) => v + (out[axis] ?? 0) * (box.round - dent))
    if (chop === 0) return at as unknown as Point
    // Each hit took a flat piece off it.
    for (const [nx, ny, nz, far] of hits) {
      const over = (at[0] ?? 0) * nx + (at[1] ?? 0) * ny + (at[2] ?? 0) * nz - far
      if (over <= 0) continue
      for (const [axis, n] of [nx, ny, nz].entries()) at[axis] = (at[axis] ?? 0) - n * over
    }

    return at as unknown as Point
  }
  const points: Array<number> = []
  const corners: Array<number> = []
  for (const [out, sign] of sides) {
    const [a, b] = out === 2 ? [0, 1] as const : out === 0 ? [1, 2] as const : [2, 0] as const
    const across = along(half[a], box.round, 5, chop > 0 && a !== 2 ? 22 : 2)
    const up = along(half[b], box.round, 5, chop > 0 && b !== 2 ? 22 : 2)
    const at = (u: number, v: number): Point => {
      const sharp: [number, number, number] = [0, 0, 0]
      sharp[a] = u
      sharp[b] = v
      sharp[out] = half[out] * sign

      return place(sharp)
    }
    const from = points.length / 8
    for (const [j, v] of up.entries()) {
      for (const [i, u] of across.entries()) {
        const e = 0.002
        const [p, q, r, s] = [at(u + e, v), at(u - e, v), at(u, v + e), at(u, v - e)]
        const n = cross([p[0] - q[0], p[1] - q[1], p[2] - q[2]], [r[0] - s[0], r[1] - s[1], r[2] - s[2]])
        const long = (Math.hypot(...n) || 1) * sign
        const [x, y, z] = at(u, v)
        points.push(x, y, z, n[0] / long, n[1] / long, n[2] / long, x / box.w / 2 + 0.5, y / box.h / 2 + 0.5)
        if (i === across.length - 1 || j === up.length - 1) continue
        const k = from + j * across.length + i
        const [c, d, f] = [k + 1, k + across.length, k + across.length + 1]
        corners.push(...(sign === 1 ? [k, c, d, c, f, d] : [k, d, c, c, d, f]))
      }
    }
  }

  return new Shape(new Float32Array(points), corners)
}
