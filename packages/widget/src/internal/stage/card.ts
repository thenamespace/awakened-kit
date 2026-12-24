/**
 * The card. Its front is the picture's own backdrop with whoever is in it standing before it, or the whole picture when nobody can be
 * lifted out. Its back is the pack's face again, with eyes that can open.
 */
import * as THREE from "three"

import { makeCanvas } from "../look/canvas.ts"
import { toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { type Face, printBack, printPlate } from "../print/card.ts"
import { printFacts } from "../print/facts.ts"
import { card } from "../print/measures.ts"
import { artBox, createFront } from "./cardFront.ts"
import { createEyes } from "./eyes.ts"
import { createEyeshine } from "./eyeshine.ts"
import { eyeUnit } from "./eyesShader.ts"
import { createFigure } from "./figure.ts"
import { createRim } from "./rim.ts"
import { createSurface } from "./surface.ts"
import { textureOf } from "./textures.ts"

// The card is 1 high.
const w = card.w / card.h
const depth = 0.012

/** A rounded slab whose UVs run 0 to 1 across the face. */
const slab = (corners: number) => {
  const r = Math.max(0.001, (corners * 100) / card.h)
  const shape = new THREE.Shape()
  shape.moveTo(-w / 2 + r, -0.5)
  shape.lineTo(w / 2 - r, -0.5)
  shape.absarc(w / 2 - r, -0.5 + r, r, -Math.PI / 2, 0, false)
  shape.lineTo(w / 2, 0.5 - r)
  shape.absarc(w / 2 - r, 0.5 - r, r, 0, Math.PI / 2, false)
  shape.lineTo(-w / 2 + r, 0.5)
  shape.absarc(-w / 2 + r, 0.5 - r, r, Math.PI / 2, Math.PI, false)
  shape.lineTo(-w / 2, -0.5 + r)
  shape.absarc(-w / 2 + r, -0.5 + r, r, Math.PI, Math.PI * 1.5, false)
  const face = new THREE.ShapeGeometry(shape, 16)
  const at = face.getAttribute("position")
  const uv = face.getAttribute("uv")
  for (let i = 0; i < at.count; i++) uv.setXY(i, at.getX(i) / w + 0.5, at.getY(i) + 0.5)

  return {
    face,
    edge: new THREE.ExtrudeGeometry(shape, { depth: depth * 0.96, bevelEnabled: false, curveSegments: 16 })
  }
}

/** @internal */
export const createCard = () => {
  const plate = makeCanvas(card.w * 1.6, card.plate * 1.6)
  const back = makeCanvas(card.w, card.h)
  const facts = makeCanvas(card.w * 1.6, card.h * 1.6)
  const plateMap = textureOf(plate.canvas, false)
  const backMap = textureOf(back.canvas, true)
  const factsMap = textureOf(facts.canvas, true)
  // What is written on it has its alpha in it, so no dark line shows around the letters.
  plateMap.premultiplyAlpha = true

  let corners = 0.4
  const shape = slab(corners)
  const front = createFront(plateMap)
  const frontMesh = new THREE.Mesh(shape.face, front.material)
  frontMesh.position.z = depth / 2
  const rear = createSurface(backMap, null)
  const rearMesh = new THREE.Mesh(shape.face, rear.material)
  rearMesh.position.z = -depth / 2
  rearMesh.rotation.y = Math.PI
  const edgeMaterial = new THREE.MeshStandardMaterial({ metalness: 0.6, roughness: 0.4, transparent: true })
  const edge = new THREE.Mesh(shape.edge, edgeMaterial)
  edge.position.z = -depth * 0.48

  const eyes = createEyes()
  eyes.mesh.position.z = -depth / 2 - 0.002
  eyes.mesh.rotation.y = Math.PI
  const shine = createEyeshine()
  shine.mesh.position.z = 0.001
  eyes.mesh.add(shine.mesh)
  const rim = createRim()
  rim.mesh.position.z = -depth / 2 - 0.0018
  rim.mesh.rotation.y = Math.PI
  const factsMesh = new THREE.Mesh(
    new THREE.PlaneGeometry(w, 1),
    new THREE.MeshBasicMaterial({
      map: factsMap,
      transparent: true,
      premultipliedAlpha: true,
      depthWrite: false,
      toneMapped: false
    })
  )
  factsMesh.position.z = -depth / 2 - 0.0015
  factsMesh.rotation.y = Math.PI
  factsMesh.visible = false
  const figure = createFigure()
  const group = new THREE.Group()
  group.add(edge, frontMesh, rearMesh, rim.mesh, eyes.mesh, factsMesh, figure.mesh)
  edge.renderOrder = 6
  frontMesh.renderOrder = 7
  rearMesh.renderOrder = 7
  factsMesh.renderOrder = 8
  rim.mesh.renderOrder = 8
  eyes.mesh.renderOrder = 9
  shine.mesh.renderOrder = 9.5
  figure.mesh.renderOrder = 10

  let look: Look | null = null
  let isAwake = false
  let art: ReadonlyArray<THREE.Texture> = []

  /** Once awake the back carries the facts, and its eyes move up for them. */
  const setAwake = (next: boolean) => {
    isAwake = next
    factsMesh.visible = next
    rim.mesh.visible = !next
    eyes.mesh.position.y = next ? 0.17 : 0
    const size = w * (next ? 0.92 : 1.12) * (look?.appearance.eyes.size ?? 1)
    eyes.mesh.scale.setScalar(size)
    const unit = size * eyeUnit
    shine.uniforms.uDrop.value = eyes.mesh.position.y / unit
    shine.uniforms.uCard.value.set(w / 2 / unit, 0.5 / unit)
    shine.uniforms.uCorner.value = (corners * 100) / card.h / unit
    shine.mesh.visible = !next
  }

  return {
    group,
    uniforms: front.uniforms,
    eyes: eyes.uniforms,
    rim: rim.uniforms,
    shine: shine.uniforms,
    figure: figure.uniforms,
    setAwake,
    setLook: (next: Look): void => {
      const isSamePicture = look?.artwork === next.artwork &&
        look.appearance.card.isLifted === next.appearance.card.isLifted
      look = next
      const { appearance, artwork: { figure: lifted, picture }, palette } = next
      const self = appearance.card.isLifted ? lifted : null
      if (!isSamePicture) {
        for (const texture of art) texture.dispose()
        const room = textureOf(self?.room ?? picture, false)
        const shown = self === null ? new THREE.Texture() : textureOf(self.self, false)
        art = [room, shown]
        front.uniforms.uRoom.value = room
        front.uniforms.uSelf.value = shown
        figure.uniforms.uSelf.value = shown
      }
      front.setLook(next)
      front.uniforms.uHasFigure.value = self === null ? 0 : 1
      figure.mesh.visible = self !== null
      // They stand on the lower edge of the picture.
      const { side, y } = artBox[appearance.card.layout]
      figure.mesh.scale.setScalar(side / card.h)
      figure.mesh.position.set(0, 0.5 - (y + side) / card.h, depth / 2)
      figure.uniforms.uHalf.value = appearance.card.layout === "full" ? card.w / side / 2 : 1
      figure.uniforms.uFade.value = appearance.card.layout === "full" ? 1 : 0

      if (appearance.card.corners !== corners) {
        corners = appearance.card.corners
        for (const mesh of [edge, frontMesh]) mesh.geometry.dispose()
        const cut = slab(corners)
        frontMesh.geometry = cut.face
        rearMesh.geometry = cut.face
        edge.geometry = cut.edge
      }
      edgeMaterial.color.set(appearance.card.border ?? "#e9eaee")
      eyes.setLook(next)
      eyes.mesh.visible = appearance.eyes.style !== "none"
      shine.setLook(next)
      rim.uniforms.uLight.value.set(...toRgb(palette.light))
      rim.uniforms.uRadius.value = corners * 100
      rear.set(next, { metalness: 0.67 })
      printBack(back.context, next)
      backMap.needsUpdate = true
      setAwake(isAwake)
    },
    print: (face: Face): void => {
      if (look === null) return
      printPlate(plate.context, look, face)
      plateMap.needsUpdate = true
      // The back cannot be seen while somebody types, and is slow to redraw.
      if (face.caret !== undefined) return
      printFacts(facts.context, look, face)
      factsMap.needsUpdate = true
    },
    /** Light through the ink on the back: 1 in the studio, 0 in the dark. */
    setLight: (level: number): void => rear.setLight(level),
    dispose: (): void => {
      eyes.dispose()
      for (const texture of [...art, plateMap, backMap, factsMap]) texture.dispose()
    }
  }
}
