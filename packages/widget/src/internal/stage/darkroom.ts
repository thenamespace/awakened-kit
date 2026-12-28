/** Where pictures are taken that nobody sees being made. */
import type { Camera } from "../gpu/camera.ts"
import { type Gpu, gpuOf, keep } from "../gpu/device.ts"
import type { Node } from "../gpu/node.ts"
import { Painter } from "../gpu/painter.ts"
import { makeCanvas } from "../look/canvas.ts"
import type { Look } from "../look/look.ts"
import { studioOf } from "./studio.ts"

let queue: Promise<unknown> = Promise.resolve()

/** Draws a scene once, lit for a look, on a canvas of its own. @internal */
export const take = async (
  gpu: Gpu,
  scene: Node,
  camera: Camera,
  { height, look, width }: { readonly look: Look; readonly width: number; readonly height: number }
): Promise<HTMLCanvasElement> => {
  const painter = keep(gpu, "darkroom", () => new Painter(gpu, document.createElement("canvas")))
  const [studio] = await Promise.all([studioOf(gpu), painter.prepare(scene)])
  painter.setRoom(studio(look))
  painter.resize(width, height)
  painter.paint(scene, camera)
  const { canvas, context } = makeCanvas(width, height)
  // Read in the same task it was drawn in: afterwards the browser may have cleared it.
  context.drawImage(painter.canvas, 0, 0)

  return canvas
}

/** One at a time, and one a frame, so a long list does not stop the page. @internal */
export const inTurn = (draw: (gpu: Gpu) => Promise<HTMLCanvasElement>): Promise<HTMLCanvasElement> => {
  const drawn = queue.then(async () => {
    const gpu = await gpuOf()
    // After the frame is on the screen, so somebody who presses the button meanwhile sees it answer between two pictures.
    await new Promise<void>((resolve) => {
      requestAnimationFrame(() => setTimeout(resolve))
    })

    return draw(gpu)
  })
  queue = drawn.catch(() => undefined)

  return drawn
}
