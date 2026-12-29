/** Pictures of blocks of ice, for lists. */
import { cameraFor } from "../../gpu/camera.ts"
import { gpuOf } from "../../gpu/device.ts"
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import { inTurn, take } from "../../stage/darkroom.ts"
import { createIce } from "./block.ts"
import { cover } from "./cover.ts"
import { picture } from "./shape.ts"

/** As large as the picture of a pack, so both fit in a list. The ice fills most of it. */
const frame = { w: 308, h: 400, ice: 296 } as const

const createStand = () => {
  const { group, ...ice } = createIce()
  const k = frame.ice / 2
  ice.reset(false)
  group.scale.set(k, k, k)
  // Turned enough to see how thick it is.
  group.rotation.set(0.07, -0.3, 0.02)

  return { ...ice, group }
}

let stand: ReturnType<typeof createStand> | null = null

/** For a browser that cannot draw in 3D. */
const drawFlat = (look: Look, width: number): HTMLCanvasElement => {
  const k = width / frame.w
  const [w, h] = [(frame.ice * k * cover.small.w) / cover.small.h, frame.ice * k]
  const ice = makeCanvas(w, h)
  cover.print(ice.context, look)
  const { canvas, context } = makeCanvas(width, frame.h * k)
  context.drawImage(ice.canvas, (canvas.width - w) / 2, (canvas.height - h) / 2)

  return canvas
}

/** Draws the ice of a look, `width` pixels wide. @internal */
export const drawClosed = async (look: Look, width: number): Promise<HTMLCanvasElement> => {
  const canDraw = await gpuOf().then(() => true, () => false)
  if (!canDraw) return drawFlat(look, width)

  return inTurn((gpu) => {
    stand ??= createStand()
    stand.setLook(look)
    // In a list they have to be told apart, so more of the picture is seen than there is on the stage.
    stand.uniforms.uFrost.value *= 0.65
    stand.uniforms.uCold.value = 0.5
    stand.uniforms.uSharp.value = Math.max(0, Math.log2((720 * frame.w) / (frame.ice * picture.half * width)))

    return take(gpu, stand.group, cameraFor(frame.w, frame.h), { look, width, height: (width * frame.h) / frame.w })
  })
}
