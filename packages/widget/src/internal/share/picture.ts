/** Makes the picture. It brings the 3D along, so it loads only once somebody wants to share. */
import type { Look } from "../look/look.ts"
import type { Face } from "../print/card.ts"
import { plans, printPoster } from "../print/poster.ts"
import { styles } from "../style/styles.ts"
import { fillTemplate, type Values } from "./template.ts"

/** @internal */
export const makePicture = async (look: Look, face: Face, values: Values): Promise<Blob> => {
  const { background, footer, image, shape, text, title } = look.appearance.share.picture
  const { card, height, width } = plans[shape]
  const write = (template: string | null) => template === null ? "" : fillTemplate(template, values)
  const { drawPortrait } = await styles[look.appearance.style].portrait()
  const portrait = await drawPortrait(look, face, {
    ...card,
    width,
    height,
    isLit: background === "light" && image === null
  })
  const poster = printPoster(
    look,
    shape,
    { title: write(title), text: write(text), footer: write(footer) },
    portrait
  )

  return new Promise((resolve, reject) => {
    poster.toBlob((blob) => blob === null ? reject(new Error("The picture could not be made.")) : resolve(blob))
  })
}
