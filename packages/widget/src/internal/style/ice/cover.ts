/** The ice drawn without the graphics card: for the button, for the moment before the stage is there, and for a browser that has no other way. */
import { makeCanvas } from "../../look/canvas.ts"
import { clamp, type Rgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { boxIn, unitOf } from "../../stage/layout.ts"
import { mix, smooth } from "../../stage/spring.ts"
import type { Cover } from "../styles.ts"
import {
  cloud,
  edgeAt,
  enter,
  facingAt,
  leave,
  nightAt,
  type Points,
  pointsOf,
  sidesOf,
  type Solid,
  within
} from "./flat.ts"
import { frostOf } from "./frost.ts"
import { block, half, hulls, type Vec } from "./hull.ts"
import { poses, scale } from "./layout.ts"
import { matterOf, mirrorOf, thicknessOf } from "./matter.ts"

/** Half of what is drawn: the ice, and a little around it, because its sides are not even. */
const reach = { w: 0.94, h: 1.06 } as const
/** It is worked out point by point on the click, so not at more points than this in height. A second later the stage is there. */
const tallest = 240
/** How far away the eye is, in units of the ice, on a screen of a common size. */
const eye = 11
const sun: Vec = [-0.3904, 0.7807, 0.488]

/** Bright light as film takes it. The shaders do the same. */
const film = (light: number): number => {
  const x = light * 0.92

  return clamp((x * (2.51 * x + 0.03)) / (x * (2.43 * x + 0.59) + 0.14))
}
/** What a picture has to be for film to show it as it is. */
const unfilm = (light: number): number => {
  const y = Math.min(light, 0.94)
  const [a, b] = [2.51 - 2.43 * y, 0.59 * y - 0.03]

  return (b + Math.sqrt(b * b + 0.56 * a * y)) / (2 * a) / 0.92
}
/** The steps between dark and light a screen can show: they are needed a million times. */
const steps = Float32Array.from({ length: 2049 }, (_, i) => film((i / 2048) ** 2 * 4) ** (1 / 2.2) * 255)
const onScreen = (light: number): number =>
  steps[Math.min(2048, Math.round(Math.sqrt(Math.max(0, light) / 4) * 2048))] ?? 0

const shrink = (source: HTMLCanvasElement, size: number): Points => {
  // In two steps, or the few points it ends with would each be from one place.
  const first = makeCanvas(size * 4, size * 4)
  first.context.drawImage(source, 0, 0, size * 4, size * 4)
  const { context } = makeCanvas(size, size, { willReadFrequently: true })
  context.imageSmoothingQuality = "high"
  context.drawImage(first.canvas, 0, 0, size, size)

  return pointsOf(context)
}

/** `far` is the frosted block seen in the button, with less frost and warmer colours, or it would only be a grey square there. */
type Kind = "sealed" | "far" | "awake"

const paintIce = (context: CanvasRenderingContext2D, look: Look, kind: Kind): void => {
  const { appearance: { ice }, artwork, id } = look
  const isGem = kind === "awake"
  const matter = matterOf(look)
  const { height, width } = context.canvas
  const picture = shrink(artwork.picture, isGem ? 160 : 30)
  if (isGem) { for (const [i, light] of picture.light.entries()) picture.light[i] = unfilm(light) }
  const clear = isGem ? 0.32 : 1
  const solid: Solid = {
    sides: sidesOf(isGem ? hulls.gem : hulls[ice.shape]),
    isGem,
    half: isGem ? half.gem : half.block,
    matter,
    absorb: matter.absorb.map((v) => v * clear) as unknown as Rgb,
    cold: isGem ? 0 : kind === "far" ? 0.25 : 0.8,
    picture,
    spill: isGem ? picture : shrink(artwork.picture, 8)
  }
  const { canvas: grown, context: crystals } = frostOf(ice.crystals, Math.min(0.999, height / 1024))
  const frost = isGem ? null : crystals.getImageData(0, 0, grown.width, grown.height).data
  const [mirrorX, mirrorY] = mirrorOf(id)
  const most = isGem ? 0 : thicknessOf(ice) * (kind === "far" ? 0.4 : 1)
  /** The crystals at a point of the front. */
  const crystalsAt = (x: number, y: number): number => {
    const column = Math.floor(clamp((x / block.w) * 0.5 * mirrorX + 0.5, 0, 0.999) * grown.width)
    const row = Math.floor(clamp(0.5 - y * 0.5 * mirrorY, 0, 0.999) * grown.height)

    return (frost?.[(row * grown.width + column) * 4] ?? 0) / 255
  }
  const image = context.createImageData(width, height)
  const { data } = image
  const from: Vec = [0, 0, eye]
  const n: [number, number, number] = [0, 0, 0]
  const seen: [number, number, number] = [0, 0, 0]
  const shine: [number, number, number] = [0, 0, 0]
  for (let row = 0; row < height; row++) {
    const sy = (0.5 - (row + 0.5) / height) * 2 * (isGem ? height / width : reach.h)
    for (let column = 0; column < width; column++) {
      const sx = ((column + 0.5) / width - 0.5) * 2 * (isGem ? 1 : reach.w)
      const long = Math.sqrt(sx * sx + sy * sy + eye * eye)
      const way: Vec = [sx / long, sy / long, -eye / long]
      const near = enter(solid.sides, from, way)
      const far = leave(solid.sides, from, way)
      if (near >= far) continue
      const [x, y, z] = [way[0] * near, way[1] * near, eye + way[2] * near]
      facingAt(solid.sides, isGem ? 200 : 26, x, y, z, n)
      const [nx, ny, nz] = n
      within(solid, [x, y, z], n, way, seen)
      const facing = -(nx * way[0] + ny * way[1] + nz * way[2])
      const mirrored = 0.02 + 0.98 * (1 - clamp(facing)) ** 5
      nightAt(way[0] + 2 * facing * nx, way[1] + 2 * facing * ny, way[2] + 2 * facing * nz, shine)
      let [old, thick, white, edge] = [0, 0, 0, 0]
      let lit = 0
      if (!isGem) {
        const [qx, qy] = [x + nx * (0.6 - z), y + ny * (0.6 - z)]
        old = smooth(0.62, 1.02, Math.max(Math.abs(qx), Math.abs(qy) * 0.94) + (cloud(qx * 4, qy * 4) - 0.5) * 0.5) *
          0.76
        const front = smooth(0.35, 0.75, nz)
        const grain = crystalsAt(x, y)
        const amount = front * most * (0.62 + 0.4 * cloud(x * 1.9 + 11, y * 1.9 + 11) + 0.75 * grain)
        thick = 1 - Math.exp(-1.55 * amount)
        white = 0.36 + 0.5 * grain - (crystalsAt(x + 0.006 * mirrorX, y - 0.005 * mirrorY) - grain) * 0.9
        lit = clamp(nx * sun[0] + ny * sun[1] + nz * sun[2])
        edge = Math.exp(-38 * edgeAt(solid.sides, x, y, z)) * 0.34
      }
      const at = (row * width + column) * 4
      for (let c = 0; c < 3; c++) {
        const snow = mix([0.26, 0.37, 0.47][c] ?? 0, [0.86, 1, 1.08][c] ?? 0, lit) * (matter.snow[c] ?? 0)
        const bare = (seen[c] ?? 0) * (1 - mirrored) + (shine[c] ?? 0) * mirrored + edge * snow
        data[at + c] = onScreen(mix(mix(bare, snow * 0.5, old * 0.6), snow * white, thick))
      }
      data[at + 3] = smooth(0, 0.035, far - near) * 255
    }
  }
  context.putImageData(image, 0, 0)
}

/** @internal */
export const cover: Cover = {
  small: { w: 170, h: 192 },
  printSmall: (context, look) => paintIce(context, look, "far"),
  printAwake: (context, look) => paintIce(context, look, "awake"),
  print: (context, look) => {
    const { height, width } = context.canvas
    const k = Math.min(1, tallest / height)
    const ice = makeCanvas(width * k, height * k)
    paintIce(ice.context, look, "sealed")
    context.clearRect(0, 0, width, height)
    context.imageSmoothingQuality = "high"
    context.drawImage(ice.canvas, 0, 0, width, height)
  },
  boxIn: (size) => {
    const k = scale * unitOf(size)

    return boxIn(size, poses.sealed.y * k, reach.w * 2 * k, reach.h * 2 * k)
  }
}
