/**
 * What the pack reflects: a photo studio. White walls, big soft boxes, and two black flags, because metal only reads as metal with some
 * dark in it.
 */
import * as THREE from "three"

import type { Palette } from "../look/palette.ts"

const white = new THREE.Color(1, 1, 1)
const black = new THREE.Color(0.01, 0.01, 0.012)

/** @internal */
export const buildEnvironment = (renderer: THREE.WebGLRenderer, palette: Palette): THREE.Texture => {
  const scene = new THREE.Scene()
  const vivid = new THREE.Color(palette.light).lerp(white, 0.3)
  const wall = new THREE.Color(palette.ground).multiplyScalar(0.5)
  scene.add(
    new THREE.Mesh(
      new THREE.BoxGeometry(20, 20, 20),
      new THREE.MeshBasicMaterial({ color: wall, side: THREE.BackSide })
    )
  )
  const panel = (w: number, h: number, at: readonly [number, number, number], colour: THREE.Color, power: number) => {
    const material = new THREE.MeshBasicMaterial({
      color: colour.clone().multiplyScalar(power),
      side: THREE.DoubleSide
    })
    const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), material)
    mesh.position.set(...at)
    mesh.lookAt(0, 0, 0)
    scene.add(mesh)
  }
  panel(9, 3, [-2, 8, 5], white, 7)
  panel(2.2, 9, [-8, 2, 3], white, 6)
  panel(1.3, 9, [8.5, 0, 3], vivid, 5)
  panel(1.4, 12, [-4.6, 0, 8.4], black, 1)
  panel(1.1, 12, [5.6, 0, 8], black, 1)
  panel(0.5, 8, [3.2, 1, 9.3], white, 4)
  // One thin tube: the highlight that runs over the foil as it tilts.
  panel(0.16, 6, [-0.9, 1.5, 9.5], white, 6)
  panel(14, 3, [0, -8.5, 4], black, 1)
  const generator = new THREE.PMREMGenerator(renderer)
  const { texture } = generator.fromScene(scene, 0.012)
  generator.dispose()
  disposeAll(scene)

  return texture
}

/** Frees what every mesh in a scene holds on the graphics card. @internal */
export const disposeAll = (scene: THREE.Object3D): void => {
  scene.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return
    const mesh: THREE.Mesh = object
    mesh.geometry.dispose()
    for (const material of [mesh.material].flat()) material.dispose()
  })
}
