/** Pictures of eggs, for lists. */
import { cameraFor } from "../../gpu/camera.ts"
import { gpuOf } from "../../gpu/device.ts"
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import { inTurn, take } from "../../stage/darkroom.ts"
import { cover } from "./cover.ts"
import { createEgg } from "./egg.ts"
import { lean } from "./layout.ts"

/** As large as the picture of a pack, so both fit in a list. The egg fills most of it. */
const frame = { w: 308, h: 400, egg: 344 } as const

const createStand = () => {
  const egg = createEgg()
  egg.reset(false)
  egg.group.scale.set(frame.egg / 2, frame.egg / 2, frame.egg / 2)
  egg.group.rotation.set(lean.closed, -0.12, 0.05)

  return egg
}

let stand: ReturnType<typeof createStand> | null = null

/** For a browser that cannot draw in 3D. */
const drawFlat = (look: Look, width: number): HTMLCanvasElement => {
  const k = width / frame.w
  const [w, h] = [(frame.egg * k * cover.small.w) / cover.small.h, frame.egg * k]
  const egg = makeCanvas(w, h)
  cover.print(egg.context, look)
  const { canvas, context } = makeCanvas(width, frame.h * k)
  context.drawImage(egg.canvas, (canvas.width - w) / 2, (canvas.height - h) / 2)

  return canvas
}

/** Draws the egg of a look, `width` pixels wide. @internal */
export const drawClosed = async (look: Look, width: number): Promise<HTMLCanvasElement> => {
  const canDraw = await gpuOf().then(() => true, () => false)
  if (!canDraw) return drawFlat(look, width)

  return inTurn((gpu) => {
    stand ??= createStand()
    stand.setLook(look)

    return take(gpu, stand.group, cameraFor(frame.w, frame.h), { look, width, height: (width * frame.h) / frame.w })
  })
}
