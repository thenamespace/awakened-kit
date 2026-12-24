/** Pictures of packs, for lists. */
import * as THREE from "three"

import type { Look } from "../look/look.ts"
import { inTurn, take } from "./darkroom.ts"
import { createPack } from "./pack.ts"

/** The picture has room around the pack for its tab. @internal */
export const snapshotFrame = { w: 308, h: 400 } as const

const createStudio = () => {
  const scene = new THREE.Scene()
  const { h, w } = snapshotFrame
  const camera = new THREE.PerspectiveCamera(24, w / h, 100, 4000)
  camera.position.z = h / 2 / Math.tan((camera.fov * Math.PI) / 360)
  const sheet = createPack()
  // The tab sticks out on the left, so the pack stands a little to the right of the middle.
  sheet.group.position.x = 10
  sheet.group.rotation.set(0.04, -0.16, 0)
  scene.add(sheet.group)

  return (look: Look, width: number): HTMLCanvasElement => {
    sheet.setLook(look)
    sheet.bend(0, 1)

    return take(scene, camera, { look, width, height: (width * h) / w })
  }
}

let studio: ReturnType<typeof createStudio> | null = null

/** Draws the pack of a look, `width` pixels wide. @internal */
export const drawPack = (look: Look, width: number): Promise<HTMLCanvasElement> =>
  inTurn(() => {
    studio ??= createStudio()

    return studio(look, width)
  })
