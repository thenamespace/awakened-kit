/** Water in the air: what the shards melt into, and what jumps up where that falls in the lake. */
import { type Crowd, Mesh, type Paint } from "../../gpu/mesh.ts"
import { sheetShape } from "../../gpu/shape.ts"
import type { Rgb } from "../../look/colour.ts"
import { gravity, type Place } from "./shards.ts"

const dropShader = /* wgsl */ `
struct Drop { @location(3) at: vec4f, @location(4) way: vec4f }
struct Falling { @builtin(position) place: vec4f, @location(0) uv: vec2f, @location(1) @interpolate(flat) tint: vec3f }
/** A drop is a ball that its speed makes long. */
@vertex fn place(p: Point, drop: Drop) -> Falling {
  let q = p.position.xy * 2. * drop.at.w * vec2f(1., 1.15 + drop.way.w * .42);
  return Falling(frame.view * vec4f((drop.at.xyz + vec3f(q, 0.)) * u.uScale, 1.), p.uv * 2. - 1., drop.way.xyz);
}
@fragment fn paint(in: Falling) -> @location(0) vec4f {
  let r = length(in.uv);
  let n = vec3f(in.uv, sqrt(max(0., 1. - r * r)));
  let v = vec3f(0., 0., -1.);
  let f = .02 + .98 * pow(1. - n.z, 4.);
  // It shows what is behind it upside down, with the light of the sky at its foot.
  let c = night(refract(v, n, .75) * vec3f(-1., -1., 1.)) * .7 + (in.tint + .12) * smoothstep(.5, -.9, in.uv.y) * .8 + night(reflect(v, n)) * (f + .1);
  let a = 1. - smoothstep(1. - fwidth(r) * 1.5, 1., r);
  return vec4f(written(c) * a, a * mix(.35, .95, smoothstep(.3, 1., r)));
}
`

interface Drop {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  r: number
  readonly tint: Rgb
  readonly isSplash: boolean
}

const most = 260
const each = 8

/** @internal */
export const createDrops = (paint: Omit<Paint, "blend" | "many" | "name" | "code">, code: string, order: number) => {
  const mesh = new Mesh(sheetShape(1, 1), {
    ...paint,
    name: "drops",
    code: code + dropShader,
    blend: "premultiplied",
    side: "both",
    many: each / 4
  }, order)
  const crowd: Crowd = { numbers: new Float32Array(most * each), count: 0 }
  mesh.crowd = crowd
  let drops: ReadonlyArray<Drop> = []

  return {
    mesh,
    reset: (): void => {
      drops = []
      crowd.count = 0
    },
    fall: ({ x, y, z }: Place, r: number, tint: Rgb): void => {
      const drop = { x, y, z, vx: 0, vy: -0.2, vz: 0, r, tint, isSplash: false }
      // A large one comes down as a few.
      const second = r > 0.05
        ? [{ ...drop, x: x + r * 0.4, y: y + r * 1.4, r: 0.015 }, { ...drop, x: x - r * 0.5, y: y + r * 2.4, r: 0.01 }]
        : []
      drops = [...drops, { ...drop, r: Math.min(r * 0.36, 0.024) }, ...second].slice(-most)
    },
    /** Water that jumps up. */
    jump: (at: Place, r: number): void => {
      const drop = { ...at, vx: (Math.random() - 0.5) * 0.3, vy: 1.1 + Math.random() * 1.6, vz: Math.random() * 0.3, r }
      drops = [...drops, { ...drop, tint: [0.1, 0.13, 0.15] as const, isSplash: true }].slice(-most)
    },
    /** `onRing` hears where one falls in, and how hard. */
    step: (dt: number, level: number, onRing: (at: Place, power: number) => void): void => {
      if (drops.length === 0) return
      const next: Array<Drop> = []
      for (const drop of drops) {
        drop.vy -= gravity * 1.5 * dt
        drop.x += drop.vx * dt
        drop.y += drop.vy * dt
        drop.z += drop.vz * dt
        if (drop.y > level) {
          next.push(drop)
          continue
        }
        if (drop.isSplash) continue
        onRing(drop, Math.min(1, drop.r * 42))
        const count = drop.r > 0.014 ? 5 : 2
        for (let i = 0; i < count; i++) {
          const a = Math.random() * Math.PI * 2
          const v = 0.25 + Math.random() * 0.5
          next.push({
            x: drop.x,
            y: level + 0.005,
            z: drop.z,
            vx: Math.cos(a) * v,
            vy: 0.9 + Math.random() * 1.5,
            vz: Math.sin(a) * v,
            r: drop.r * (0.24 + Math.random() * 0.26),
            tint: drop.tint,
            isSplash: true
          })
        }
      }
      drops = next.slice(-most)
      crowd.count = drops.length
      for (const [i, { r, tint, vy, x, y, z }] of drops.entries()) {
        crowd.numbers.set([x, y, z, r, ...tint, Math.abs(vy)], i * each)
      }
    },
    dispose: (): void => mesh.dispose()
  }
}
