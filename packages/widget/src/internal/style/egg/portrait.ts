/** The egg as it stands in a picture that is shared: open, with whoever woke up in it. */
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { portray, type Pose } from "../../stage/portrait.ts"
import { createEgg } from "./egg.ts"
import { lean } from "./layout.ts"

/** Radians. It has rolled a little to one side. */
const turn = { y: -0.1, z: 0.05 } as const
/** From over the head to the foot, in the units of the egg. */
const tall = 2.16

/** @internal */
export const drawPortrait = (look: Look, face: Face, pose: Pose): Promise<HTMLCanvasElement> =>
  portray(look, pose, ({ x, y }) => {
    const egg = createEgg()
    const k = pose.size / tall
    // The head comes up higher than an egg does.
    egg.group.position.set(x, y - (tall / 2 - 1) * k, 20)
    egg.group.rotation.set(lean.open, turn.y, turn.z)
    egg.group.scale.set(k, k, k)
    egg.setLook(look)
    egg.reset(true)
    egg.print(face)
    egg.figure.uniforms.uPop.value = 1
    egg.figure.uniforms.uTilt.value.set(turn.y, 0)

    return egg
  })
