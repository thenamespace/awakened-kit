/**
 * The card. Its front is the picture's own backdrop with whoever is in it standing before it, or the whole picture when nobody can be
 * lifted out. Its back is the pack's face again, with eyes that can open.
 */
import { flat, Mesh } from "../../gpu/mesh.ts"
import { Node } from "../../gpu/node.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { none, type Texture, textureOf } from "../../gpu/texture.ts"
import { makeCanvas } from "../../look/canvas.ts"
import { cssToHex, toLight, toRgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { type Face, printBack, printPlate } from "../../print/card.ts"
import { printFacts } from "../../print/facts.ts"
import { card } from "../../print/measures.ts"
import { createEyes } from "../../stage/eyes.ts"
import { eyeUnit } from "../../stage/eyesShader.ts"
import { createSurface } from "../../stage/surface.ts"
import { createEyeshine } from "./eyeshine.ts"
import { createFigure } from "./figure.ts"
import { artBox, createFront } from "./front.ts"
import { createRim } from "./rim.ts"
import { slab } from "./slab.ts"

// The card is 1 high.
const w = card.w / card.h
const depth = 0.012

const factsShader = /* wgsl */ `
@fragment fn paint(in: Seen) -> @location(0) vec4f { return textureSample(uFacts, sheet, in.uv); }`

/** The colours have their alpha in them, so no dark line shows around the letters. */
const written = { isPremultiplied: true } as const

/** @internal */
export const createCard = () => {
  const plate = makeCanvas(card.w * 1.6, card.plate * 1.6)
  const back = makeCanvas(card.w, card.h)
  const facts = makeCanvas(card.w * 1.6, card.h * 1.6)
  const plateMap = textureOf(plate.canvas, written)
  const backMap = textureOf(back.canvas, { isColour: true })
  const factsMap = textureOf(facts.canvas, written)

  let corners = 0.4
  const cut = () => slab(w, 1, Math.max(0.001, (corners * 100) / card.h), depth * 0.96)
  const shape = cut()
  const board = createSurface({ metal: 0.6, rough: 0.4 })
  const edge = new Mesh(shape.edge, board.paint(), 6)
  edge.position.z = -depth * 0.48
  const front = createFront(plateMap)
  const frontMesh = new Mesh(shape.face, front.paint, 7)
  frontMesh.position.z = depth / 2
  const rear = createSurface({ metal: 0, rough: 1 }, { uPrint: backMap })
  const rearMesh = new Mesh(shape.face, rear.paint(), 7)
  rearMesh.position.z = -depth / 2
  rearMesh.rotation.y = Math.PI

  const rim = createRim(8)
  rim.mesh.position.z = -depth / 2 - 0.0018
  rim.mesh.rotation.y = Math.PI
  const factsMesh = new Mesh(sheetShape(w, 1), {
    name: "facts",
    code: flat + factsShader,
    uniforms: {},
    textures: { uFacts: factsMap },
    blend: "premultiplied"
  }, 8)
  factsMesh.position.z = -depth / 2 - 0.0015
  factsMesh.rotation.y = Math.PI
  factsMesh.isVisible = false
  const eyes = createEyes(9)
  eyes.mesh.position.z = -depth / 2 - 0.002
  eyes.mesh.rotation.y = Math.PI
  const shine = createEyeshine(9.5)
  shine.mesh.position.z = 0.001
  eyes.mesh.add(shine.mesh)
  const figure = createFigure(10)
  const group = new Node().add(edge, frontMesh, rearMesh, factsMesh, rim.mesh, eyes.mesh, figure.mesh)

  let look: Look | null = null
  let isAwake = false
  let art: ReadonlyArray<Texture> = []

  /** Once awake the back carries the facts, and its eyes move up for them. */
  const setAwake = (next: boolean) => {
    isAwake = next
    factsMesh.isVisible = next
    rim.mesh.isVisible = !next
    eyes.mesh.position.y = next ? 0.17 : 0
    const size = w * (next ? 0.92 : 1.12) * (look?.appearance.eyes.size ?? 1)
    eyes.mesh.scale.set(size, size, size)
    const unit = size * eyeUnit
    shine.uniforms.uDrop.value = eyes.mesh.position.y / unit
    shine.uniforms.uCard.value.set(w / 2 / unit, 0.5 / unit)
    shine.uniforms.uCorner.value = (corners * 100) / card.h / unit
    shine.mesh.isVisible = !next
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
        const room = textureOf(self?.room ?? picture)
        const shown = self === null ? null : textureOf(self.self)
        art = shown === null ? [room] : [room, shown]
        frontMesh.show("uRoom", room)
        for (const mesh of [frontMesh, figure.mesh]) mesh.show("uSelf", shown ?? none)
      }
      front.setLook(next)
      front.uniforms.uHasFigure.value = self === null ? 0 : 1
      figure.mesh.isVisible = self !== null
      // They stand on the lower edge of the picture.
      const { side, y } = artBox[appearance.card.layout]
      figure.mesh.scale.set(side / card.h, side / card.h, side / card.h)
      figure.mesh.position.set(0, 0.5 - (y + side) / card.h, depth / 2)
      figure.uniforms.uHalf.value = appearance.card.layout === "full" ? card.w / side / 2 : 1
      figure.uniforms.uFade.value = appearance.card.layout === "full" ? 1 : 0

      if (appearance.card.corners !== corners) {
        corners = appearance.card.corners
        for (const mesh of [edge, frontMesh]) mesh.shape.dispose()
        const next = cut()
        frontMesh.shape = next.face
        rearMesh.shape = next.face
        edge.shape = next.edge
      }
      board.uniforms.uTint.value.set(...toLight(cssToHex(appearance.card.border ?? "#e9eaee")))
      eyes.setLook(next)
      eyes.mesh.isVisible = appearance.eyes.style !== "none"
      shine.setLook(next)
      rim.uniforms.uLight.value.set(...toRgb(palette.light))
      rim.uniforms.uRadius.value = corners * 100
      rear.set(next, { metalness: 0.67 })
      printBack(back.context, next)
      backMap.touch()
      setAwake(isAwake)
    },
    print: (face: Face): void => {
      if (look === null) return
      printPlate(plate.context, look, face)
      plateMap.touch()
      // The back cannot be seen while somebody types, and is slow to redraw.
      if (face.caret !== undefined) return
      printFacts(facts.context, look, face)
      factsMap.touch()
    },
    /** Light through the ink on the back: 1 in the studio, 0 in the dark. */
    setLight: (level: number): void => rear.setLight(level),
    dispose: (): void => {
      eyes.dispose()
      for (const node of [edge, frontMesh, rim.mesh, factsMesh, eyes.mesh, shine.mesh, figure.mesh]) node.dispose()
      for (const texture of [...art, plateMap, backMap, factsMap]) texture.dispose()
    }
  }
}
