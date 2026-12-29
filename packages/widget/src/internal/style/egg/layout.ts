/** Where the egg stands at each step, and where the labels on it are. */
import { cameraFor } from "../../gpu/camera.ts"
import { type Act, type Box, boxIn, type Places, type Size, unitOf, wordsIn } from "../../stage/layout.ts"
import { labels } from "./labels.ts"
import { linesFor, nameLine, nameSize, papers } from "./print.ts"
import { radiusAt } from "./shape.ts"

/** The middle of the whole egg, and its height. What is left of it later stands where it stood. @internal */
export const poses: Readonly<Record<Act, { readonly y: number; readonly size: number }>> = {
  sealed: { y: 40, size: 360 },
  asleep: { y: 40, size: 360 },
  waking: { y: 32, size: 372 },
  naming: { y: 34, size: 370 },
  awake: { y: 34, size: 370 }
}

/** The back is read from closer by: how much larger it is then, how much higher, and how far it leans back. @internal */
export const near = { size: 1.36, y: 50, lean: labels.facts.lean } as const

/** How far it leans to the front while it can be looked into. @internal */
export const lean = { closed: 0.03, open: labels.name.lean } as const

/** How far in front of the stage it stands. @internal */
export const front = 20

/**
 * Finds a point of a label on the stage: `x` and `y` are in the units of the egg, as it is seen from the front. It answers how many pixels
 * that is from the middle. The shell is round, so what is closer looks larger.
 */
const seeing = (size: Size, { bow, lean }: typeof labels[keyof typeof labels], k: number, middle: number) => {
  const { distance } = cameraFor(size.w, size.h)
  const [c, s] = [Math.cos(lean), Math.sin(lean)]

  return (x: number, y: number): { readonly x: number; readonly y: number } => {
    // Halfway to its end is as good as all of it.
    const half = x / 2
    const at = y + bow * half * half
    let depth = 0
    // From the bottom up, and the closest one that is seen there is the one.
    for (let up = -0.999; up < 1; up += 0.004) {
      const z = Math.sqrt(Math.max(0, radiusAt(up) ** 2 - half * half))
      if (Math.abs(up * c - z * s - at) < 0.005) depth = Math.max(depth, up * s + z * c)
    }
    const larger = distance / (distance - front - depth * k)

    return { x: x * k * larger, y: (middle + at * k) * larger }
  }
}

/** The box between two corners of a label. */
const between = (size: Size, see: ReturnType<typeof seeing>, w: number, top: number, bottom: number): Box => {
  const [high, low] = [see(w, top), see(w, bottom)]

  return boxIn(size, (high.y + low.y) / 2, high.x + low.x, high.y - low.y)
}

/** @internal */
export const placesIn = (size: Size): Places => {
  const unit = unitOf(size)
  const wide = radiusAt(-0.17) * 2
  const { awake: { size: h, y }, sealed } = poses
  const { facts, name } = labels
  const k = (h / 2) * unit
  const onFront = seeing(size, name, k, y * unit)
  const plate = between(size, onFront, name.w * 0.86, name.y + name.h, name.y - name.h)
  // Its text is as large as the label is there.
  const point = plate.h / papers.name.h
  // The back, as close as it comes.
  const onBack = seeing(size, facts, k * near.size, (y + near.y) * unit)
  const line = (facts.w * 2) / papers.facts.w
  // Its outline is seen from closer by, too.
  const { distance } = cameraFor(size.w, size.h)
  const tallest = sealed.size * unit
  const outline = distance / Math.sqrt((distance - front) ** 2 - (tallest / 2) ** 2)
  const tall = papers.facts.h

  return {
    closed: boxIn(size, sealed.y * unit * outline, (wide * tallest * outline) / 2, tallest * outline),
    // From over the head to the foot of the shell.
    awake: boxIn(size, (y + 8) * unit, wide * k * 1.06, h * unit * 1.1),
    plate,
    writing: (look, text) => ({
      size: nameSize(look, text) * point,
      tracking: nameLine.tracking * point,
      align: "center",
      aside: 0,
      under: (papers.name.h - nameLine.base - 26) * point
    }),
    fact: (index, count) => {
      const { base, step } = linesFor(count)
      const middle = facts.y - (base - 16 + index * step - tall / 2) * line
      const half = (step / 2) * line

      return between(size, onBack, facts.w * 0.94, middle + half, middle - half)
    },
    flip: { x: size.w / 2 + wide * k * 0.43, y: boxIn(size, (y - h * 0.24) * unit, 0, 0).y },
    ...wordsIn(size)
  }
}
