import { printPack, printSmallPack } from "../../print/pack.ts"

import type { Cover } from "../styles.ts"
import { placesIn } from "./layout.ts"

/** The closed pack. @internal */
export const cover: Cover = {
  printSmall: printSmallPack,
  print: printPack,
  boxIn: (size) => placesIn(size).closed
}
