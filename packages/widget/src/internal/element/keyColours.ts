import { lchOf } from "../look/colour.ts"
import type { Look } from "../look/look.ts"

/** The colours of what is pressed. It is the pack's own, unless that would be lost on the dark page. @internal */
export const keyOf = (look: Look | null): { readonly face: string; readonly ink: string } => {
  if (look === null) return { face: "#c6cad3", ink: "#17181c" }
  const { foil, ink, light } = look.palette
  if (lchOf(foil).l > 0.42) return { face: foil, ink }

  return { face: lchOf(ink).l > 0.7 && lchOf(ink).c > 0.05 ? ink : light, ink: "#17181c" }
}
