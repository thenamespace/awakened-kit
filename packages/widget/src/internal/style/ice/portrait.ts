/** A still picture of who is awake, to share: the crystal over the water, with the name in front of it. Without its night it is only the crystal. */
import { cameraFor } from "../../gpu/camera.ts"
import { Node } from "../../gpu/node.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { inTurn, take } from "../../stage/darkroom.ts"
import type { Pose } from "../../stage/portrait.ts"
import { createIce } from "./ice.ts"
import { poses } from "./layout.ts"

/** Radians. Turned a little, so its sides are seen. */
const turn = [0.03, -0.2, 0.02] as const
/** From the top of the crystal to the line under the name, and the middle of that, in units of the lake. */
const whole = { high: 2.12, middle: 0.29 } as const

/** @internal */
export const drawPortrait = (
  look: Look,
  face: Face,
  { height, isLit, size, width, x, y }: Pose
): Promise<HTMLCanvasElement> =>
  inTurn(async (gpu) => {
    const ice = createIce()
    const { block, lake, plate, uniforms } = ice
    const scale = size / whole.high
    const lift = height / 2 - y - whole.middle * scale
    try {
      ice.setLook(look)
      ice.reset(true)
      ice.print(face)
      uniforms.uAside.value = (x - width / 2) / scale
      uniforms.uTime.value = 4
      uniforms.uRays.value = 4
      ice.place({ x: 0, y: poses.awake.y, z: 0 }, poses.awake.size, turn, scale)
      lake.scale.set(width, height + Math.abs(lift) * 2, 1)
      const shown = new Node().add(...(isLit ? [lake, block, plate] : [block, plate]))

      return await take(gpu, shown, cameraFor(width, height, lift), { look, width, height })
    } finally {
      ice.dispose()
    }
  })
