import { makeCanvas } from "./canvas.ts"

// Colours on one row that differ by less than this are the same background.
const TOLERANCE = 44

/** Whoever was lifted out of a picture. @internal */
export interface Lifted {
  self: HTMLCanvasElement
  /** What was behind, one colour for each row. */
  room: HTMLCanvasElement
  isSubject: (x: number, y: number) => boolean
}

/**
 * Lifts whoever is drawn off a plain background, so they can stand clear of the card. Most collections draw one figure on a flat or
 * graded colour. Anything else, a scene or a generative piece, is left alone: `null`.
 *
 * @internal
 */
export function liftSubject(source: HTMLCanvasElement): Lifted | null {
  const { width: W, height: H } = source
  const context = source.getContext("2d")
  if (!context) return null
  const image = context.getImageData(0, 0, W, H)
  const px = image.data
  const at = (x: number, y: number, k: number) => px[(y * W + x) * 4 + k] ?? 0

  // The background is read off both sides. A figure may cover either near the
  // bottom, so a row takes the side that matches the row above it best.
  const rows = new Float32Array(H * 3)
  const INSET = 5
  let agree = 0
  const upper = Math.floor(H * 0.5)
  for (let y = 0; y < H; y++) {
    const left = [0, 1, 2].map((k) => at(INSET, y, k))
    const right = [0, 1, 2].map((k) => at(W - 1 - INSET, y, k))
    const last = y === 0 ? left : [0, 1, 2].map((k) => rows[(y - 1) * 3 + k] ?? 0)
    const gap = (a: ReadonlyArray<number>, b: ReadonlyArray<number>) =>
      a.reduce((sum, v, k) => sum + Math.abs(v - (b[k] ?? 0)), 0)
    if (y < upper && gap(left, right) < TOLERANCE) agree++
    const best = gap(left, last) <= gap(right, last) ? left : right
    // A sudden change is the figure reaching the edge: keep the colour above.
    const row = gap(best, last) < 26 ? best : last
    row.forEach((v, k) => (rows[y * 3 + k] = v))
  }
  if (agree < upper * 0.86) return null

  const isNear = (i: number) => {
    const r = Math.floor(i / W) * 3
    return Math.abs((px[i * 4] ?? 0) - (rows[r] ?? 0)) + Math.abs((px[i * 4 + 1] ?? 0) - (rows[r + 1] ?? 0)) +
        Math.abs((px[i * 4 + 2] ?? 0) - (rows[r + 2] ?? 0)) < TOLERANCE
  }
  // Fill in from the top and the sides; the bottom is where figures stand.
  const mask = new Uint8Array(W * H).fill(1)
  const queue: Array<number> = []
  const visit = (i: number) => {
    if (mask[i] === 1 && isNear(i)) {
      mask[i] = 0
      queue.push(i)
    }
  }
  for (let x = 0; x < W; x++) visit(x)
  for (let y = 0; y < H; y++) {
    visit(y * W)
    visit(y * W + W - 1)
  }
  for (let i = queue.pop(); i !== undefined; i = queue.pop()) {
    const x = i % W
    if (x > 0) visit(i - 1)
    if (x < W - 1) visit(i + 1)
    if (i >= W) visit(i - W)
    if (i < W * (H - 1)) visit(i + W)
  }
  keepLargeParts(mask, W, H, W * H * 0.0006)
  // Shave the rim, which is still half background.
  const kept = shave(shave(mask, W, H), W, H)
  const area = kept.reduce((sum, v) => sum + v, 0) / (W * H)
  if (area < 0.1 || area > 0.86) return null
  // Someone standing touches the bottom edge. A picture floating in a border does not.
  let feet = 0
  for (let x = 0; x < W; x++) feet += kept[(H - 3) * W + x] ?? 0
  if (feet < W * 0.08) return null

  bleed(px, kept, W, H)
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) px[(y * W + x) * 4 + 3] = softness(kept, x, y, W, H) * 255
  }
  const self = makeCanvas(W, H)
  self.context.putImageData(image, 0, 0)
  const room = makeCanvas(4, H)
  const wall = room.context.createImageData(4, H)
  for (let i = 0; i < 4 * H; i++) {
    const y = Math.floor(i / 4)
    wall.data.set([rows[y * 3] ?? 0, rows[y * 3 + 1] ?? 0, rows[y * 3 + 2] ?? 0, 255], i * 4)
  }
  room.context.putImageData(wall, 0, 0)
  return { self: self.canvas, room: room.canvas, isSubject: (x, y) => kept[y * W + x] === 1 }
}

/** Drops specks: signatures, dust, grain in the background. */
function keepLargeParts(mask: Uint8Array, W: number, H: number, least: number): void {
  const seen = new Uint8Array(W * H)
  for (let start = 0; start < W * H; start++) {
    if (mask[start] !== 1 || seen[start]) continue
    const part = [start]
    seen[start] = 1
    for (let n = 0; n < part.length; n++) {
      const i = part[n] ?? 0
      const x = i % W
      for (const j of [x > 0 ? i - 1 : -1, x < W - 1 ? i + 1 : -1, i - W, i + W]) {
        if (j < 0 || j >= W * H || seen[j] || mask[j] !== 1) continue
        seen[j] = 1
        part.push(j)
      }
    }
    if (part.length < least) { for (const i of part) mask[i] = 0 }
  }
}

function shave(mask: Uint8Array, W: number, H: number): Uint8Array {
  const next = mask.slice()
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x
      // Only a figure that goes on past the picture stays at its edge. A line along it is the picture's own border.
      const isInside = (x === 0 || mask[i - 1]) && (x === W - 1 || mask[i + 1]) && (y === 0 || mask[i - W]) &&
        (y === H - 1 || mask[i + W])
      if (!isInside) next[i] = 0
    }
  }
  return next
}

/** Runs the figure's own colour outward, so its soft edge shows no old background. */
function bleed(px: Uint8ClampedArray, mask: Uint8Array, W: number, H: number): void {
  let known = mask.slice()
  for (let pass = 0; pass < 5; pass++) {
    const next = known.slice()
    for (let y = 1; y < H - 1; y++) {
      for (let x = 1; x < W - 1; x++) {
        const i = y * W + x
        if (known[i]) continue
        const from = [i - 1, i + 1, i - W, i + W].find((j) => known[j] === 1)
        if (from === undefined) continue
        for (let k = 0; k < 3; k++) px[i * 4 + k] = px[from * 4 + k] ?? 0
        next[i] = 1
      }
    }
    known = next
  }
}

function softness(mask: Uint8Array, x: number, y: number, W: number, H: number): number {
  let sum = 0
  let count = 0
  for (let j = Math.max(0, y - 1); j <= Math.min(H - 1, y + 1); j++) {
    for (let i = Math.max(0, x - 1); i <= Math.min(W - 1, x + 1); i++) {
      sum += mask[j * W + i] ?? 0
      count++
    }
  }
  return sum / count
}
