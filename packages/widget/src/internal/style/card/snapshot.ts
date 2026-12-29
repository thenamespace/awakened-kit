/** Pictures of packs, for lists. */
import { cameraFor } from "../../gpu/camera.ts"
import { gpuOf } from "../../gpu/device.ts"
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import { pack } from "../../print/measures.ts"
import { printPack } from "../../print/pack.ts"
import { inTurn, take } from "../../stage/darkroom.ts"
import { createPack } from "./pack.ts"

/** The picture has room around the pack for its tab. @internal */
export const snapshotFrame = { w: 308, h: 400 } as const

/** The tab sticks out on the left, so the pack stands a little to the right of the middle. */
const aside = 10

const createStand = () => {
  const sheet = createPack()
  sheet.group.position.x = aside
  sheet.group.rotation.set(0.04, -0.16, 0)

  return sheet
}

let stand: ReturnType<typeof createStand> | null = null

/** The pack as it is printed, for a browser that cannot draw in 3D. */
const drawFlat = (look: Look, width: number): HTMLCanvasElement => {
  const print = makeCanvas(768, 1152)
  printPack(print.context, look)
  const scale = width / snapshotFrame.w
  const { canvas, context } = makeCanvas(width, snapshotFrame.h * scale)
  context.scale(scale, scale)
  context.drawImage(
    print.canvas,
    (snapshotFrame.w - pack.w) / 2 + aside,
    (snapshotFrame.h - pack.h) / 2,
    pack.w,
    pack.h
  )

  return canvas
}

/** Draws the pack of a look, `width` pixels wide. @internal */
export const drawClosed = async (look: Look, width: number): Promise<HTMLCanvasElement> => {
  const canDraw = await gpuOf().then(() => true, () => false)
  if (!canDraw) return drawFlat(look, width)

  return inTurn((gpu) => {
    const { h, w } = snapshotFrame
    stand ??= createStand()
    stand.setLook(look)
    stand.bend(0, 1)

    return take(gpu, stand.group, cameraFor(w, h), { look, width, height: (width * h) / w })
  })
}
