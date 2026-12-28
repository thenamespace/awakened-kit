/** Sheets and slabs, as points and the triangles between them. */
import type { Gpu } from "./device.ts"
import * as usage from "./usage.ts"

/** A point is where it is, which way it faces, and where that is on the picture. @internal */
export const stride = 8

/** @internal */
export class Shape {
  readonly points: Float32Array<ArrayBuffer>
  readonly corners: Uint16Array<ArrayBuffer>
  private buffers: { readonly gpu: Gpu; readonly points: GPUBuffer; readonly corners: GPUBuffer } | null = null
  private isStale = true

  constructor(points: Float32Array<ArrayBuffer>, corners: ReadonlyArray<number>) {
    this.points = points
    // A buffer is filled four bytes at a time.
    this.corners = new Uint16Array(corners.length + corners.length % 2)
    this.corners.set(corners)
  }

  /** Its points moved. */
  touch(): void {
    this.isStale = true
  }

  on(gpu: Gpu): { readonly points: GPUBuffer; readonly corners: GPUBuffer } {
    const { device } = gpu
    if (this.buffers?.gpu !== gpu) {
      const points = device.createBuffer({
        size: this.points.byteLength,
        usage: usage.buffer.vertex | usage.buffer.copyDst
      })
      const corners = device.createBuffer({
        size: this.corners.byteLength,
        usage: usage.buffer.index | usage.buffer.copyDst
      })
      device.queue.writeBuffer(corners, 0, this.corners)
      this.buffers = { gpu, points, corners }
      this.isStale = true
    }
    if (this.isStale) device.queue.writeBuffer(this.buffers.points, 0, this.points)
    this.isStale = false

    return this.buffers
  }

  dispose(): void {
    this.buffers?.points.destroy()
    this.buffers?.corners.destroy()
    this.buffers = null
  }
}

/** A flat sheet around the middle, facing out of the screen. @internal */
export const sheetShape = (w: number, h: number, columns = 1, rows = 1): Shape => {
  const points: Array<number> = []
  const corners: Array<number> = []
  for (let row = 0; row <= rows; row++) {
    for (let column = 0; column <= columns; column++) {
      const [u, v] = [column / columns, 1 - row / rows]
      points.push((u - 0.5) * w, (v - 0.5) * h, 0, 0, 0, 1, u, v)
      if (row === rows || column === columns) continue
      const a = row * (columns + 1) + column
      const b = a + columns + 1
      corners.push(a, b, a + 1, b, b + 1, a + 1)
    }
  }

  return new Shape(new Float32Array(points), corners)
}

/** Which way each point faces, from the triangles around it. @internal */
export const faceOut = ({ corners, points }: Shape): void => {
  const at = (i: number, axis: number) => points[i * stride + axis] ?? 0
  for (let i = 0; i < points.length; i += stride) points.fill(0, i + 3, i + 6)
  for (let i = 0; i < corners.length; i += 3) {
    const [a = 0, b = 0, c = 0] = corners.subarray(i, i + 3)
    const [px, py, pz] = [at(c, 0) - at(b, 0), at(c, 1) - at(b, 1), at(c, 2) - at(b, 2)]
    const [qx, qy, qz] = [at(a, 0) - at(b, 0), at(a, 1) - at(b, 1), at(a, 2) - at(b, 2)]
    const out = [py * qz - pz * qy, pz * qx - px * qz, px * qy - py * qx]
    for (const corner of [a, b, c]) {
      for (const [axis, value] of out.entries()) points[corner * stride + 3 + axis] = at(corner, 3 + axis) + value
    }
  }
  for (let i = 0; i < points.length; i += stride) {
    const n = Math.hypot(points[i + 3] ?? 0, points[i + 4] ?? 0, points[i + 5] ?? 0) || 1
    for (let axis = 3; axis < 6; axis++) points[i + axis] = (points[i + axis] ?? 0) / n
  }
}
