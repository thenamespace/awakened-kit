import { printPack, printSmallPack } from "../print/pack.ts"
import { placesIn } from "../stage/layout.ts"
import type { Cover } from "./styles.ts"

/** The closed pack. @internal */
export const cover: Cover = {
  printSmall: printSmallPack,
  print: printPack,
  boxIn: (size) => placesIn(size).pack
}
