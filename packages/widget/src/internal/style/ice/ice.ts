/** Everything there is of this style: the night and the water, the ice in it, the name on it, and what flies when it breaks. */
import type { Ice } from "../../../Appearance.ts"
import { flat, Mesh } from "../../gpu/mesh.ts"
import { Node } from "../../gpu/node.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { none, type Texture, textureOf } from "../../gpu/texture.ts"
import { number, numbers, pair, triple } from "../../gpu/uniforms.ts"
import { makeCanvas } from "../../look/canvas.ts"
import { type Rgb, toLinear } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { createDrops } from "./drops.ts"
import { frostOf } from "./frost.ts"
import { half, hulls, mostSides } from "./hull.ts"
import { blockShader, iceCode, lakeShader, mostRings } from "./lakeShader.ts"
import { letters, level } from "./layout.ts"
import { lettersShader } from "./lettersShader.ts"
import { auroraOf, matterOf, mirrorOf, thicknessOf } from "./matter.ts"
import { papers, printBack, printName, sheets } from "./print.ts"
import { createShards, type Place } from "./shards.ts"
import { createWipe } from "./wipe.ts"

/** How many points of the picture there are across, for a colour here and there. */
const coarse = 12
/** How many sides of the ice a ray is followed to. */
const bounces = 4

/** The colour of the picture at a point, from -1 to 1 both ways, as light. */
const coloursOf = (picture: HTMLCanvasElement): (x: number, y: number) => Rgb => {
  const { context } = makeCanvas(coarse, coarse, { willReadFrequently: true })
  context.imageSmoothingQuality = "high"
  context.drawImage(picture, 0, 0, coarse, coarse)
  const { data } = context.getImageData(0, 0, coarse, coarse)

  return (x, y) => {
    const on = (v: number) => Math.min(coarse - 1, Math.floor((v * 0.5 + 0.5) * coarse))
    const at = (on(-y) * coarse + on(x)) * 4

    return [toLinear((data[at] ?? 0) / 255), toLinear((data[at + 1] ?? 0) / 255), toLinear((data[at + 2] ?? 0) / 255)]
  }
}

/** @internal */
export const createIce = () => {
  const name = makeCanvas(sheets.name.w, sheets.name.h)
  const facts = makeCanvas(sheets.facts.w, sheets.facts.h)
  const maps = { name: textureOf(name.canvas), facts: textureOf(facts.canvas) }
  const crystals = new Map<Ice["crystals"], Texture>()
  const wipe = createWipe()
  const uniforms = {
    /** Pixels to one unit of the lake. Everything else is in those units. */
    uScale: number(1),
    /** How far everything stands to the side, for a picture with words beside it. */
    uAside: number(),
    uTime: number(),
    // The ice: its sides, where it is, how large, and which way its axes go.
    uPlanes: numbers(mostSides * 4, 0),
    uSides: number(),
    uGem: number(),
    uSharp: number(26),
    uAt: triple(),
    uSize: number(1),
    uAcross: triple(1),
    uUp: triple(0, 1),
    uOut: triple(0, 0, 1),
    uBounces: number(bounces),
    /** How often each point of the screen looks. */
    uRays: number(1),
    uLit: number(1),
    // What it is made of.
    uAbsorb: triple(),
    uBody: triple(),
    uMilk: number(),
    uSnow: triple(),
    // The picture in it: half its side, its size on the screen as a level of its texture, and how much of its colour the cold took.
    uHalf: number(half.block),
    uFar: number(),
    uCold: number(1),
    uChill: triple(),
    uThaw: number(),
    // The frost, how much of it melted, and drops of water where it was.
    uFrost: number(),
    uMirror: pair(1, 1),
    uMelt: number(),
    uWet: number(),
    /** How far the splits went, and the light in the ice. */
    uCrack: number(),
    uHeat: number(),
    // The night: two colours of light, how much of the aurora is up, and the flash as it bursts.
    uLight: triple(),
    uFoil: triple(),
    uAurora: number(),
    uGlow: number(),
    // The water.
    uLevel: number(level),
    uSeen: number(1),
    uRings: numbers(mostRings * 4, -1),
    /** The sheet with the name: half as wide, as high, and how far in front it stands. */
    uLetters: triple(papers.name.w, papers.name.h * 2, letters.z),
    uNamed: number(),
    uWritten: number(),
    uTold: number()
  }
  const paint = {
    uniforms,
    textures: { uPicture: none, uCrystals: none, uWiped: wipe.texture, uName: maps.name, uFacts: maps.facts },
    hasDepth: false
  }
  const create = (id: string, code: string, order: number) =>
    new Mesh(sheetShape(1, 1), { ...paint, name: id, code: flat + iceCode + code, blend: "premultiplied" }, order)
  const lake = create("lake", lakeShader, -5)
  const block = create("ice", blockShader, 10)
  const plate = create("letters", lettersShader, 14)
  const shards = createShards(paint, iceCode, 16, -2)
  const drops = createDrops(paint, iceCode, 17)
  const group = new Node().add(lake, block, plate, shards.mirrored, shards.mesh, drops.mesh)
  /** Which way the ice is turned. */
  const turn = new Node()
  let look: Look | null = null
  let print: Texture | null = null
  let isGem = false
  let nextRing = 0

  const cut = () => {
    const hull = isGem ? hulls.gem : hulls[look?.appearance.ice.shape ?? "block"]
    uniforms.uPlanes.value = Array.from({ length: mostSides }, (_, i) => hull[i] ?? [0, 0, 1, 9]).flat()
    uniforms.uSides.value = hull.length
    uniforms.uGem.value = isGem ? 1 : 0
    uniforms.uSharp.value = isGem ? 200 : 26
    uniforms.uHalf.value = isGem ? half.gem : half.block
    if (look === null) return
    const { absorb, milk } = matterOf(look)
    // The crystal is what is left when all that was not clear is gone.
    const clear = isGem ? 0.32 : 1
    uniforms.uAbsorb.value.set(absorb[0] * clear, absorb[1] * clear, absorb[2] * clear)
    uniforms.uMilk.value = isGem ? 0 : milk
  }

  return {
    group,
    lake,
    block,
    plate,
    shards,
    drops,
    wipe,
    uniforms,
    /** Frozen and frosted over, or the crystal that was in it. */
    reset: (isAwake: boolean): void => {
      isGem = isAwake
      wipe.reset()
      cut()
      uniforms.uMelt.value = isAwake ? 1 : 0
      uniforms.uCold.value = isAwake ? 0 : 1
      uniforms.uNamed.value = isAwake ? 1 : 0
      uniforms.uTold.value = isAwake ? 1 : 0
      uniforms.uAurora.value = isAwake ? 1 : 0
      for (const one of ["uWet", "uCrack", "uHeat", "uThaw", "uWritten", "uGlow"] as const) uniforms[one].value = 0
    },
    /** Nothing is in the air any more, and the water is smooth. */
    calm: (): void => {
      shards.reset()
      drops.reset()
      uniforms.uRings.value = uniforms.uRings.value.map(() => -1)
    },
    setLook: (next: Look): void => {
      if (look?.artwork !== next.artwork) {
        print?.dispose()
        print = textureOf(next.artwork.picture, { isColour: true })
        for (const mesh of [lake, block]) mesh.show("uPicture", print)
      }
      look = next
      const { appearance: { ice }, id } = next
      const frost = crystals.get(ice.crystals) ?? textureOf(frostOf(ice.crystals).canvas)
      crystals.set(ice.crystals, frost)
      for (const mesh of [lake, block]) mesh.show("uCrystals", frost)
      const matter = matterOf(next)
      const { high, low } = auroraOf(next)
      uniforms.uMirror.value.set(...mirrorOf(id))
      uniforms.uFrost.value = thicknessOf(ice)
      uniforms.uBody.value.set(...matter.body)
      uniforms.uChill.value.set(...matter.chill)
      uniforms.uSnow.value.set(...matter.snow)
      uniforms.uLight.value.set(...low)
      uniforms.uFoil.value.set(...high)
      cut()
    },
    /** Puts the ice at a place, `size` units large and turned around x, y and z. `scale` is how many pixels a unit of the lake is. */
    place: (at: Place, size: number, [x, y, z]: readonly [number, number, number], scale: number): void => {
      uniforms.uScale.value = scale
      uniforms.uAt.value.set(at.x, at.y, at.z)
      uniforms.uSize.value = size
      turn.rotation.set(x, y, z)
      turn.place()
      const [ax = 1, ay = 0, az = 0, , bx = 0, by = 1, bz = 0, , cx = 0, cy = 0, cz = 1] = turn.world
      uniforms.uAcross.value.set(ax, ay, az)
      uniforms.uUp.value.set(bx, by, bz)
      uniforms.uOut.value.set(cx, cy, cz)
      // Large enough for it to turn in.
      const aside = uniforms.uAside.value
      block.position.set((at.x + aside) * scale, at.y * scale)
      const wide = size * scale * 3
      block.scale.set(wide, wide, 1)
      plate.position.set(aside * scale, letters.y * scale, letters.z * scale)
      plate.scale.set(papers.name.w * 2 * scale, papers.name.h * 2 * scale, 1)
    },
    /** A ring runs over the water from a point of it. */
    ring: ({ x, z }: Pick<Place, "x" | "z">, power: number): void => {
      const { uAt, uRings } = uniforms
      const at = nextRing * 4
      nextRing = (nextRing + 1) % mostRings
      uRings.value = uRings.value.map((v, i) => ([x - uAt.value.x, z - uAt.value.z, 0, power][i - at]) ?? v)
    },
    age: (dt: number): void => {
      const { uRings } = uniforms
      uRings.value = uRings.value.map((v, i) => i % 4 !== 2 || v < 0 ? v : v > 3.4 ? -1 : v + dt)
    },
    /** What the shards take with them. */
    colours: (): (x: number, y: number) => Rgb =>
      look === null ? () => [0.2, 0.3, 0.4] : coloursOf(look.artwork.picture),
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
      for (const one of [lake, block, plate, shards, drops, wipe, ...Object.values(maps), ...crystals.values()]) {
        one.dispose()
      }
      print?.dispose()
    }
  }
}
