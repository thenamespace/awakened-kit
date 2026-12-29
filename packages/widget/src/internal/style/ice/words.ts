/** Where words are wiped through the frost: the name at the foot, and the facts on the back. A unit is half of the block's height. */
import { picture, slab } from "./shape.ts"

/** Points of the drawings to one unit. @internal */
export const fine = 640

/** The frost at the foot goes up to here, and ends in crystals. @internal */
export const footTop = picture.y - picture.half - 0.035

/** Half of each drawing, and where its middle is. @internal */
export const papers = {
  name: { w: slab.w, h: (footTop + slab.h) / 2, y: (footTop - slab.h) / 2 },
  facts: { w: slab.w, h: 0.62, y: 0 }
} as const
