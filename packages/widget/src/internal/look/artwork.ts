import { makeCanvas } from "./canvas.ts"
import { hexOf, type Lch, toLch } from "./colour.ts"
import { liftSubject } from "./lift.ts"
import { findColours } from "./palette.ts"
import { loadPicture } from "./pictures.ts"
import { randomFrom } from "./random.ts"

/** What the widget needs of an NFT's picture. Nothing is prepared by hand: it all comes from the pixels. @internal */
export interface Artwork {
  /** The whole picture, square. */
  readonly picture: HTMLCanvasElement
  /** Whoever is in it and the wall behind them, or `null` when nobody can be lifted out. */
  readonly figure: { readonly self: HTMLCanvasElement; readonly room: HTMLCanvasElement } | null
  /** Its colours, the strongest first. */
  readonly colours: ReadonlyArray<Lch>
  /** The colour behind whoever is in it. */
  readonly behind: Lch
}

const size = 720
const small = 72

/** Mostly solid, with the corners cut off. */
const hasClearCorners = (image: HTMLImageElement): boolean => {
  // Fine enough to see corners that are cut off by a few pixels.
  const side = 128
  const { context } = makeCanvas(side, side)
  context.drawImage(image, 0, 0, side, side)
  const { data } = context.getImageData(0, 0, side, side)
  let clear = 0
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) < 250) clear++

  return clear > 0 && clear < side * side * 0.06
}

/** Draws it whole on a square. A wide or tall piece keeps its shape, on a mount. */
const draw = (image: HTMLImageElement, side: number, mount: string) => {
  const { canvas, context } = makeCanvas(side, side, { willReadFrequently: true })
  // An SVG may have no size of its own.
  const w = image.naturalWidth || side
  const h = image.naturalHeight || side
  const isSquare = Math.abs(w / h - 1) < 0.03
  context.fillStyle = mount
  context.fillRect(0, 0, side, side)
  // Small art is pixel art: keep its corners.
  context.imageSmoothingEnabled = w >= 200
  context.imageSmoothingQuality = "high"
  if (isSquare) {
    // Rounded corners get filled by a larger copy underneath.
    if (hasClearCorners(image)) context.drawImage(image, -side * 0.12, -side * 0.12, side * 1.24, side * 1.24)
    context.drawImage(image, 0, 0, side, side)

    return { canvas, context, isSquare }
  }
  const scale = (side * 0.86) / Math.max(w, h)
  context.shadowColor = "rgb(0 0 0 / 0.35)"
  context.shadowBlur = side * 0.03
  context.shadowOffsetY = side * 0.012
  context.drawImage(image, (side - w * scale) / 2, (side - h * scale) / 2, w * scale, h * scale)
  context.shadowColor = "transparent"

  return { canvas, context, isSquare }
}

/** Whoever a site cut out itself, standing on the lower edge like the ones we lift out. `null` when nothing is clear around them. @internal */
export const standAlone = (image: HTMLImageElement, { behind, figure }: Artwork): Artwork["figure"] => {
  const { canvas, context } = makeCanvas(size, size, { willReadFrequently: true })
  const w = image.naturalWidth || size
  const h = image.naturalHeight || size
  const scale = size / Math.max(w, h)
  context.imageSmoothingEnabled = Math.max(w, h) >= 200
  context.imageSmoothingQuality = "high"
  context.drawImage(image, (size - w * scale) / 2, size - h * scale, w * scale, h * scale)
  const { data } = context.getImageData(0, 0, size, size)
  let clear = 0
  for (let i = 3; i < data.length; i += 4) if ((data[i] ?? 0) < 128) clear++
  // A picture that is only wide or tall is clear above it, and is still a whole picture.
  if (clear - (1 - (Math.min(w, h) * scale) / size) * size * size < size * size * 0.03) return null
  const wall = makeCanvas(1, 1)
  wall.context.fillStyle = hexOf(behind)
  wall.context.fillRect(0, 0, 1, 1)

  return { self: canvas, room: figure?.room ?? wall.canvas }
}

const middle = (pixels: Uint8ClampedArray, isWanted: (i: number) => boolean): Lch => {
  let [r, g, b, n] = [0, 0, 0, 0]
  for (let i = 0; i < pixels.length / 4; i++) {
    if (!isWanted(i)) continue
    r += pixels[i * 4] ?? 0
    g += pixels[i * 4 + 1] ?? 0
    b += pixels[i * 4 + 2] ?? 0
    n++
  }

  return n === 0 ? { l: 0.8, c: 0, h: 0 } : toLch([r / n / 255, g / n / 255, b / n / 255])
}

const isBorder = (i: number): boolean => {
  const [x, y] = [i % small, Math.floor(i / small)]

  return y < 5 || (y < small / 2 && (x < 5 || x > small - 6))
}

const read = (image: HTMLImageElement): Artwork => {
  const reduced = draw(image, small, "#e9eaee")
  const { data } = reduced.context.getImageData(0, 0, small, small)
  const rough = findColours(data, () => false)
  const { canvas: picture, isSquare } = draw(image, size, "#e9eaee")
  const lifted = isSquare ? liftSubject(picture) : null
  const behind = middle(data, isBorder)
  if (lifted === null) return { picture, figure: null, colours: rough, behind }
  const k = size / small
  const colours = findColours(
    data,
    (i) => lifted.isSubject(Math.floor((i % small) * k), Math.floor(Math.floor(i / small) * k))
  )

  return { picture, figure: { self: lifted.self, room: lifted.room }, colours, behind }
}

/** Stands in for a picture that is missing, or whose server does not let other websites read it. */
const drawNumber = (id: string, number: string): Artwork => {
  const random = randomFrom(id)
  const hue = random() * 360
  const { canvas, context } = makeCanvas(size, size)
  const wash = context.createLinearGradient(0, 0, size, size)
  wash.addColorStop(0, `oklch(0.72 0.15 ${hue})`)
  wash.addColorStop(1, `oklch(0.5 0.16 ${hue + 50})`)
  context.fillStyle = wash
  context.fillRect(0, 0, size, size)
  context.fillStyle = "rgb(255 255 255 / 0.12)"
  for (let i = 0; i < 5; i++) {
    context.beginPath()
    context.arc(random() * size, random() * size, 80 + random() * 190, 0, Math.PI * 2)
    context.fill()
  }
  context.fillStyle = "#fff"
  context.textAlign = "center"
  context.textBaseline = "middle"
  context.font = `700 ${Math.min(210, 1050 / number.length)}px sans-serif`
  context.fillText(number, size / 2, size / 2)
  const { data } = context.getImageData(0, 0, size, size)

  return { picture: canvas, figure: null, colours: findColours(data, () => false), behind: middle(data, () => true) }
}

const cache = new Map<string, Promise<Artwork>>()

/**
 * Reads an NFT's picture, from the first of its links that a page may read. An NFT without one gets a drawing of its number, because it
 * can still be woken.
 *
 * @internal
 */
export const readArtwork = (links: ReadonlyArray<string>, id: string, number: string): Promise<Artwork> => {
  const key = `${id} ${links.join(" ")}`
  const known = cache.get(key)
  if (known !== undefined) return known
  const reading = links.reduce<Promise<Artwork | null>>(
    (before, link) =>
      before.then((found) => found ?? loadPicture(link).then((image) => image === null ? null : read(image))),
    Promise.resolve(null)
  ).then((found) => found ?? drawNumber(id, number))
  cache.set(key, reading)

  return reading
}
