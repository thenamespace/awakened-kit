/** The card as it stands in a picture that is shared: awake, turned a little, with its figure out of the frame. */
import { cameraFor } from "../../gpu/camera.ts"
import { Node } from "../../gpu/node.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { createBackdrop } from "../../stage/backdrop.ts"
import { inTurn, take } from "../../stage/darkroom.ts"
import { createCard } from "./card.ts"

/** @internal */
export interface Pose {
  readonly width: number
  readonly height: number
  /** The middle of the card, from the top left, and how high it is, all in pixels. */
  readonly x: number
  readonly y: number
  readonly size: number
  /** With the look's light around it. */
  readonly isLit: boolean
}

/** Radians. The light falls on the side it turns to. */
const turn = { x: 0.07, y: -0.3, z: 0.055 } as const

/** @internal */
export const drawPortrait = (
  look: Look,
  face: Face,
  { height, isLit, size, width, x, y }: Pose
): Promise<HTMLCanvasElement> =>
  inTurn(async (gpu) => {
    const scene = new Node()
    const card = createCard()
    const wall = createBackdrop()
    const at = [x - width / 2, height / 2 - y] as const
    card.group.position.set(...at, 40)
    card.group.rotation.set(turn.x, turn.y, turn.z)
    card.group.scale.set(size, size, size)
    card.setLook(look)
    card.setAwake(true)
    card.print(face)
    card.uniforms.uPop.value = 1
    card.figure.uPop.value = 1
    card.uniforms.uTilt.value.set(turn.y, turn.x)
    card.figure.uTilt.value.set(turn.y, turn.x)
    scene.add(card.group)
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
      uniforms.uFocus.value.set(...at)
      scene.add(mesh)
    }
    try {
      return await take(gpu, scene, cameraFor(width, height), { look, width, height })
    } finally {
      card.dispose()
      wall.mesh.dispose()
    }
  })
