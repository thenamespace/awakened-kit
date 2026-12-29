/** The card as it stands in a picture that is shared: awake, turned a little, with its figure out of the frame. */
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { portray, type Pose } from "../../stage/portrait.ts"
import { createCard } from "./card.ts"

/** Radians. The light falls on the side it turns to. */
const turn = { x: 0.07, y: -0.3, z: 0.055 } as const

/** @internal */
export const drawPortrait = (look: Look, face: Face, pose: Pose): Promise<HTMLCanvasElement> =>
  portray(look, pose, ({ x, y }) => {
    const card = createCard()
    card.group.position.set(x, y, 40)
    card.group.rotation.set(turn.x, turn.y, turn.z)
    card.group.scale.set(pose.size, pose.size, pose.size)
    card.setLook(look)
    card.setAwake(true)
    card.print(face)
    card.uniforms.uPop.value = 1
    card.figure.uPop.value = 1
    card.uniforms.uTilt.value.set(turn.y, turn.x)
    card.figure.uTilt.value.set(turn.y, turn.x)

    return card
  })
