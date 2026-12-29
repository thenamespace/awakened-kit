/** The ice drawn without the graphics card: for the button, for the moment before the stage is there, and for a browser that has no other way. */
import { makeCanvas } from "../../look/canvas.ts"
import { clamp, type Rgb, toGamma, toLinear } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { mix, smooth } from "../../stage/spring.ts"
import type { Cover } from "../styles.ts"
import { frostOf } from "./frost.ts"
import { placesIn } from "./layout.ts"
import { type Matter, matterOf, mirrorOf, thicknessOf } from "./matter.ts"
import { block, type Box3, hits, picture, slab } from "./shape.ts"
import { footTop } from "./words.ts"

type Context = CanvasRenderingContext2D

/** It is worked out point by point on the click, so not at more pixels than this in height. A second later the stage is there. */
const tallest = 480
/** Where the light over the stage comes from. */
const sun: Rgb = [-0.342, 0.781, 0.522]
/** Frost shows no more points than this across the picture under it. */
const blurred = 34
/** Polished ice, where only the room is seen in it. */
const glass: Rgb = [0.36, 0.5, 0.6]

/** `toGamma` for every step a screen can show: it is needed a million times. */
const gammas = Float32Array.from({ length: 4097 }, (_, i) => toGamma(i / 4096))
const onScreen = (light: number): number => gammas[Math.max(0, Math.min(4096, Math.round(light * 4096)))] ?? 0

const fract = (v: number) => v - Math.floor(v)
const hash = (x: number, y: number): number => {
  const [a, b] = [fract(x * 123.34), fract(y * 456.21)]
  const more = a * (a + 45.32) + b * (b + 45.32)

  return fract((a + more) * (b + more))
}
const noise = (x: number, y: number): number => {
  const [i, j] = [Math.floor(x), Math.floor(y)]
  const [u, v] = [x - i, y - j]
  const [f, g] = [u * u * (3 - 2 * u), v * v * (3 - 2 * v)]
  const upper = hash(i, j) * (1 - f) + hash(i + 1, j) * f

  return upper * (1 - g) + (hash(i, j + 1) * (1 - f) + hash(i + 1, j + 1) * f) * g
}
/** The same as `cloud` in the shaders, so the frost is as thick in the same places. */
const cloud = (x: number, y: number): number =>
  noise(x, y) * 0.5 + noise(x * 2.1 + 7, y * 2.1 + 7) * 0.3 + noise(x * 4.3 + 19, y * 4.3 + 19) * 0.2

/** The picture as it is seen through frost: few points, and each as light. */
const blur = (source: HTMLCanvasElement): ReadonlyArray<Rgb> => {
  const half = makeCanvas(blurred * 4, blurred * 4)
  half.context.drawImage(source, 0, 0, blurred * 4, blurred * 4)
  const { context } = makeCanvas(blurred, blurred, { willReadFrequently: true })
  context.drawImage(half.canvas, 0, 0, blurred, blurred)
  const { data } = context.getImageData(0, 0, blurred, blurred)
  const inside = (v: number) => clamp(v, 0, blurred - 1)
  /** With the points around it, or each of them would be seen as a square. */
  const around = (i: number, c: number): number => {
    const [x, y] = [i % blurred, Math.floor(i / blurred)]
    let sum = 0
    for (const dy of [-1, 0, 1]) {
      for (const dx of [-1, 0, 1]) {
        const share = (2 - Math.abs(dx)) * (2 - Math.abs(dy)) / 16
        sum += toLinear((data[(inside(y + dy) * blurred + inside(x + dx)) * 4 + c] ?? 0) / 255) * share
      }
    }

    return sum
  }

  return Array.from({ length: blurred * blurred }, (_, i): Rgb => [around(i, 0), around(i, 1), around(i, 2)])
}

/** What the cold leaves of a colour. */
const cold = ([r, g, b]: Rgb, { chill }: Matter): Rgb => {
  const grey = (0.299 * r + 0.587 * g + 0.114 * b) * 0.45

  return [(r * 0.55 + grey) * chill[0], (g * 0.55 + grey) * chill[1], (b * 0.55 + grey) * chill[2]]
}

/** How far a point is outside of a box with round corners. */
const outOf = (x: number, y: number, w: number, h: number, round: number): number => {
  const [p, q] = [Math.abs(x) - w + round, Math.abs(y) - h + round]

  return p > 0 && q > 0 ? Math.sqrt(p * p + q * q) - round : Math.max(p, q) - round
}

type Slant = readonly [x: number, y: number, z: number]

/** The way a chunk looks at a point of its front: `round` where nothing was hit off it. */
const hitAt = (x: number, y: number, round: Slant): Slant => {
  const z = block.d - block.round * (1 - round[2])
  for (const [nx, ny, nz, far] of hits) if (nx * x + ny * y + nz * z > far) return [nx, ny, nz]

  return round
}

/** What small dents take from its edge. */
const dented = 0.016

/** How far a point is outside of what the hits left of a chunk. They took more from its front than from behind that, so its middle is the edge. */
const outOfHits = (x: number, y: number): number =>
  Math.max(
    ...hits.map(([nx, ny, , far]) => (nx * x + ny * y - far) / Math.hypot(nx, ny))
  )

/** Round at the edges, as a ball is. */
const slantAt = (x: number, y: number, { h, round, w }: Box3): Slant => {
  const nx = (Math.sign(x) * Math.max(0, Math.abs(x) - w + round)) / round
  const ny = (Math.sign(y) * Math.max(0, Math.abs(y) - h + round)) / round

  return [nx, ny, Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny))]
}

/** `far` is the frosted block seen in the button, with less frost and warmer colours, or it would only be a grey square there. */
type Kind = "sealed" | "far" | "awake"

/** Where the points of a canvas are on the ice. */
interface Sheet {
  readonly width: number
  readonly height: number
  readonly box: Box3
  /** Pixels to one unit. */
  readonly k: number
}

/** How thick the frost is at each point, with one row more at the top and one column more at the right: for the slope of the last ones. */
const frostIn = ({ box, height, k, width }: Sheet, { appearance: { ice }, id }: Look, kind: Kind): Float32Array => {
  const [mirrorX, mirrorY] = mirrorOf(id)
  const most = thicknessOf(ice) * (kind === "far" ? 0.55 : 1)
  const { canvas, context } = frostOf(ice.crystals, Math.min(0.999, height / 1024))
  const { data } = context.getImageData(0, 0, canvas.width, canvas.height)
  /** Which point of the drawing is `at`, from -1 to 1 across the block. */
  const on = (at: number, count: number) => Math.floor(clamp(at * 0.5 + 0.5, 0, 0.999) * count)
  const thick = new Float32Array((width + 1) * (height + 1))
  let next = 0
  for (let row = -1; row < height; row++) {
    const y = (height / 2 - row - 0.5) / k
    const line = on(-y * mirrorY, canvas.height) * canvas.width
    for (let column = 0; column <= width; column++) {
      const x = (column + 0.5 - width / 2) / k
      const grain = (data[(line + on((x / block.w) * mirrorX, canvas.width)) * 4] ?? 0) / 255
      const mist = cloud(x * 1.9 + 11, y * 1.9 + 11)
      const rim = Math.exp(-5 * Math.max(0, Math.min(box.w - Math.abs(x), box.h - Math.abs(y))))
      const foot = kind === "awake" ? 1 - smooth(footTop - 0.03, footTop + 0.05, y - grain * 0.05 - mist * 0.07) : 0
      const deep = kind === "awake" ? foot * (0.55 + 0.35 * mist + 0.25 * rim) : most * (0.3 + 0.55 * mist + 0.55 * rim)
      thick[next++] = deep === 0 ? 0 : clamp(deep + grain * 0.55 * smooth(-0.05, 0.3, deep))
    }
  }

  return thick
}

/** What is seen of the picture through the frost at a point of the ice. */
const under = (soft: ReadonlyArray<Rgb>, x: number, y: number): Rgb => {
  const u = clamp(((x / picture.half) * 0.5 + 0.5) * blurred - 0.5, 0, blurred - 1.001)
  const v = clamp((0.5 - ((y - picture.y) / picture.half) * 0.5) * blurred - 0.5, 0, blurred - 1.001)
  const [f, g] = [u % 1, v % 1]
  const first = Math.floor(v) * blurred + Math.floor(u)
  // Between the four points that are closest.
  const [a, b, c, d] = [soft[first], soft[first + 1], soft[first + blurred], soft[first + blurred + 1]]
  if (a === undefined || b === undefined || c === undefined || d === undefined) return glass
  const [p, q, r, s] = [(1 - f) * (1 - g), f * (1 - g), (1 - f) * g, f * g]

  return [
    a[0] * p + b[0] * q + c[0] * r + d[0] * s,
    a[1] * p + b[1] * q + c[1] * r + d[1] * s,
    a[2] * p + b[2] * q + c[2] * r + d[2] * s
  ]
}

/** Fills the canvas with the ice: frosted over, or polished with only its foot in frost. */
const paintIce = (context: Context, look: Look, kind: Kind): void => {
  const isAwake = kind === "awake"
  const isChunk = !isAwake && look.appearance.ice.shape === "chunk"
  const { height, width } = context.canvas
  const box = isAwake ? slab : block
  const k = height / (box.h * 2)
  const matter = matterOf(look)
  const thick = frostIn({ width, height, box, k }, look, kind)
  const soft = blur(look.artwork.picture).map((colour): Rgb => {
    if (isAwake) return colour
    const [r, g, b] = cold(colour, matter)

    return kind === "far" ? [mix(r, colour[0], 0.65), mix(g, colour[1], 0.65), mix(b, colour[2], 0.65)] : [r, g, b]
  })
  context.clearRect(0, 0, width, height)
  if (isAwake) {
    const side = picture.half * 2 * k
    context.drawImage(look.artwork.picture, (width - side) / 2, height / 2 - (picture.y + picture.half) * k, side, side)
  }
  const image = context.getImageData(0, 0, width, height)
  const { data } = image
  const mist = isAwake ? 0.2 : 1 - Math.exp(-2 * box.d * matter.haze)
  const dimmed = matter.tint.map((tint) => Math.exp(-tint * box.d))
  const steep = 3.2 * 0.004 * k
  for (let row = 0; row < height; row++) {
    const y = (height / 2 - row - 0.5) / k
    for (let column = 0; column < width; column++) {
      const x = (column + 0.5 - width / 2) / k
      const out = outOf(x, y, box.w, box.h, box.round)
      // Its edge runs through the middle of some pixels.
      const covers = clamp(0.5 - (isChunk ? Math.max(out + dented, outOfHits(x, y)) : out) * k)
      if (covers <= 0) continue
      const here = (row + 1) * (width + 1) + column
      const frost = thick[here] ?? 0
      const round = slantAt(x, y, box)
      const [nx, ny, nz] = isChunk ? hitAt(x, y, round) : round
      const lx = nx + (frost - (thick[here + 1] ?? 0)) * steep
      const ly = ny + (frost - (thick[here - width - 1] ?? 0)) * steep
      const lit = clamp((lx * sun[0] + ly * sun[1] + nz * sun[2]) / Math.sqrt(lx * lx + ly * ly + nz * nz))
      const white = clamp(0.12 + (lit - 0.12) * 1.05 + frost * 0.16)
      const cover = 1 - Math.exp(-2.1 * frost)
      const shine = onScreen((0.02 + 0.98 * (1 - nz) ** 5) * (0.35 + 0.65 * (1 - cover)))
      const edge = outOf(x, y - picture.y, picture.half, picture.half, 0.03)
      const within = 1 - smooth(isAwake ? -0.006 : -0.05 - 0.11 * frost, 0.004, edge)
      const near = Math.exp(-3.5 * Math.max(0, edge)) * (isAwake ? 0.45 : 0.7)
      const solid = 1 - (1 - within) * (1 - mist) * 0.5
      const all = cover + solid * (1 - cover)
      const seen = under(soft, x, y)
      const to = (row * width + column) * 4
      for (let c = 0; c < 3; c++) {
        const colour = seen[c] ?? 0
        const own = (isAwake ? glass : matter.body)[c] ?? 0
        const beside = own + (colour - own) * near
        const ice = isAwake
          ? ((data[to + c] ?? 0) / 255) * within + onScreen(beside) * solid * (1 - within)
          : onScreen(colour * within * (dimmed[c] ?? 1) + beside * mist * (1 - within))
        const snow = onScreen(mix(matter.shade[c] ?? 0, matter.snow[c] ?? 0, white))
        data[to + c] = ((snow * cover + ice * (1 - cover) + shine * (1 - cover * 0.7)) / all) * 255
      }
      data[to + 3] = all * covers * 255
    }
  }
  context.putImageData(image, 0, 0)
}

/** @internal */
export const cover: Cover = {
  small: { w: 170, h: 198 },
  printSmall: (context, look) => paintIce(context, look, "far"),
  printAwake: (context, look) => paintIce(context, look, "awake"),
  print: (context, look) => {
    const { height, width } = context.canvas
    const k = Math.min(1, tallest / height)
    const ice = makeCanvas(width * k, height * k)
    paintIce(ice.context, look, "sealed")
    context.clearRect(0, 0, width, height)
    context.drawImage(ice.canvas, 0, 0, width, height)
  },
  boxIn: (size) => placesIn(size).closed
}
