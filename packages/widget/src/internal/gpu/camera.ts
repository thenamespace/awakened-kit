/** Looks at the scene from the front, so that a unit at depth 0 is a pixel. */
import type { Matrix } from "./node.ts"

const fov = (24 * Math.PI) / 180

/** @internal */
export interface Camera {
  readonly view: Matrix
  /** How far it is from depth 0. */
  readonly distance: number
}

/** `lift` moves everything up, in pixels, without another perspective. @internal */
export const cameraFor = (w: number, h: number, lift = 0): Camera => {
  const distance = h / 2 / Math.tan(fov / 2)
  const [near, far] = [distance / 6, distance * 3]
  const deep = far / (near - far)
  // What is `z` high is `distance - z` away.
  const view = new Float32Array([
    (2 * distance) / w,
    0,
    0,
    0,
    0,
    (2 * distance) / h,
    0,
    0,
    0,
    -(2 * lift) / h,
    deep,
    -1,
    0,
    (2 * lift * distance) / h,
    near * deep - deep * distance,
    distance
  ])

  return { view, distance }
}
