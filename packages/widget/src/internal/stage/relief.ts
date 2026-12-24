/** The shape of the sheet: ribbed seals, soft gathers running out of them, and what is pressed out of it. */
import type * as THREE from "three"

import { makeCanvas } from "../look/canvas.ts"
import type { Look } from "../look/look.ts"
import { printRelief } from "../print/pack.ts"
import { mix, smooth } from "./spring.ts"
import { textureOf } from "./textures.ts"

const width = 512
const height = 768
const seal = 0.074
const ribs = 6

const gathers = Array.from({ length: 15 }, (_, i) => {
  const r = Math.abs(Math.sin(i * 91.7) * 43758.5) % 1
  const q = Math.abs(Math.sin(i * 37.1) * 9631.2) % 1

  return {
    x: (Math.floor(i / 2) + 0.2 + r * 0.6) / 8,
    isTop: i % 2 === 0,
    reach: 0.2 + q * 0.2,
    width: 0.026 + r * 0.02,
    depth: 1.1 + q * 1.3
  }
})

const folds = (wrinkles: number): Float32Array => {
  const heights = new Float32Array(width * height)
  for (let y = 0; y < height; y++) {
    const v = y / height
    const inSeal = Math.max(1 - smooth(seal, seal + 0.006, v), smooth(1 - seal - 0.006, 1 - seal, v))
    const near = v < 0.5 ? v : 1 - v
    const rib = 0.8 * Math.cos((near / seal) * ribs * Math.PI * 2)
    for (let x = 0; x < width; x++) {
      let h = 0
      for (const gather of gathers) {
        const along = (gather.isTop ? v : 1 - v) - seal
        if (along < 0 || along > gather.reach) continue
        const d = (x / width - gather.x) / (gather.width * (1 + along * 3))
        h += Math.exp(-d * d) * gather.depth * smooth(0, 0.1, along) * (1 - smooth(0.04, gather.reach, along))
      }
      heights[y * width + x] = mix(h * wrinkles, rib, inSeal)
    }
  }

  return heights
}

/** The heights as the directions a sheet faces. */
const toNormals = (heights: Float32Array): HTMLCanvasElement => {
  const { canvas, context } = makeCanvas(width, height)
  const image = context.createImageData(width, height)
  const at = (x: number, y: number) =>
    heights[Math.min(height - 1, Math.max(0, y)) * width + Math.min(width - 1, Math.max(0, x))] ?? 0
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const nx = (at(x - 1, y) - at(x + 1, y)) * 2.3
      const ny = (at(x, y + 1) - at(x, y - 1)) * 2.3
      const n = Math.hypot(nx, ny, 1)
      image.data.set(
        [(nx / n / 2 + 0.5) * 255, (ny / n / 2 + 0.5) * 255, (1 / n / 2 + 0.5) * 255, 255],
        (y * width + x) * 4
      )
    }
  }
  context.putImageData(image, 0, 0)

  return canvas
}

// Nearly every pack is folded the same way, and working it out is slow.
const plain = new Map<number, HTMLCanvasElement>()

const plainRelief = (wrinkles: number): HTMLCanvasElement => {
  const known = plain.get(wrinkles)
  if (known !== undefined) return known
  const canvas = toNormals(folds(wrinkles))
  // A slider goes through many values, and only the last ones matter.
  if (plain.size > 8) plain.clear()
  plain.set(wrinkles, canvas)

  return canvas
}

/** How the sheet of a look is folded and pressed. @internal */
export const reliefOf = (look: Look): THREE.Texture => {
  const { emboss, wrinkles } = look.appearance.material
  const { context } = makeCanvas(width, height, { willReadFrequently: true })
  if (!printRelief(context, look)) return textureOf(plainRelief(wrinkles), false)
  const heights = folds(wrinkles)
  const { data } = context.getImageData(0, 0, width, height)
  const pressed = (x: number, y: number) => data[(y * width + x) * 4] ?? 0
  for (let y = 1; y < height - 1; y++) {
    for (let x = 1; x < width - 1; x++) {
      // Softened a little: a sheet cannot bend at a sharp edge.
      const soft = (pressed(x, y) * 2 + pressed(x - 1, y) + pressed(x + 1, y) + pressed(x, y - 1) + pressed(x, y + 1)) /
        6
      heights[y * width + x] = (heights[y * width + x] ?? 0) + (soft / 255) * emboss * 1.7
    }
  }

  return textureOf(toNormals(heights), false)
}
