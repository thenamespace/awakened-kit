/** Where pictures are taken that nobody sees being made: one renderer for all of them, because a page can only have a few. */
import * as THREE from "three"

import { makeCanvas } from "../look/canvas.ts"
import type { Look } from "../look/look.ts"
import { buildEnvironment } from "./environment.ts"

let shared: THREE.WebGLRenderer | null = null
let queue: Promise<unknown> = Promise.resolve()

const rendererOf = (): THREE.WebGLRenderer => {
  if (shared !== null) return shared
  shared = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true })
  shared.setClearColor(0, 0)
  shared.toneMapping = THREE.NeutralToneMapping
  shared.setPixelRatio(1)

  return shared
}

/** Draws a scene once, lit for a look, on a canvas of its own. @internal */
export const take = (
  scene: THREE.Scene,
  camera: THREE.Camera,
  { height, look, width }: { readonly look: Look; readonly width: number; readonly height: number }
): HTMLCanvasElement => {
  const renderer = rendererOf()
  const environment = buildEnvironment(renderer, look.palette)
  scene.environment = environment
  renderer.setSize(width, height, false)
  renderer.render(scene, camera)
  const { canvas, context } = makeCanvas(width, height)
  // Read in the same task it was drawn in: afterwards the browser may have cleared it.
  context.drawImage(renderer.domElement, 0, 0)
  environment.dispose()

  return canvas
}

/** One at a time, and one a frame, so a long list does not stop the page. @internal */
export const inTurn = (draw: () => HTMLCanvasElement): Promise<HTMLCanvasElement> => {
  const drawn = queue.then(() =>
    new Promise<HTMLCanvasElement>((resolve, reject) => {
      // After the frame is on the screen, so somebody who presses the button meanwhile sees it answer between two pictures.
      requestAnimationFrame(() =>
        setTimeout(() => {
          try {
            resolve(draw())
          } catch (error) {
            reject(error)
          }
        })
      )
    })
  )
  queue = drawn.catch(() => undefined)

  return drawn
}
