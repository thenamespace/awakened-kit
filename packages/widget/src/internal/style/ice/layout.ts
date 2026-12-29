/** Where the ice stands at each step, and where the words in its frost are. */
import { cameraFor } from "../../gpu/camera.ts"
import { type Act, type Box, boxIn, type Places, type Size, unitOf, wordsIn } from "../../stage/layout.ts"
import { linesFor, nameLine, nameSize, sheets } from "./print.ts"
import { block, slab } from "./shape.ts"
import { fine, papers } from "./words.ts"

/** Its middle, and how high a block of 2 is there. The slab is a little lower than the block was. @internal */
export const poses: Readonly<Record<Act, { readonly y: number; readonly size: number }>> = {
  sealed: { y: 46, size: 350 },
  asleep: { y: 46, size: 350 },
  waking: { y: 38, size: 360 },
  naming: { y: 44, size: 378 },
  awake: { y: 44, size: 378 }
}

/** How far in front of the stage its middle is. @internal */
export const front = 10

/** @internal */
export const placesIn = (size: Size): Places => {
  const unit = unitOf(size)
  const { distance } = cameraFor(size.w, size.h)
  /** A box on its face, in the units of the ice. What is closer looks larger. */
  const on = (act: Act, deep: number, y: number, w: number, h: number): Box => {
    const pose = poses[act]
    const k = (pose.size / 2) * unit
    const larger = distance / (distance - front - deep * k)

    return boxIn(size, (pose.y * unit + y * k) * larger, w * 2 * k * larger, h * 2 * k * larger)
  }
  const awake = on("awake", slab.d, 0, slab.w, slab.h)
  const plate = on("naming", slab.d, papers.name.y, papers.name.w, papers.name.h)
  const point = plate.h / sheets.name.h

  return {
    closed: on("sealed", block.d, 0, block.w, block.h),
    awake,
    plate,
    writing: (look, name) => ({
      size: nameSize(look, name) * point,
      tracking: nameLine.tracking * point,
      align: "center",
      aside: 0,
      under: (sheets.name.h - nameLine.base - 26) * point
    }),
    fact: (index, count) => {
      const { base, step } = linesFor(count)
      const middle = papers.facts.y + papers.facts.h - (base - 16 + index * step) / fine

      return on("awake", slab.d, middle, papers.facts.w * 0.93, step / fine / 2)
    },
    flip: { x: awake.x + awake.w * 0.91, y: awake.y + awake.w * 0.09 },
    ...wordsIn(size)
  }
}
