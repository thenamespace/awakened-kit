/** The same ice as in the shaders, followed ray by ray without the graphics card. It has no splits and no water, and is meant for few points. */
import { clamp, type Rgb, toLinear } from "../../look/colour.ts"
import { smooth } from "../../stage/spring.ts"
import type { Hull, Vec } from "./hull.ts"
import type { Matter } from "./matter.ts"

const bent = 1 / 1.31

/** What a ray ends in, written over by each of them: a new list for each would take longer than the rest of it. */
type Light = [red: number, green: number, blue: number]
type Way = [x: number, y: number, z: number]

const fract = (v: number) => v - Math.floor(v)
const hash = (x: number, y: number): number => {
  const [a, b] = [fract(x * 123.34), fract(y * 456.21)]
  const more = a * (a + 45.32) + b * (b + 45.32)

  return fract((a + more) * (b + more))
}
/** The hashes of all the whole numbers that are asked for, from -64 on. They are needed ten million times. */
const hashes = Float32Array.from({ length: 128 * 128 }, (_, i) => hash((i % 128) - 64, Math.floor(i / 128) - 64))
const noise = (x: number, y: number): number => {
  const i = Math.floor(x)
  const j = Math.floor(y)
  const u = x - i
  const v = y - j
  const f = u * u * (3 - 2 * u)
  const g = v * v * (3 - 2 * v)
  const at = (j + 64) * 128 + i + 64
  const upper = (hashes[at] ?? 0) * (1 - f) + (hashes[at + 1] ?? 0) * f

  return upper * (1 - g) + ((hashes[at + 128] ?? 0) * (1 - f) + (hashes[at + 129] ?? 0) * f) * g
}
/** The same as `cloud` in the shaders, so everything is in the same places. @internal */
export const cloud = (x: number, y: number): number =>
  noise(x, y) * 0.5 + noise(x * 2.1 + 7, y * 2.1 + 7) * 0.3 + noise(x * 4.3 + 19, y * 4.3 + 19) * 0.2

/** The lamps, and the night between them: `night` in the shaders, without its aurora. @internal */
export const nightAt = (x: number, y: number, z: number, into: Light): void => {
  const high = smooth(-0.3, 1, y)
  const first = smooth(0.845, 0.895, x * -0.4682 + y * 0.7491 + z * 0.4682)
  const second = smooth(0.91, 0.95, x * 0.9372 + y * 0.2466 - z * 0.2466)
  const third = smooth(0.93, 0.97, x * -0.9 + y * 0.0947 - z * 0.4263)
  const far = Math.exp(-((y * 7) ** 2))
  into[0] = 0.006 + 0.024 * high + first * 3.6 + second * 1.5 + third * 1.1 + far * 0.062
  into[1] = 0.014 + 0.056 * high + first * 4 + second * 2.4 + third * 1.8 + far * 0.086
  into[2] = 0.028 + 0.102 * high + first * 4.4 + second * 3.2 + third * 2.5 + far * 0.105
}

/** The sides of a hull one after another, four numbers each: that is much faster to go through. @internal */
export type Sides = Float64Array

/** @internal */
export const sidesOf = (hull: Hull): Sides => new Float64Array(hull.flat())

/** How far over a side a point is. */
const over = (sides: Sides, i: number, x: number, y: number, z: number): number =>
  (sides[i] ?? 0) * x + (sides[i + 1] ?? 0) * y + (sides[i + 2] ?? 0) * z - (sides[i + 3] ?? 0)

/** Which way it looks at a point of its outside, round between two sides. @internal */
export const facingAt = (sides: Sides, sharp: number, x: number, y: number, z: number, into: Way): void => {
  let nx = 0
  let ny = 0
  let nz = 0
  for (let i = 0; i < sides.length; i += 4) {
    const close = over(sides, i, x, y, z) * sharp
    if (close < -9) continue
    const share = Math.exp(close)
    nx += (sides[i] ?? 0) * share
    ny += (sides[i + 1] ?? 0) * share
    nz += (sides[i + 2] ?? 0) * share
  }
  const long = Math.sqrt(nx * nx + ny * ny + nz * nz) || 1
  into[0] = nx / long
  into[1] = ny / long
  into[2] = nz / long
}

/** How far a point is from the edge between the two closest sides. @internal */
export const edgeAt = (sides: Sides, x: number, y: number, z: number): number => {
  let first = -9
  let second = -9
  for (let i = 0; i < sides.length; i += 4) {
    const here = over(sides, i, x, y, z)
    if (here > first) {
      second = first
      first = here
    } else if (here > second) second = here
  }

  return first - second
}

/** Where a ray goes in, or comes out when `isOut`. */
const meet = (
  sides: Sides,
  isOut: boolean,
  x: number,
  y: number,
  z: number,
  dx: number,
  dy: number,
  dz: number
): number => {
  let at = isOut ? 99 : -99
  for (let i = 0; i < sides.length; i += 4) {
    const steep = (sides[i] ?? 0) * dx + (sides[i + 1] ?? 0) * dy + (sides[i + 2] ?? 0) * dz
    if (isOut ? steep < 1e-6 : steep > -1e-6) continue
    const t = -over(sides, i, x, y, z) / steep
    if (isOut ? t < at : t > at) at = t
  }

  return at
}
/** @internal */
export const enter = (sides: Sides, [x, y, z]: Vec, [dx, dy, dz]: Vec): number =>
  meet(sides, false, x, y, z, dx, dy, dz)
/** @internal */
export const leave = (sides: Sides, [x, y, z]: Vec, [dx, dy, dz]: Vec): number => meet(sides, true, x, y, z, dx, dy, dz)

/** A picture as light, with few points. @internal */
export interface Points {
  readonly size: number
  readonly light: Float32Array
}

/** @internal */
export const pointsOf = (context: CanvasRenderingContext2D): Points => {
  const { width: size } = context.canvas
  const { data } = context.getImageData(0, 0, size, size)
  const light = new Float32Array(size * size * 3)
  for (let i = 0; i < size * size; i++) {
    for (let c = 0; c < 3; c++) light[i * 3 + c] = toLinear((data[i * 4 + c] ?? 0) / 255)
  }

  return { size, light }
}

/** Between the four points that are closest. `u` and `v` run from 0 to 1, from the top left. */
const sample = ({ light, size }: Points, u: number, v: number, into: Light): void => {
  const x = clamp(u * size - 0.5, 0, size - 1.001)
  const y = clamp(v * size - 0.5, 0, size - 1.001)
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [f, g] = [x - i, y - j]
  const at = (j * size + i) * 3
  const under = at + size * 3
  for (let c = 0; c < 3; c++) {
    const upper = (light[at + c] ?? 0) * (1 - f) + (light[at + 3 + c] ?? 0) * f
    into[c] = upper * (1 - g) + ((light[under + c] ?? 0) * (1 - f) + (light[under + 3 + c] ?? 0) * f) * g
  }
}

/** @internal */
export interface Solid {
  readonly sides: Sides
  readonly isGem: boolean
  /** Half of the picture in it. */
  readonly half: number
  readonly matter: Matter
  readonly absorb: Rgb
  /** How much of the picture's colours the cold took. */
  readonly cold: number
  /** The picture as it is seen, and only its colours. */
  readonly picture: Points
  readonly spill: Points
}

const [seen, shine]: [Light, Light] = [[0, 0, 0], [0, 0, 0]]
const out: Way = [0, 0, 0]

/** What a ray sees that goes in at a point where the ice looks to `n`. `d` is the ray outside of it. @internal */
export const within = (
  { absorb, cold, half, isGem, matter, picture, sides, spill }: Solid,
  [x, y, z]: Readonly<Way>,
  [nx, ny, nz]: Readonly<Way>,
  [dx, dy, dz]: Readonly<Way>,
  into: Light
): void => {
  const toward = nx * dx + ny * dy + nz * dz
  const root = Math.sqrt(1 - bent * bent * (1 - toward * toward))
  let [vx, vy, vz] = [
    dx * bent - nx * (bent * toward + root),
    dy * bent - ny * (bent * toward + root),
    dz * bent - nz * (bent * toward + root)
  ]
  let [px, py, pz] = [x, y, z]
  let [r, g, b] = [1, 1, 1]
  into[0] = into[1] = into[2] = 0
  for (let bounce = 0; bounce < 2; bounce++) {
    const far = meet(sides, true, px, py, pz, vx, vy, vz)
    const t = -pz / vz
    const [mx, my] = [px + vx * t, py + vy * t]
    const e = Math.max(Math.abs(mx), Math.abs(my)) / half
    const meets = t > 1e-3 && t < far
    const [ox, oy] = [Math.max(0, Math.abs(mx) / half - 0.7), Math.max(0, Math.abs(my) / half - 0.7)]
    const on = !meets
      ? 0
      : isGem
      ? (e < 1 ? 1 : 0)
      : 1 - smooth(0.2, 1, Math.sqrt(ox * ox + oy * oy) / 0.3 + (cloud(mx * 5, my * 5) - 0.45) * 0.9)
    const until = on > 0.5 ? t : far
    if (!isGem) {
      const [hx, hy] = [px + vx * until * 0.5, py + vy * until * 0.5]
      const [ax, ay] = [Math.max(0, Math.abs(hx) - half * 0.8), Math.max(0, Math.abs(hy) - half * 0.8)]
      const k = until * Math.exp(-4.5 * Math.sqrt(ax * ax + ay * ay)) * 0.3
      sample(spill, clamp(hx / half, -0.8, 0.8) * 0.5 + 0.5, 0.5 - clamp(hy / half, -0.8, 0.8) * 0.5, seen)
      const white = matter.milk * 0.55 + 0.12 * (1 - on)
      into[0] += r * (seen[0] * k + white * matter.snow[0] * 0.27)
      into[1] += g * (seen[1] * k + white * matter.snow[1] * 0.35)
      into[2] += b * (seen[2] * k + white * matter.snow[2] * 0.4)
      r *= 1 - white * 0.7
      g *= 1 - white * 0.7
      b *= 1 - white * 0.7
    }
    const [kr, kg, kb] = [Math.exp(-absorb[0] * until), Math.exp(-absorb[1] * until), Math.exp(-absorb[2] * until)]
    into[0] += r * (1 - kr) * matter.body[0]
    into[1] += g * (1 - kg) * matter.body[1]
    into[2] += b * (1 - kb) * matter.body[2]
    r *= kr
    g *= kg
    b *= kb
    if (on > 0) {
      sample(picture, mx / half * 0.5 + 0.5, 0.5 - my / half * 0.5, seen)
      const grey = (0.299 * seen[0] + 0.587 * seen[1] + 0.114 * seen[2]) * 0.3
      into[0] += r * on * (seen[0] * (1 - cold) + (seen[0] * 0.7 + grey) * matter.chill[0] * cold)
      into[1] += g * on * (seen[1] * (1 - cold) + (seen[1] * 0.7 + grey) * matter.chill[1] * cold)
      into[2] += b * on * (seen[2] * (1 - cold) + (seen[2] * 0.7 + grey) * matter.chill[2] * cold)
      r *= 1 - on
      g *= 1 - on
      b *= 1 - on
    }
    if (Math.max(r, g, b) < 0.03) return
    px += vx * far
    py += vy * far
    pz += vz * far
    facingAt(sides, isGem ? 200 : 26, px, py, pz, out)
    const steep = vx * out[0] + vy * out[1] + vz * out[2]
    const inner = 1 - 1.31 * 1.31 * (1 - steep * steep)
    if (inner > 0) {
      const k = Math.sqrt(inner) - 1.31 * steep
      nightAt(vx * 1.31 + out[0] * k, vy * 1.31 + out[1] * k, vz * 1.31 + out[2] * k, shine)
      into[0] += r * shine[0]
      into[1] += g * shine[1]
      into[2] += b * shine[2]

      return
    }
    vx -= 2 * steep * out[0]
    vy -= 2 * steep * out[1]
    vz -= 2 * steep * out[2]
    px -= out[0] * 1e-3
    py -= out[1] * 1e-3
    pz -= out[2] * 1e-3
  }
  nightAt(vx, vy, vz, shine)
  into[0] += r * shine[0] * 0.5
  into[1] += g * shine[1] * 0.5
  into[2] += b * shine[2] * 0.5
}
