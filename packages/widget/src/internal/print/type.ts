import type { Look } from "../look/look.ts"

/** The widget's own font, as it is registered on the page. @internal */
export const ownFont = "Awakened Sans"

const loading = new Map<string, Promise<void>>()

const loadOwn = (): Promise<void> => {
  const known = loading.get(ownFont)
  if (known !== undefined) return known
  const face = new FontFace(
    ownFont,
    `url(${new URL("../../../assets/fonts/instrument-sans.woff2", import.meta.url).href}) format("woff2")`,
    { weight: "400 700", stretch: "75% 100%" }
  )
  // Without the font the texts use the system's, which is no reason to stop.
  const done = face.load().then((loaded) => void document.fonts.add(loaded), () => undefined)
  loading.set(ownFont, done)

  return done
}

/** Waits for the fonts a look is set in. @internal */
export const loadFonts = async (font: string | null): Promise<void> => {
  await loadOwn()
  // The site loads its own font. This waits until it can be drawn with.
  if (font !== null) await document.fonts.load(`700 40px ${font}`).catch(() => [])
}

/** @internal */
export interface Type {
  readonly font: (weight: number, size: number) => string
  /** The weight of titles. */
  readonly weight: number
  readonly write: (text: string) => string
}

/** @internal */
export const typeOf = ({ appearance: { print } }: Look): Type => ({
  font: (weight, size) => `${weight} ${size}px ${print.font === null ? "" : `${print.font}, `}"${ownFont}", sans-serif`,
  weight: print.weight,
  write: (text) =>
    print.letters === "upper" ? text.toLocaleUpperCase() : print.letters === "lower" ? text.toLocaleLowerCase() : text
})

/** Sets the largest size, up to `size`, at which the text fits in `width`, and answers it. @internal */
export const fit = (
  context: CanvasRenderingContext2D,
  text: string,
  font: (size: number) => string,
  size: number,
  width: number
): number => {
  let fitting = size
  context.font = font(fitting)
  while (fitting > 8 && context.measureText(text).width > width) {
    fitting -= fitting > 60 ? 2 : 1
    context.font = font(fitting)
  }

  return fitting
}

/** Fills `{nft}`, `{collection}` and `{id}` in. @internal */
export const fill = (text: string, { collection, number, title }: Look): string =>
  text.replaceAll("{nft}", title).replaceAll("{collection}", collection).replaceAll("{id}", number)
