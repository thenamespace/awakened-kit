/** Pictures of packs, for lists: one renderer that nobody sees draws all of them. */
import * as THREE from "three"

import { makeCanvas } from "../look/canvas.ts"
import type { Look } from "../look/look.ts"
import { buildEnvironment } from "./environment.ts"
import { createPack } from "./pack.ts"

/** The picture has room around the pack for its tab. @internal */
export const snapshotFrame = { w: 308, h: 400 } as const

const createStudio = () => {
  const renderer = new THREE.WebGLRenderer({ alpha: true, antialias: true, premultipliedAlpha: true })
  renderer.setClearColor(0, 0)
  renderer.toneMapping = THREE.NeutralToneMapping
  const scene = new THREE.Scene()
  const { h, w } = snapshotFrame
  const camera = new THREE.PerspectiveCamera(24, w / h, 100, 4000)
  camera.position.z = h / 2 / Math.tan((camera.fov * Math.PI) / 360)
  const sheet = createPack()
  // The tab sticks out on the left, so the pack stands a little to the right of the middle.
  sheet.group.position.x = 10
  sheet.group.rotation.set(0.04, -0.16, 0)
  scene.add(sheet.group)

  return (look: Look, width: number): HTMLCanvasElement => {
    const environment = buildEnvironment(renderer, look.palette)
    scene.environment = environment
    sheet.setLook(look)
    sheet.bend(0, 1)
    renderer.setPixelRatio(1)
    renderer.setSize(width, (width * h) / w, false)
    renderer.render(scene, camera)
    const { canvas, context } = makeCanvas(width, (width * h) / w)
    // Read in the same task it was drawn in: afterwards the browser may have cleared it.
    context.drawImage(renderer.domElement, 0, 0)
    environment.dispose()

    return canvas
  }
}

let studio: ReturnType<typeof createStudio> | null = null
let queue: Promise<unknown> = Promise.resolve()

/** Draws the pack of a look, `width` pixels wide. One at a time, so a long list does not stop the page. @internal */
export const drawPack = (look: Look, width: number): Promise<HTMLCanvasElement> => {
  const drawn = queue.then(() =>
    new Promise<HTMLCanvasElement>((resolve) => {
      requestAnimationFrame(() => {
        studio ??= createStudio()
        resolve(studio(look, width))
      })
    })
  )
  queue = drawn.catch(() => undefined)

  return drawn
}
