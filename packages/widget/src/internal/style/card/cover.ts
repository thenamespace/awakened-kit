import { printPack, printSmallPack } from "../../print/pack.ts"
import type { Cover } from "../styles.ts"
import { placesIn } from "./layout.ts"

/** The closed pack. @internal */
export const cover: Cover = {
  small: { w: 132, h: 198 },
  printSmall: printSmallPack,
  printAwake: (context, { artwork: { picture } }) => {
    const { width } = context.canvas
    context.drawImage(picture, 0, 0, width, width)
  },
  print: printPack,
  boxIn: (size) => placesIn(size).closed
}
