/** Where the pack and the card stand at each step. */
import { nameLine, nameSize } from "../../print/card.ts"
import { factLine } from "../../print/facts.ts"
import { card, pack } from "../../print/measures.ts"
import { type Act, boxIn, type Places, type Size, unitOf, wordsIn } from "../../stage/layout.ts"

const packScale = 1.08
/** @internal */
export const packY = 44

/** @internal */
export const poses: Readonly<Record<Act, { readonly y: number; readonly size: number }>> = {
  sealed: { y: 44, size: 352 },
  asleep: { y: 44, size: 352 },
  waking: { y: 30, size: 366 },
  naming: { y: 44, size: 372 },
  awake: { y: 44, size: 372 }
}

/** @internal */
export const packUnitOf = (size: Size): number => unitOf(size) * packScale

/** @internal */
export const placesIn = (size: Size): Places => {
  const unit = unitOf(size)
  const packUnit = packUnitOf(size)
  const cardIn = ({ size: h, y }: typeof poses[Act]) => boxIn(size, y * unit, ((h * card.w) / card.h) * unit, h * unit)
  const awake = cardIn(poses.awake)
  const named = cardIn(poses.naming)
  const k = named.w / card.w

  return {
    // Without its tab.
    closed: boxIn(size, packY * unit, pack.w * packUnit, pack.h * packUnit),
    awake,
    plate: { ...named, y: named.y + named.h - card.plate * k, h: card.plate * k },
    writing: (look, name) => ({
      size: nameSize(look, name) * k,
      tracking: nameLine.tracking * k,
      align: "left",
      aside: nameLine.x * k,
      under: card.plate * k * 0.36
    }),
    fact: (index) => ({
      x: awake.x + factLine.x * k,
      y: awake.y + (factLine.base + index * factLine.step - factLine.over) * k,
      w: awake.w - factLine.x * 2 * k,
      h: factLine.step * k
    }),
    flip: { x: awake.x + awake.w * 0.9, y: awake.y + awake.w * 0.1 },
    ...wordsIn(size)
  }
}
