/** Things in a scene, and things in those: each has a place, a turn and a size in the one that holds it. */
import { Vector } from "./uniforms.ts"

/** Sixteen numbers, column by column. @internal */
export type Matrix = Float32Array

/** @internal */
export const times = (a: Matrix, b: Matrix): Matrix => {
  const out = new Float32Array(16)
  for (let column = 0; column < 4; column++) {
    for (let row = 0; row < 4; row++) {
      let sum = 0
      for (let i = 0; i < 4; i++) sum += (a[i * 4 + row] ?? 0) * (b[column * 4 + i] ?? 0)
      out[column * 4 + row] = sum
    }
  }

  return out
}

/** Turned around x, then y, then z of what it is in. */
const placed = (at: Vector, turn: Vector, size: Vector): Matrix => {
  const [a, b] = [Math.cos(turn.x), Math.sin(turn.x)]
  const [c, d] = [Math.cos(turn.y), Math.sin(turn.y)]
  const [e, f] = [Math.cos(turn.z), Math.sin(turn.z)]

  return new Float32Array([
    c * e * size.x,
    (a * f + b * e * d) * size.x,
    (b * f - a * e * d) * size.x,
    0,
    -c * f * size.y,
    (a * e - b * f * d) * size.y,
    (b * e + a * f * d) * size.y,
    0,
    d * size.z,
    -b * c * size.z,
    a * c * size.z,
    0,
    at.x,
    at.y,
    at.z,
    1
  ])
}

const still: Matrix = new Float32Array([1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1])

/** @internal */
export class Node {
  readonly position = new Vector()
  /** In radians. */
  readonly rotation = new Vector()
  readonly scale = new Vector(1, 1, 1)
  readonly children: Array<Node> = []
  isVisible = true
  /** Where it is in the scene. */
  world: Matrix = still

  add(...children: ReadonlyArray<Node>): this {
    this.children.push(...children)

    return this
  }

  /** Works out where it is, and everything in it. */
  place(within: Matrix = still): void {
    if (!this.isVisible) return
    this.world = times(within, placed(this.position, this.rotation, this.scale))
    for (const child of this.children) child.place(this.world)
  }

  /** Everything in it that shows, itself included. */
  *seen(): Generator<Node> {
    if (!this.isVisible) return
    yield this
    for (const child of this.children) yield* child.seen()
  }
}
