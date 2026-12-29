/**
 * Lifts whoever is drawn off a plain background, so they can stand clear of the card or sit in their egg. Most collections draw one figure on
 * a flat or graded wall. Anything else, a scene or a generative piece, is left alone.
 */
import { makeCanvas } from "./canvas.ts"

/** Whoever was lifted out of a picture. @internal */
export interface Lifted {
  readonly self: HTMLCanvasElement
  /** What was behind: for each row, from the left to the right. */
  readonly room: HTMLCanvasElement
  readonly isSubject: (x: number, y: number) => boolean
}

type Mask = Uint8Array<ArrayBuffer>
type Pixels = Uint8ClampedArray

interface Size {
  readonly w: number
  readonly h: number
}

/** Colours that differ by less than this are the same wall. A colour is three numbers up to 255, and these are the sum of how far each is off. */
const same = 44
/** A graded wall goes on where the next pixel differs by less than this, as long as it is not `far` from the wall's own colour. */
const smooth = 7
const far = 170
/** The colour of a wall changes no faster than this from one row to the next. More is somebody reaching the edge of the picture. */
const sudden = 26
/** The wall is read this far inside the picture, past any line along its edge. */
const inset = 5
/** The columns of the picture of the wall. */
const roomWidth = 16

const apart = (px: Pixels, i: number, j: number): number =>
  Math.abs((px[i * 4] ?? 0) - (px[j * 4] ?? 0)) + Math.abs((px[i * 4 + 1] ?? 0) - (px[j * 4 + 1] ?? 0)) +
  Math.abs((px[i * 4 + 2] ?? 0) - (px[j * 4 + 2] ?? 0))

/** The wall as it is seen along one side. It starts below the corner, which can be round, and goes up and down from there. */
const readSide = (px: Pixels, { h, w }: Size, x: number): Float32Array => {
  const rows = new Float32Array(h * 3)
  const read = (y: number, from: number) => {
    const before = (k: number) => rows[from * 3 + k] ?? 0
    const here = (k: number) => px[(y * w + x) * 4 + k] ?? 0
    const step = Math.abs(here(0) - before(0)) + Math.abs(here(1) - before(1)) + Math.abs(here(2) - before(2))
    for (let k = 0; k < 3; k++) rows[y * 3 + k] = y !== from && step > sudden ? before(k) : here(k)
  }
  const first = Math.floor(h * 0.1)
  read(first, first)
  for (let y = first - 1; y >= 0; y--) read(y, y + 1)
  for (let y = first + 1; y < h; y++) read(y, y - 1)

  return rows
}

/** The colour the wall has at a place, from both of its sides. */
type Wall = (x: number, y: number, k: number) => number

const readWall = (px: Pixels, size: Size): Wall => {
  const left = readSide(px, size, inset)
  const right = readSide(px, size, size.w - 1 - inset)

  return (x, y, k) => {
    const from = left[y * 3 + k] ?? 0

    return from + ((right[y * 3 + k] ?? 0) - from) * (x / (size.w - 1))
  }
}

/** Everything the wall does not reach from the top and the sides. The bottom is where figures stand. */
const fillIn = (px: Pixels, { h, w }: Size, wall: Wall): Mask => {
  const mask = new Uint8Array(w * h).fill(1)
  const queue: Array<number> = []
  const off = (i: number) => {
    const [x, y] = [i % w, Math.floor(i / w)]

    return Math.abs((px[i * 4] ?? 0) - wall(x, y, 0)) + Math.abs((px[i * 4 + 1] ?? 0) - wall(x, y, 1)) +
      Math.abs((px[i * 4 + 2] ?? 0) - wall(x, y, 2))
  }
  const visit = (i: number, from: number) => {
    if (mask[i] !== 1) return
    const gap = off(i)
    if (gap >= same && (from === i || gap >= far || apart(px, i, from) >= smooth)) return
    mask[i] = 0
    queue.push(i)
  }
  const start = (x: number, y: number) => visit(y * w + x, y * w + x)
  for (let x = 0; x < w; x++) {
    start(x, 0)
    start(x, inset)
  }
  for (let y = 0; y < h; y++) for (const x of [0, inset, w - 1 - inset, w - 1]) start(x, y)
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    const x = i % w
    if (x > 0) visit(i - 1, i)
    if (x < w - 1) visit(i + 1, i)
    if (i >= w) visit(i - w, i)
    if (i < w * (h - 1)) visit(i + w, i)
  }

  return mask
}

/** Takes one pixel off all round: that is still half wall. */
const shave = (mask: Mask, { h, w }: Size): Mask =>
  mask.map((is, i) => {
    const [x, y] = [i % w, Math.floor(i / w)]
    // Only a figure that goes on past the picture stays at its edge. A line along it is the picture's own border.
    const isInside = (x === 0 || mask[i - 1] === 1) && (x === w - 1 || mask[i + 1] === 1) &&
      (y === 0 || mask[i - w] === 1) && (y === h - 1 || mask[i + w] === 1)

    return isInside ? is : 0
  })

interface Part {
  readonly pixels: ReadonlyArray<number>
  /** It is cut off by the top or a side of the picture. */
  readonly isCut: boolean
}

const partsOf = (mask: Mask, { h, w }: Size): ReadonlyArray<Part> => {
  const seen = new Uint8Array(w * h)
  const parts: Array<Part> = []
  for (let first = 0; first < w * h; first++) {
    if (mask[first] !== 1 || seen[first] === 1) continue
    const pixels = [first]
    let isCut = false
    seen[first] = 1
    for (const i of pixels) {
      const x = i % w
      isCut ||= x === 0 || x === w - 1 || i < w
      for (const j of [x > 0 ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) {
        if (j < 0 || j >= w * h || seen[j] === 1 || mask[j] !== 1) continue
        seen[j] = 1
        pixels.push(j)
      }
    }
    parts.push({ pixels, isCut })
  }

  return parts.sort((a, b) => b.pixels.length - a.pixels.length)
}

const mostCuts = 5

/** How often the top and the upper sides cut it off. Lines on a wall go on past the picture in many places, and somebody in a few. */
const cutsOf = ({ pixels }: Part, { h, w }: Size): number => {
  // Once round: up the left side, along the top and down the right one.
  const edge = new Uint8Array(h * 2 + w)
  for (const i of pixels) {
    const [x, y] = [i % w, Math.floor(i / w)]
    if (y > h * 0.45) continue
    if (x === 0) edge[h - 1 - y] = 1
    if (y === 0) edge[h + x] = 1
    if (x === w - 1) edge[h + w + y] = 1
  }

  return edge.reduce((cuts, is, i) => cuts + (is === 1 && edge[i - 1] !== 1 ? 1 : 0), 0)
}

/**
 * Keeps the figure and what floats beside it, such as a halo or smoke. Dust goes, and so do shapes that come in from the edge: they belong
 * to the wall. `null` when what is left does not look like one figure.
 */
const keepFigure = (mask: Mask, size: Size): Mask | null => {
  const all = size.w * size.h
  const [figure, ...others] = partsOf(mask, size)
  if (figure === undefined) return null
  const area = figure.pixels.length / all
  if (area < 0.08 || area > 0.86) return null
  const beside = others.filter(({ isCut, pixels }) => !isCut && pixels.length > all * 0.0006)
  // A wall with a drawing on it falls apart into many things, and so does a scene.
  if (beside.reduce((sum, { pixels }) => sum + pixels.length, 0) > figure.pixels.length * 0.35) return null
  let [least, most, top, bottom] = [size.w, 0, size.h, 0]
  for (const i of figure.pixels) {
    const [x, y] = [i % size.w, Math.floor(i / size.w)]
    least = Math.min(least, x)
    most = Math.max(most, x)
    top = Math.min(top, y)
    bottom = Math.max(bottom, y)
  }
  if (cutsOf(figure, size) > mostCuts) return null
  // A picture in a frame fills its box.
  if (figure.pixels.length > (most - least + 1) * (bottom - top + 1) * 0.93) return null
  const kept = new Uint8Array(all)
  for (const { pixels } of [figure, ...beside]) for (const i of pixels) kept[i] = 1

  return kept
}

/** Runs the figure's own colour outward, so its soft edge shows no old wall. */
const bleed = (px: Pixels, mask: Mask, { h, w }: Size): void => {
  let known = mask
  for (let pass = 0; pass < 5; pass++) {
    const next = known.slice()
    for (let y = 1; y < h - 1; y++) {
      for (let x = 1; x < w - 1; x++) {
        const i = y * w + x
        if (known[i] === 1) continue
        const from = known[i - 1] === 1
          ? i - 1
          : known[i + 1] === 1
          ? i + 1
          : known[i - w] === 1
          ? i - w
          : known[i + w] === 1
          ? i + w
          : null
        if (from === null) continue
        px.copyWithin(i * 4, from * 4, from * 4 + 3)
        next[i] = 1
      }
    }
    known = next
  }
}

/** How much of the pixels around a place belongs to the figure. */
const softness = (mask: Mask, x: number, y: number, { h, w }: Size): number => {
  let [sum, count] = [0, 0]
  for (let j = Math.max(0, y - 1); j <= Math.min(h - 1, y + 1); j++) {
    for (let i = Math.max(0, x - 1); i <= Math.min(w - 1, x + 1); i++) {
      sum += mask[j * w + i] ?? 0
      count++
    }
  }

  return sum / count
}

/** A wall by itself, to stand a figure in front of. */
const paintRoom = ({ h }: Size, wall: (part: number, y: number, k: number) => number): HTMLCanvasElement => {
  const { canvas, context } = makeCanvas(roomWidth, h)
  const paint = context.createImageData(roomWidth, h)
  for (let i = 0; i < roomWidth * h; i++) {
    const [part, y] = [(i % roomWidth) / (roomWidth - 1), Math.floor(i / roomWidth)]
    paint.data.set([wall(part, y, 0), wall(part, y, 1), wall(part, y, 2), 255], i * 4)
  }
  context.putImageData(paint, 0, 0)

  return canvas
}

/** `null` when nobody can be told from what is behind them. @internal */
export const liftSubject = (source: HTMLCanvasElement): Lifted | null => {
  const size = { w: source.width, h: source.height }
  const { h, w } = size
  const context = source.getContext("2d")
  if (context === null) return null
  const image = context.getImageData(0, 0, w, h)
  const wall = readWall(image.data, size)
  const kept = keepFigure(shave(shave(fillIn(image.data, size, wall), size), size), size)
  if (kept === null) return null
  bleed(image.data, kept, size)
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) image.data[(y * w + x) * 4 + 3] = softness(kept, x, y, size) * 255
  }
  const self = makeCanvas(w, h)
  self.context.putImageData(image, 0, 0)

  return {
    self: self.canvas,
    room: paintRoom(size, (part, y, k) => wall(part * (w - 1), y, k)),
    isSubject: (x, y) => kept[y * w + x] === 1
  }
}
