/** Frost as it grows on a cold window: feathers from the edges inwards, stars, or only fine grain. Drawn once and shared by every block. */
import { type Canvas, makeCanvas } from "../../look/canvas.ts"
import { randomFrom } from "../../look/random.ts"
import { block } from "./shape.ts"

/** @internal */
export type Crystals = "ferns" | "stars" | "plain"

/** Points of the drawing to half of the block's height. */
const fine = 512
const [w, h] = [Math.round(block.w * 2 * fine), 2 * fine]

type Context = CanvasRenderingContext2D
type Random = () => number

interface Branch {
  readonly x: number
  readonly y: number
  /** Radians. */
  readonly a: number
  readonly long: number
}

/** Stems, twigs and needles: how wide they are, how bright, and how far apart what grows on them is. */
const kinds = [
  { wide: 2.6, light: 0.8, step: 9 },
  { wide: 1.5, light: 0.5, step: 6.5 },
  { wide: 0.9, light: 0.38, step: 0 }
] as const

/** A stem with twigs on both sides, and needles on those. They get shorter towards the tip, as ice does. */
const grow = (paths: ReadonlyArray<Path2D>, random: Random, { a, long, x, y }: Branch, level = 0): void => {
  const { step } = kinds[level] ?? kinds[2]
  const path = paths[level]
  const bend = (random() - 0.5) * (level === 0 ? 0.9 : 0.25)
  const steps = level === 2 ? 1 : Math.max(2, Math.round(long / 8))
  path?.moveTo(x, y)
  let [px, py, turn, next] = [x, y, a, step as number]
  for (let i = 1; i <= steps; i++) {
    const t = i / steps
    turn = a + bend * t
    px += Math.cos(turn) * (long / steps)
    py += Math.sin(turn) * (long / steps)
    path?.lineTo(px, py)
    if (step === 0 || t * long < next) continue
    next += step * (0.7 + random() * 0.6)
    const most = level === 0 ? Math.min(150, long * 0.42) : Math.min(42, long * 0.4)
    const side = Math.max(4, most * (1 - t) ** 0.7 * (0.75 + 0.5 * random()))
    for (const way of [-1, 1]) {
      grow(paths, random, { x: px, y: py, a: turn + way * (0.86 + random() * 0.2), long: side }, level + 1)
    }
  }
}

/** Each on its own, so where two meet they pile up. */
const feather = (context: Context, random: Random, branch: Branch): void => {
  const paths = kinds.map(() => new Path2D())
  grow(paths, random, branch)
  for (const [i, { light, wide }] of kinds.entries()) {
    const path = paths[i]
    if (path === undefined) continue
    context.lineWidth = wide
    context.globalAlpha = light
    context.stroke(path)
  }
}

const draw: Readonly<Record<Crystals, (context: Context, random: Random) => void>> = {
  ferns: (context, random) => {
    const around = 2 * (w + h)
    for (let i = 0; i < 15; i++) {
      // Anywhere on the edge, and looking in at a slant.
      const at = ((i + random() * 0.8) / 15) * around
      const slant = (random() - 0.5) * 1.5
      const [x, y, a] = at < w
        ? [at, 0, Math.PI / 2]
        : at < w + h
        ? [w, at - w, Math.PI]
        : at < 2 * w + h
        ? [at - w - h, h, -Math.PI / 2]
        : [0, at - 2 * w - h, 0]
      feather(context, random, { x, y, a: a + slant, long: 260 + random() * 420 })
    }
  },
  stars: (context, random) => {
    for (let i = 0; i < 46; i++) {
      const [x, y, turn, long] = [random() * w, random() * h, random() * 1.05, 34 + random() ** 2 * 150]
      for (let arm = 0; arm < 6; arm++) feather(context, random, { x, y, a: turn + (arm * Math.PI) / 3, long })
    }
  },
  plain: () => undefined
}

const known = new Map<string, Canvas>()

/**
 * How thick the crystals are at each point, as light. `k` is how large they are drawn: less than 1 is for a flat picture, and takes less time.
 *
 * @internal
 */
export const frostOf = (crystals: Crystals, k = 1): Canvas => {
  const name = `${crystals} ${k}`
  const drawn = known.get(name)
  if (drawn !== undefined) return drawn
  const made = makeCanvas(w * k, h * k, { willReadFrequently: k < 1 })
  const { context } = made
  context.fillStyle = "#000"
  context.fillRect(0, 0, made.canvas.width, made.canvas.height)
  context.setTransform(k, 0, 0, k, 0, 0)
  context.globalCompositeOperation = "lighter"
  context.strokeStyle = "#8a8a8a"
  context.lineCap = "round"
  draw[crystals](context, randomFrom(`frost ${crystals}`))
  known.set(name, made)

  return made
}
