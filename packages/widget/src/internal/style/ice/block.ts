/** The ice as an object: the block somebody is frozen in, what flies off when it breaks, and the slab that is left. */
import type { Ice } from "../../../Appearance.ts"
import { Mesh, type Paint } from "../../gpu/mesh.ts"
import { Node } from "../../gpu/node.ts"
import { none, type Texture, textureOf } from "../../gpu/texture.ts"
import { number, pair, triple } from "../../gpu/uniforms.ts"
import { makeCanvas } from "../../look/canvas.ts"
import { toLight } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { bodyShader } from "./bodyShader.ts"
import { createEyes } from "./eyes.ts"
import { frostOf } from "./frost.ts"
import { clear, matterOf, mirrorOf, thicknessOf, times } from "./matter.ts"
import { createMist } from "./mist.ts"
import { breaks } from "./pieces.ts"
import { printBack, printName, sheets } from "./print.ts"
import { block, boxShape, slab } from "./shape.ts"
import { createShards } from "./shards.ts"
import { skinShader } from "./skinShader.ts"
import { createWipe } from "./wipe.ts"

/** @internal */
export const createIce = () => {
  const name = makeCanvas(sheets.name.w, sheets.name.h)
  const facts = makeCanvas(sheets.facts.w, sheets.facts.h)
  const maps = {
    name: textureOf(name.canvas),
    facts: textureOf(facts.canvas),
    cracks: textureOf(breaks().cracks.canvas)
  }
  const crystals = new Map<Ice["crystals"], Texture>()
  const wipe = createWipe()
  const uniforms = {
    uHalf: triple(block.w, block.h, block.d),
    /** The frost is one drawing, and each NFT has it another way round. */
    uMirror: pair(1, 1),
    uFrost: number(1),
    uMelt: number(),
    /** Water all over it, and water only beside the picture. */
    uWet: number(),
    uDamp: number(),
    uDrops: wipe.uDrops,
    uWavy: number(1),
    /** How much of the room is seen in its front. */
    uMirrored: number(0.02),
    uCold: number(1),
    uChill: triple(...clear.chill),
    uHaze: number(clear.haze),
    uTint: triple(...clear.tint),
    uBody: triple(...clear.body),
    uSnow: triple(...clear.snow),
    uShade: triple(...clear.shade),
    uInk: triple(...clear.ink),
    uBubbles: number(1),
    uSpill: number(0.7),
    uLevel: number(1),
    uClear: number(0.8),
    /** The size of the picture on the screen, as a level of its texture. */
    uSharp: number(),
    uSoft: number(0.05),
    /** How far the cracks have come, how wide they are, and the light in them. */
    uCrack: number(),
    uWide: number(1),
    uHeat: number(),
    uLight: triple(1, 1, 1),
    /** The light as it bursts. */
    uFlash: number(),
    uNamed: number(),
    uTold: number(),
    /** Light in the letters of the name. */
    uWritten: number()
  }
  const textures = {
    uPicture: none,
    uCrystals: none,
    uWiped: wipe.texture,
    uCracks: maps.cracks,
    uName: maps.name,
    uFacts: maps.facts
  }
  const paint = (id: string, code: string): Paint => ({ name: id, code, uniforms, textures, blend: "premultiplied" })
  const shapes = { slab: boxShape(slab), block: boxShape(block), chunk: boxShape(block, 1) }
  const body = new Mesh(shapes.block, paint("ice body", bodyShader), 10)
  const eyes = createEyes({ eyes: 12, shine: 15 })
  const skin = new Mesh(shapes.block, paint("ice skin", skinShader), 14)
  const shards = createShards(uniforms, 18)
  const mist = createMist(16)
  const group = new Node().add(body, eyes.mesh, eyes.shine, skin, shards.mesh)
  let look: Look | null = null
  let print: Texture | null = null
  let matter = clear
  let isSlab = false

  /** The block and the slab are the same ice: the slab is only thinner and cleaner. */
  const cut = () => {
    const { d, h, w } = isSlab ? slab : block
    const shape = isSlab ? shapes.slab : shapes[look?.appearance.ice.shape ?? "block"]
    body.shape = shape
    skin.shape = shape
    uniforms.uHalf.value.set(w, h, d)
    uniforms.uHaze.value = isSlab ? 0.35 : matter.haze
    uniforms.uTint.value.set(...(isSlab ? times(matter.tint, 0.4) : matter.tint))
    uniforms.uWavy.value = isSlab ? 0.05 : 0.6
    // A lamp in the slab must not hide who is in it.
    uniforms.uMirrored.value = isSlab ? 0.006 : 0.02
    uniforms.uBubbles.value = isSlab ? 0.3 : 1
    uniforms.uSpill.value = isSlab ? 1 : 0.7
    uniforms.uSoft.value = isSlab ? 0.006 : 0.05
  }

  return {
    group,
    eyes,
    shards,
    mist,
    wipe,
    uniforms,
    /** Frozen and frosted over, or as it is once somebody woke up in it. */
    reset: (isAwake: boolean): void => {
      isSlab = isAwake
      wipe.reset()
      shards.reset()
      cut()
      uniforms.uMelt.value = isAwake ? 1 : 0
      uniforms.uCold.value = isAwake ? 0 : 1
      uniforms.uNamed.value = isAwake ? 1 : 0
      uniforms.uTold.value = isAwake ? 1 : 0
      uniforms.uDamp.value = isAwake ? 0.6 : 0
      for (const one of ["uWet", "uCrack", "uHeat", "uFlash", "uWritten"] as const) uniforms[one].value = 0
      uniforms.uWide.value = 1
      eyes.mesh.isVisible = false
      eyes.uniforms.uSeen.value = 0
    },
    setLook: (next: Look): void => {
      if (look?.artwork !== next.artwork) {
        print?.dispose()
        print = textureOf(next.artwork.picture, { isColour: true })
        body.show("uPicture", print)
      }
      look = next
      const { appearance: { ice }, id, palette } = next
      const frost = crystals.get(ice.crystals) ?? textureOf(frostOf(ice.crystals).canvas)
      crystals.set(ice.crystals, frost)
      for (const mesh of [body, skin]) mesh.show("uCrystals", frost)
      matter = matterOf(next)
      uniforms.uMirror.value.set(...mirrorOf(id))
      uniforms.uFrost.value = thicknessOf(ice)
      uniforms.uBody.value.set(...matter.body)
      uniforms.uChill.value.set(...matter.chill)
      uniforms.uSnow.value.set(...matter.snow)
      uniforms.uShade.value.set(...matter.shade)
      uniforms.uInk.value.set(...matter.ink)
      uniforms.uLight.value.set(...toLight(palette.light))
      eyes.setLook(next)
      cut()
    },
    print: (face: Face): void => {
      if (look === null) return
      printName(name.context, look, face)
      maps.name.touch()
      // The back cannot be seen while somebody types.
      if (face.caret !== undefined) return
      printBack(facts.context, look, face)
      maps.facts.touch()
    },
    dispose: (): void => {
      for (const shape of Object.values(shapes)) shape.dispose()
      for (const one of [shards, mist.mesh, eyes, wipe, ...Object.values(maps), ...crystals.values()]) one.dispose()
      print?.dispose()
    }
  }
}
