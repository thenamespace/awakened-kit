/** The shell as an object: whole, cracked, with a hole in it, and at last only its lower half. The pieces that come off fly on their own. */
import { Mesh, type Paint } from "../../gpu/mesh.ts"
import { Node } from "../../gpu/node.ts"
import { sheetShape } from "../../gpu/shape.ts"
import type { Texture } from "../../gpu/texture.ts"
import { number, numbers, triple } from "../../gpu/uniforms.ts"
import { cssToHex, toLight, toRgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { createSurface } from "../../stage/surface.ts"
import { hole, mostPlates, near, type Piece, Plates } from "./plates.ts"
import type { Point3 } from "./shape.ts"
import { oneShard, shellShader, wholeShell } from "./shellShader.ts"

/** Numbers for each piece, in fours. */
const each = 4
const mostShards = 64
/** Everything is measured for an egg 2 high, so this is about seven of them in a second, squared. */
const gravity = 9.5

interface Shard extends Piece {
  readonly isFromHole: boolean
  readonly by: { x: number; y: number; z: number }
  readonly speed: { x: number; y: number; z: number }
  readonly turn: { x: number; y: number; z: number }
  readonly spin: { readonly x: number; readonly y: number; readonly z: number }
  size: number
}

/** @internal */
export interface ShellPrint {
  readonly uPrint: Texture
  readonly uName: Texture
  readonly uFacts: Texture
}

/** @internal */
export const createShell = (textures: ShellPrint, orders: { readonly inside: number; readonly outside: number }) => {
  const surface = createSurface({ metal: 0, rough: 0.5 })
  const uniforms = {
    ...surface.uniforms,
    uPlates: number(),
    uPlate: numbers(mostPlates * 4, 0),
    /** Three hits, and the cracks that come from the hole: where, and how far they have come. */
    uHit: numbers(16, 0),
    uCorner: numbers(hole.corners * 4, 0),
    /** How wide the cracks are, and how far the plates have come apart. */
    uWide: number(1),
    uGap: number(),
    /** How far it is broken all the way round. */
    uRing: number(),
    uHole: number(),
    /** Only the lower half is left. */
    uIsOpen: number(),
    uHeat: number(),
    /** The light inside. */
    uGlow_: number(),
    uLight: triple(1, 1, 1),
    uInside: triple(1, 1, 1),
    /** The size of the labels. 0 is none. */
    uNamed: number(),
    uTold: number(),
    /** How much of its height the label with the facts uses. */
    uTall: number(1),
    uPressed: number(),
    uSheen: number()
  }
  const paint = (name: string, place: string, rest: Partial<Paint>): Paint => ({
    name,
    code: shellShader(place),
    uniforms,
    textures: { ...textures },
    blend: "over",
    ...rest
  })
  const shape = sheetShape(1, 1, 96, 64)
  const whole = paint("shell", wholeShell, {})
  const inside = new Mesh(shape, { ...whole, side: "back" }, orders.inside)
  const outside = new Mesh(shape, whole, orders.outside)
  const shards = new Mesh(sheetShape(1, 1, 12, 9), paint("shard", oneShard, { side: "both", many: each }), 20)
  shards.crowd = { numbers: new Float32Array(mostShards * each * 4), count: 0 }

  let plates = new Plates("")
  let id = ""
  let hits: ReadonlyArray<{ readonly at: Point3; readonly reach: number }> = []
  let flying: ReadonlyArray<Shard> = []

  const showPlates = () => {
    uniforms.uPlates.value = plates.count
    uniforms.uPlate.value = plates.numbers
  }
  const showHits = (from: number) => {
    const reached = hits.flatMap(({ at: { x, y, z }, reach }) => [x, y, z, reach])
    uniforms.uHit.value = [
      ...reached,
      ...Array.from({ length: 12 - reached.length }, () => 0),
      0,
      hole.y,
      0.72,
      from
    ]
  }
  const reset = () => {
    plates = new Plates(id)
    hits = []
    flying = []
    if (shards.crowd !== null) shards.crowd.count = 0
    showPlates()
    showHits(0)
    uniforms.uCorner.value = plates.corners.flatMap(([x, y]) => [x, y, 0, 0])
    uniforms.uWide.value = 1
    for (
      const one of ["uGap", "uRing", "uHole", "uIsOpen", "uHeat", "uGlow_", "uNamed", "uTold", "uPressed"] as const
    ) {
      uniforms[one].value = 0
    }
  }

  /** Has pieces fly, away from the middle of the egg or out of its hole. */
  const release = (from: "hole" | "top", power: number, spread: () => number) => {
    const made = plates.pieces(from).slice(0, mostShards - flying.length).map((piece): Shard => {
      const { at } = piece
      const isFromHole = from === "hole"
      const push = power * (0.75 + spread() * 0.5)

      return {
        ...piece,
        isFromHole,
        by: { x: 0, y: 0, z: isFromHole ? 0.01 : 0 },
        speed: isFromHole
          ? { x: at.x * 1.1 * push, y: (at.y - hole.y) * 2 * push + 0.5 * spread(), z: push * 0.9 }
          : {
            // What is in front of a face goes to the sides of it.
            x: at.x * 5.4 * push + (spread() - 0.5) * 1.6 + Math.sign(at.x) * Math.max(0, at.z) * 2.6,
            y: (1.6 + (at.y + 0.3) * 4.2) * push,
            z: at.z * 3.6 * push
          },
        turn: { x: 0, y: 0, z: 0 },
        spin: {
          x: (spread() - 0.5) * (isFromHole ? 7 : 15),
          y: (spread() - 0.5) * (isFromHole ? 7 : 15),
          z: (spread() - 0.5) * (isFromHole ? 5 : 11)
        },
        size: 1
      }
    })
    flying = [...flying, ...made]
  }

  return {
    inside,
    outside,
    group: new Node().add(inside, outside, shards),
    uniforms,
    reset,
    release,
    /** Breaks it where a finger is. A second hit in one place makes the first one worse. Answers which hit it was. */
    hit: (at: Point3): number => {
      const again = hits.findIndex((hit) => Math.hypot(hit.at.x - at.x, hit.at.y - at.y, hit.at.z - at.z) < near)
      if (again >= 0) return again
      plates.hit(at)
      hits = [...hits, { at, reach: 0 }]
      showPlates()

      return hits.length - 1
    },
    /** How far the cracks of a hit have come. */
    reach: (index: number, reach: number): void => {
      hits = hits.map((hit, i) => i === index ? { ...hit, reach } : hit)
      showHits(uniforms.uHit.value[15] ?? 0)
    },
    reachOf: (index: number): number => hits[index]?.reach ?? 0,
    loosen: (at: Point3, far: number, amount: number): void => {
      plates.loosen(at, far, amount)
      showPlates()
    },
    /** How far the cracks have come that start at the hole. */
    spread: (reach: number): void => showHits(reach),
    setLook: (look: Look): void => {
      surface.set(look)
      uniforms.uFolds.value = 0
      uniforms.uLight.value.set(...toRgb(look.palette.light))
      uniforms.uInside.value.set(...toLight(cssToHex(look.appearance.egg.inside)))
      if (look.id === id) return
      id = look.id
      reset()
    },
    setLight: (level: number): void => surface.setLight(level),
    /** Moves what flies on. */
    step: (dt: number): void => {
      const { crowd } = shards
      if (crowd === null || flying.length === 0) return
      flying = flying.filter(({ by }) => by.y > -9)
      crowd.count = flying.length
      for (const [i, { around, at, by, isFromHole, plate, size, speed, spin, turn, up }] of flying.entries()) {
        speed.y -= gravity * dt
        for (const axis of ["x", "y", "z"] as const) {
          speed[axis] *= Math.exp(-0.7 * dt)
          by[axis] += speed[axis] * dt
          turn[axis] += spin[axis] * dt
        }
        crowd.numbers.set([
          ...around,
          ...up,
          at.x,
          at.y,
          at.z,
          plate,
          by.x,
          by.y,
          by.z,
          size,
          turn.x,
          turn.y,
          turn.z,
          isFromHole ? 1 : 0
        ], i * each * 4)
      }
    },
    dispose: (): void => {
      for (const mesh of [inside, outside, shards]) mesh.dispose()
    }
  }
}
