/** What a warm finger does to the frost: where it was wiped away, how much of the picture that shows, and the water that runs from there. */
import { type Texture, textureOf } from "../../gpu/texture.ts"
import { numbers } from "../../gpu/uniforms.ts"
import { makeCanvas } from "../../look/canvas.ts"
import { mostDrops } from "./iceShader.ts"
import { block, picture } from "./shape.ts"

/** @internal */
export interface Spot {
  readonly x: number
  readonly y: number
}

interface Drop {
  x: number
  y: number
  r: number
  /** How fast it runs. It stops and goes on. */
  v: number
  rest: number
}

const map = { w: 220, h: 256 } as const
/** Half as wide as what a finger wipes. @internal */
export const finger = 0.21
/** The picture in small squares, to know how much of it was wiped. */
const cells = 14

const point = ({ x, y }: Spot): readonly [number, number] => [
  (x / block.w / 2 + 0.5) * map.w,
  (0.5 - y / 2) * map.h
]

/** @internal */
export const createWipe = () => {
  const { canvas, context } = makeCanvas(map.w, map.h)
  const texture = textureOf(canvas)
  const uDrops = numbers(mostDrops * 4, 0)
  let drops: ReadonlyArray<Drop> = []
  let wiped = new Set<number>()

  const stroke = (from: Spot, to: Spot, half: number, strength: number) => {
    const wide = (half * map.h) / 2
    context.lineCap = "round"
    // Soft at its edges: a few strokes on top of each other.
    for (const [part, alpha] of [[1.25, 0.16], [1, 0.3], [0.78, 0.6], [0.5, 1]] as const) {
      context.strokeStyle = `rgb(255 0 0 / ${alpha * strength})`
      context.lineWidth = wide * 2 * part
      context.beginPath()
      context.moveTo(...point(from))
      context.lineTo(...point(to))
      context.stroke()
    }
    texture.touch()
  }
  const show = () => {
    uDrops.value = Array.from({ length: mostDrops }, (_, i) => drops[i])
      .flatMap((drop) => drop === undefined ? [0, 0, 0, 0] : [drop.x, drop.y, drop.r, Math.min(1.2, drop.v * 2.4)])
  }

  return {
    texture: texture as Texture,
    uDrops,
    reset: (): void => {
      context.fillStyle = "#000"
      context.fillRect(0, 0, map.w, map.h)
      texture.touch()
      drops = []
      wiped = new Set()
      show()
    },
    /** Wipes from one point to another. Answers how much of the picture was wiped so far, from 0 to 1. */
    rub: (from: Spot, to: Spot): number => {
      stroke(from, to, finger, 0.9)
      const [dx, dy] = [to.x - from.x, to.y - from.y]
      const long = dx * dx + dy * dy || 1
      for (let i = 0; i < cells * cells; i++) {
        const x = ((i % cells) + 0.5) / cells * 2 * picture.half - picture.half
        const y = (Math.floor(i / cells) + 0.5) / cells * 2 * picture.half - picture.half + picture.y
        const t = Math.min(1, Math.max(0, ((x - from.x) * dx + (y - from.y) * dy) / long))
        if (Math.hypot(x - from.x - dx * t, y - from.y - dy * t) < finger) wiped.add(i)
      }

      return wiped.size / (cells * cells)
    },
    /** A bead of water that starts to run. */
    drip: ({ x, y }: Spot, r: number): void => {
      if (drops.length < mostDrops && Math.abs(x) < block.w - 0.06) drops = [...drops, { x, y, r, v: 0, rest: 0.1 }]
    },
    /** Lets the water run, and take a line of the frost with it. */
    step: (dt: number, isFrosted: boolean): void => {
      if (drops.length === 0) return
      for (const drop of drops) {
        drop.rest -= dt
        if (drop.rest < 0) {
          // It holds on, and lets go again.
          drop.rest = 0.14 + Math.random() * 0.5
          drop.v = Math.random() < 0.25 ? 0.03 : 0.22 + Math.random() * 0.5
        }
        const from = { x: drop.x, y: drop.y }
        drop.y -= drop.v * dt
        drop.x += Math.sin(drop.y * 21 + drop.r * 900) * drop.v * dt * 0.22
        // It leaves some of itself behind.
        drop.r -= drop.v * dt * 0.012
        if (isFrosted) stroke(from, drop, drop.r * 0.8, 0.55)
      }
      drops = drops.filter(({ r, y }) => r > 0.012 && y > -block.h + 0.04)
      show()
    },
    dispose: (): void => texture.dispose()
  }
}
