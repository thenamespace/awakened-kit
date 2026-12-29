/** A still picture of who is awake, with the look's light behind them, to share. */
import { cameraFor } from "../gpu/camera.ts"
import { Node } from "../gpu/node.ts"
import type { Look } from "../look/look.ts"
import { createBackdrop } from "./backdrop.ts"
import { inTurn, take } from "./darkroom.ts"

/** @internal */
export interface Pose {
  readonly width: number
  readonly height: number
  /** The middle of what is shown, from the top left, and how high it is, all in pixels. */
  readonly x: number
  readonly y: number
  readonly size: number
  /** With the look's light around it. */
  readonly isLit: boolean
}

/** Puts something in the picture. `create` makes it where it is told to be. @internal */
export const portray = (
  look: Look,
  { height, isLit, size, width, x, y }: Pose,
  create: (at: { readonly x: number; readonly y: number }) => { readonly group: Node; readonly dispose: () => void }
): Promise<HTMLCanvasElement> =>
  inTurn(async (gpu) => {
    const at = { x: x - width / 2, y: height / 2 - y }
    const shown = create(at)
    const wall = createBackdrop()
    const scene = new Node().add(shown.group)
    if (isLit) {
      const { mesh, setLook, uniforms } = wall
      setLook(look)
      mesh.scale.set(width, height, 1)
      uniforms.uDay.value = 1
      uniforms.uReach.value = 1
      uniforms.uHorizon.value = 0
      // Wide enough to reach behind the words.
      uniforms.uUnit.value = size / 300
      uniforms.uShadow.value = 0
      uniforms.uTime.value = 4
      uniforms.uFocus.value.set(at.x, at.y)
      scene.add(mesh)
    }
    try {
      return await take(gpu, scene, cameraFor(width, height), { look, width, height })
    } finally {
      shown.dispose()
      wall.mesh.dispose()
    }
  })
