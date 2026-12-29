/** The ice as it stands in a picture that is shared: a clear slab, with whoever woke up in it. */
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { portray, type Pose } from "../../stage/portrait.ts"
import { createIce } from "./block.ts"
import { slab } from "./shape.ts"

/** Radians. Turned a little, so its side is seen. */
const turn = { x: 0.03, y: -0.16, z: 0.025 } as const

/** @internal */
export const drawPortrait = (look: Look, face: Face, pose: Pose): Promise<HTMLCanvasElement> =>
  portray(look, pose, ({ x, y }) => {
    const ice = createIce()
    const k = pose.size / (slab.h * 2)
    ice.group.position.set(x, y, 20)
    ice.group.rotation.set(turn.x, turn.y, turn.z)
    ice.group.scale.set(k, k, k)
    ice.setLook(look)
    ice.reset(true)
    ice.print(face)

    return ice
  })
