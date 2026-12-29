/** Where the ice and the water are at each step, and where the words on them are. */
import { cameraFor } from "../../gpu/camera.ts"
import { type Act, type Box, boxIn, type Places, type Size, unitOf, wordsIn } from "../../stage/layout.ts"
import { block, gemHalf, table } from "./hull.ts"
import { fine, linesFor, nameLine, nameSize, papers, sheets } from "./print.ts"

/** Pixels to one unit of the lake, on a stage of its own size. @internal */
export const scale = 175

/** The middle of the ice, over that of the stage, and how large a unit of it is, both in units of the lake. @internal */
export const poses: Readonly<Record<Act, { readonly y: number; readonly size: number }>> = {
  sealed: { y: 0.33, size: 1 },
  asleep: { y: 0.33, size: 1 },
  waking: { y: 0.33, size: 1.02 },
  naming: { y: 0.55, size: 0.81 },
  awake: { y: 0.55, size: 0.81 }
}

/** How high the water stands. The block floats deep in it, and the crystal over it. @internal */
export const level = -0.6

/** The sheet the name is on: how far in front of the ice it stands, and where its middle is. @internal */
export const letters = { z: 0.5, y: level + papers.name.h * (nameLine.base / (sheets.name.h / 2) - 1) } as const

/** @internal */
export const placesIn = (size: Size): Places => {
  const unit = unitOf(size)
  const { distance } = cameraFor(size.w, size.h)
  const k = scale * unit
  /** A box that looks at the eye, in units of the lake. What is closer looks larger. */
  const on = (z: number, y: number, w: number, h: number): Box => {
    const larger = distance / (distance - z * k)

    return boxIn(size, y * k * larger, w * 2 * k * larger, h * 2 * k * larger)
  }
  const awake = poses.awake
  const crystal = on(table.front * awake.size, awake.y, gemHalf * awake.size, gemHalf * awake.size)
  const plate = on(letters.z, letters.y, papers.name.w, papers.name.h)
  const point = plate.h / sheets.name.h

  return {
    closed: on(block.d, poses.sealed.y, block.w, block.h),
    awake: crystal,
    plate,
    writing: (look, name) => ({
      size: nameSize(look, name) * point,
      tracking: nameLine.tracking * point,
      align: "center",
      aside: 0,
      under: (sheets.name.h - nameLine.base - 34) * point
    }),
    fact: (index, count) => {
      const { base, step } = linesFor(count)
      const middle = papers.facts.h - (base - 16 + index * step) / fine

      return on(
        table.back * awake.size,
        awake.y + middle * awake.size,
        papers.facts.w * 0.9 * awake.size,
        (step / fine / 2) * awake.size
      )
    },
    flip: { x: crystal.x + crystal.w * 0.93, y: crystal.y + crystal.h * 0.07 },
    ...wordsIn(size)
  }
}
