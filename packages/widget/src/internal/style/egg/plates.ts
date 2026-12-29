/**
 * How the shell breaks. It is made of plates, each around a point of its own: whatever is closest to a point belongs to its plate. Where
 * somebody hits it, the points stand in a ring around the finger, so the cracks run out from there.
 */
import { randomFrom } from "../../look/random.ts"
import { type Point3, pointAt, radiusAt, rimAt, upAt } from "./shape.ts"

/** @internal */
export const mostPlates = 80

/** Rows of plates from the bottom to the top: how high they are, and how many. */
const rows = [[-0.9, 3], [-0.6, 8], [-0.27, 9], [0.05, 9], [0.36, 8], [0.63, 6], [0.84, 4], [0.98, 1]] as const

/** The hole somebody looks out of. @internal */
export const hole = { y: 0.13, w: 0.5, h: 0.235, corners: 14 } as const

/** A hit this close to the last one makes that worse. @internal */
export const near = 0.2
/** The plates around a hit. */
const ring = { count: 6, r: 0.2, splinters: 3, splinter: 0.05, clears: 0.32 } as const

interface Plate extends Point3 {
  /** Broken by a hit, so the next one leaves it. */
  readonly isSplit: boolean
  /** How far it is out of its place. */
  loose: number
}

/** One piece on its own: which plate it is, and the part of the egg it is on. @internal */
export interface Piece {
  readonly plate: number
  readonly at: Point3
  /** From and to, around and up. */
  readonly around: readonly [number, number]
  readonly up: readonly [number, number]
}

const far = (a: Point3, b: Point3) => Math.hypot(a.x - b.x, a.y - b.y, a.z - b.z)

/** Bends a point a little, so no crack is straight. */
const bent = ({ x, y, z }: Point3): Point3 => ({
  x: x + 0.016 * Math.sin(y * 19 + z * 7) + 0.006 * Math.sin(z * 61),
  y: y + 0.016 * Math.sin(z * 17 + x * 11) + 0.006 * Math.sin(x * 53),
  z: z + 0.016 * Math.sin(x * 23 + y * 5) + 0.006 * Math.sin(y * 67)
})

/** @internal */
export const bending = /* wgsl */ `
fn bent(p: vec3f) -> vec3f {
  return p + .016 * sin(vec3f(p.y * 19. + p.z * 7., p.z * 17. + p.x * 11., p.x * 23. + p.y * 5.))
    + .006 * sin(vec3f(p.z * 61., p.x * 53., p.y * 67.));
}
`

/** @internal */
export class Plates {
  /** The corners of the hole, seen from the front. */
  readonly corners: ReadonlyArray<readonly [number, number]>
  private plates: Array<Plate> = []
  private readonly random: () => number

  constructor(id: string) {
    this.random = randomFrom(`${id}/shell`)
    const { random } = this
    for (const [y, count] of rows) {
      const start = random() * Math.PI * 2
      for (let i = 0; i < count; i++) {
        const around = start + ((i + (random() - 0.5) * 0.5) / count) * Math.PI * 2
        const up = upAt(Math.max(-0.97, Math.min(0.995, y + (random() - 0.5) * 0.1)))
        this.plates.push({ ...pointAt(around, up), isSplit: false, loose: 0 })
      }
    }
    this.corners = Array.from({ length: hole.corners }, (_, i) => {
      const a = (i / hole.corners) * Math.PI * 2
      const [c, s] = [Math.cos(a), Math.sin(a)]
      // Between a circle and a box, and no two corners alike.
      const wide = (0.86 + random() * 0.26) / Math.max(0.74, (Math.abs(c) ** 3 + Math.abs(s) ** 3) ** (1 / 3))

      return [c * hole.w * wide, hole.y + s * hole.h * wide]
    })
  }

  /** Breaks it where it was hit. */
  hit(at: Point3): void {
    const { random } = this
    const side = Math.atan2(at.x, at.z)
    const r = Math.max(0.15, radiusAt(at.y))
    const up = upAt(Math.max(-0.96, Math.min(0.96, at.y)))
    const beside = (angle: number, distance: number): Plate => ({
      ...pointAt(side + (Math.cos(angle) * distance) / r, up + Math.sin(angle) * distance),
      isSplit: true,
      loose: 0
    })
    this.plates = this.plates.filter((plate) => plate.isSplit || far(plate, at) > ring.clears)
    const start = random() * Math.PI * 2
    for (let i = 0; i < ring.count; i++) {
      const angle = start + ((i + (random() - 0.5) * 0.55) / ring.count) * Math.PI * 2
      this.plates.push(beside(angle, ring.r * (0.82 + random() * 0.4)))
    }
    for (let i = 0; i < ring.splinters; i++) {
      this.plates.push(beside(start + ((i + random() * 0.4) / ring.splinters) * Math.PI * 2, ring.splinter))
    }
    this.plates = this.plates.slice(-mostPlates)
  }

  /** Moves plates out of their places, less so further away. */
  loosen(at: Point3, reach: number, amount: number): void {
    for (const plate of this.plates) {
      plate.loose = Math.max(plate.loose, amount * Math.max(0, 1 - far(plate, at) / reach))
    }
  }

  get count(): number {
    return this.plates.length
  }

  /** Four numbers for each plate, as the shader reads them. */
  get numbers(): ReadonlyArray<number> {
    const numbers = this.plates.flatMap(({ loose, x, y, z }) => [x, y, z, loose])

    return [...numbers, ...Array.from({ length: mostPlates * 4 - numbers.length }, () => 0)]
  }

  /** What falls out of the hole, or all that is over the rim. */
  pieces(from: "hole" | "top"): ReadonlyArray<Piece> {
    const [columns, lines] = [84, 44]
    const parts = new Map<number, { around: [number, number]; up: [number, number] }>()
    const step = { around: (Math.PI * 2) / columns, up: Math.PI / lines }
    for (let j = 0; j <= lines; j++) {
      for (let i = 0; i < columns; i++) {
        const around = i * step.around - Math.PI
        const up = j * step.up
        const at = pointAt(around, up)
        if (from === "hole" ? !this.isInHole(at) : at.y < rimAt(around) - 0.04) continue
        const plate = this.closest(bent(at))
        const { x, z } = this.plates[plate] ?? at
        // Counted from the plate, so one behind the egg is not on both ends.
        const middle = Math.atan2(x, z)
        const beside = middle + Math.atan2(Math.sin(around - middle), Math.cos(around - middle))
        const part = parts.get(plate)
        if (part === undefined) parts.set(plate, { around: [beside, beside], up: [up, up] })
        else {
          part.around = [Math.min(part.around[0], beside), Math.max(part.around[1], beside)]
          part.up = [Math.min(part.up[0], up), Math.max(part.up[1], up)]
        }
      }
    }

    return [...parts].map(([plate, { around, up }]) => ({
      plate,
      at: this.plates[plate] ?? { x: 0, y: 0, z: 0 },
      // One step of room, because the edge is somewhere between two steps.
      around: [around[0] - step.around * 1.5, around[1] + step.around * 1.5],
      up: [Math.max(0, up[0] - step.up * 1.5), Math.min(Math.PI, up[1] + step.up * 1.5)]
    }))
  }

  private closest(at: Point3): number {
    let best = 0
    let least = Infinity
    for (const [i, plate] of this.plates.entries()) {
      const d = far(plate, at)
      if (d >= least) continue
      least = d
      best = i
    }

    return best
  }

  private isInHole({ x, y, z }: Point3): boolean {
    if (z < 0) return false
    let isIn = false
    const { corners } = this
    for (const [i, [ax, ay]] of corners.entries()) {
      const [bx, by] = corners[(i + 1) % corners.length] ?? [ax, ay]
      if ((ay > y) !== (by > y) && x < ((bx - ax) * (y - ay)) / (by - ay) + ax) isIn = !isIn
    }

    return isIn
  }
}
