/** What the block breaks into. They fly out, hang in the air with the colours of the picture in them, and melt into drops. */
import { type Crowd, Mesh, type Paint } from "../../gpu/mesh.ts"
import { faceOut, Shape } from "../../gpu/shape.ts"
import type { Rgb } from "../../look/colour.ts"
import { clamp } from "../../look/colour.ts"
import { randomFrom } from "../../look/random.ts"
import { smooth } from "../../stage/spring.ts"
import { block, gemHalf } from "./hull.ts"

const shader = (isMirrored: boolean) => /* wgsl */ `
struct Shard { @location(3) at: vec4f, @location(4) axis: vec4f, @location(5) size: vec4f, @location(6) tint: vec4f }
struct Flying {
  @builtin(position) place: vec4f, @location(0) at: vec3f, @location(1) normal: vec3f, @location(2) own: vec3f,
  @location(3) @interpolate(flat) turn: vec4f, @location(4) @interpolate(flat) tint: vec4f, @location(5) @interpolate(flat) seen: f32
}
fn turned(v: vec3f, axis: vec3f, a: f32) -> vec3f { return v * cos(a) + cross(axis, v) * sin(a) + axis * dot(axis, v) * (1. - cos(a)); }
@vertex fn place(p: Point, shard: Shard) -> Flying {
  let own = p.position * shard.size.xyz;
  let at = shard.at.xyz + turned(own, shard.axis.xyz, shard.at.w);
  let n = turned(normalize(p.normal / shard.size.xyz), shard.axis.xyz, shard.at.w);
  let put = ${isMirrored ? "vec3f(at.x, 2. * u.uLevel - at.y, at.z)" : "at"};
  return Flying(frame.view * vec4f(put * u.uScale, 1.), at, n, p.position, vec4f(shard.axis.xyz, shard.at.w), shard.tint, shard.size.w);
}
@fragment fn paint(in: Flying) -> @location(0) vec4f {
  let v = normalize(in.at - eye());
  let n = normalize(in.normal);
  // It has a far side too, with edges of its own.
  let d = turned(refract(v, n, 1. / 1.31), in.turn.xyz, -in.turn.w);
  let q = in.own + d * .9 + (hash(vec2f(in.tint.w, 3.)) - .5) * .5;
  let m = turned(normalize(sign(q) * vec3f(.55, .62, .5) + q * .5), in.turn.xyz, in.turn.w);
  let through = refract(v, n, 1. / 1.31);
  let out = refract(through, -m, 1.31);
  let deep = 1. - .5 * abs(q.z);
  let f = .03 + .97 * pow(1. - saturate(dot(n, -v)), 4.);
  var c = select(night(reflect(through, -m)), night(out), dot(out, out) > .1) * .8;
  c += in.tint.rgb * (.35 + .75 * deep);
  c += night(reflect(v, n)) * f * 1.1;
  let edge = 1. - smoothstep(0., .1, abs(fract(max(abs(q.x), abs(q.y)) * 1.6) - .5));
  c += edge * .1;
  let a = in.seen * mix(.72, 1., f)${isMirrored ? " * .3" : ""};
  return vec4f(written(c) * a, a);
}
`

/** @internal */
export interface Place {
  readonly x: number
  readonly y: number
  readonly z: number
}

interface Shard {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  vz: number
  readonly axis: readonly [number, number, number]
  turn: number
  spin: number
  readonly size: readonly [number, number, number]
  readonly tint: Rgb
  readonly seed: number
  /** Small ones only fall. The others hang until it is their turn. */
  readonly isChip: boolean
  /** Seconds of rain until it melts. */
  readonly wait: number
  age: number
}

const most = 150
const each = 16
/** Units to a second, and to that again. @internal */
export const gravity = 5.2

/** A lump with fourteen flat sides, about 1 from its middle. */
const lump = (): Shape => {
  const random = randomFrom("shard")
  const corners = Array.from({ length: 9 }, (_, i): readonly [number, number, number] => {
    // Spread around a ball, each a little off.
    const y = 1 - ((i + 0.5) / 9) * 2
    const a = i * 2.4 + random() * 0.7
    const r = Math.sqrt(1 - y * y) * (0.75 + random() * 0.35)

    return [Math.cos(a) * r, y * (0.8 + random() * 0.3), Math.sin(a) * r]
  })
  const points: Array<number> = []
  for (const [i, a] of corners.entries()) {
    for (const [j, b] of corners.entries()) {
      for (const [k, c] of corners.entries()) {
        if (j <= i || k <= i || j === k) continue
        const [ux, uy, uz] = [b[0] - a[0], b[1] - a[1], b[2] - a[2]]
        const [vx, vy, vz] = [c[0] - a[0], c[1] - a[1], c[2] - a[2]]
        const n = [uy * vz - uz * vy, uz * vx - ux * vz, ux * vy - uy * vx] as const
        // It is a side when everything else is behind it.
        const isSide = corners.every((d, l) =>
          l === i || l === j || l === k || n[0] * (d[0] - a[0]) + n[1] * (d[1] - a[1]) + n[2] * (d[2] - a[2]) < 0
        )
        if (isSide) { for (const corner of [a, b, c]) points.push(...corner, 0, 0, 0, 0, 0) }
      }
    }
  }
  const shape = new Shape(new Float32Array(points), Array.from({ length: points.length / 8 }, (_, i) => i))
  faceOut(shape)

  return shape
}

/** `colourAt` is the colour of the picture at a point, from -1 to 1. @internal */
export const createShards = (
  paint: Omit<Paint, "blend" | "many" | "name" | "code">,
  code: string,
  order: number,
  mirroredOrder: number
) => {
  const crowd: Crowd = { numbers: new Float32Array(most * each), count: 0 }
  const create = (isMirrored: boolean, order: number) => {
    const mesh = new Mesh(lump(), {
      ...paint,
      name: isMirrored ? "mirrored shards" : "shards",
      code: code + shader(isMirrored),
      blend: "premultiplied",
      side: isMirrored ? "back" : "front",
      many: each / 4
    }, order)
    mesh.crowd = crowd

    return mesh
  }
  const mesh = create(false, order)
  const mirrored = create(true, mirroredOrder)
  let shards: ReadonlyArray<Shard> = []

  const sizeNow = ({ age, isChip, wait }: Shard, rain: number): number =>
    smooth(0, 0.05, age) * (isChip ? 1 - smooth(1.2, 1.5, age) : 1 - smooth(wait, wait + 0.4, rain))

  return {
    mesh,
    /** The same, seen in the water. */
    mirrored,
    reset: (): void => {
      shards = []
      crowd.count = 0
    },
    /** All of the block at once, around its middle. */
    burst: (middle: Place, colourAt: (x: number, y: number) => Rgb, random: () => number): void => {
      shards = Array.from({ length: 118 }, (_, i): Shard => {
        const [hx, hy, hz] = [(random() * 2 - 1) * block.w, (random() * 2 - 1) * block.h, (random() * 2 - 1) * block.d]
        const a = Math.atan2(hy, hx) + (random() - 0.5) * 0.7
        const isLarge = i < 26
        const far = 0.55 + random() ** 1.4 * (isLarge ? 1.1 : 2.1)
        // Nothing hangs in front of who is in the crystal.
        const ahead = random() < 0.62
        const out = gemHalf * (ahead ? 1.02 : 0.4) + far * 0.62
        const deep = ahead ? 0.1 + random() * 1.5 : -0.5 - random() * 1.6
        const [tx, ty] = [Math.cos(a) * out * 0.98, Math.sin(a) * out * 1.02 + 0.08]
        const stop = 5.6
        const s = isLarge ? 0.075 + random() * 0.1 : 0.018 + random() ** 2 * 0.07
        const long = 1 + random() * 1.5
        const axis = [random() - 0.5, random() - 0.5, random() - 0.5] as const
        const length = Math.hypot(...axis) || 1
        const [r, g, b] = colourAt(clamp(hx / block.w, -1, 1), clamp(hy / block.h, -1, 1))

        return {
          x: middle.x + hx * 0.6,
          y: middle.y + hy * 0.6,
          z: middle.z + hz * 0.5,
          // Fast enough to come to rest where it belongs.
          vx: (tx - hx * 0.6) * stop,
          vy: (ty - hy * 0.6) * stop,
          vz: (deep - hz * 0.5) * stop,
          axis: [axis[0] / length, axis[1] / length, axis[2] / length],
          turn: random() * 6.3,
          spin: (random() - 0.5) * 16,
          size: [s * (0.6 + random() * 0.7), s * long, s * (0.35 + random() * 0.6)],
          tint: [r * 0.55, g * 0.55, b * 0.55],
          seed: random() * 50,
          isChip: false,
          wait: 0.02 + random() * 0.62,
          age: 0
        }
      })
    },
    /** Splinters that jump off where it cracks. */
    chip: (at: Place, count: number, power: number): void => {
      const chips = Array.from({ length: count }, (): Shard => {
        const a = Math.random() * Math.PI * 2
        const v = (0.35 + Math.random() * 1.5) * power
        const s = 0.008 + Math.random() ** 2 * 0.026

        return {
          ...at,
          vx: Math.cos(a) * v,
          vy: Math.sin(a) * v * 0.8 + 0.7 * power,
          vz: 0.4 + Math.random() * power,
          axis: [0.6, 0.64, 0.48],
          turn: Math.random() * 6.3,
          spin: (Math.random() - 0.5) * 26,
          size: [s, s * 1.8, s * 0.6],
          tint: [0.2, 0.26, 0.3],
          seed: Math.random() * 50,
          isChip: true,
          wait: 0,
          age: 0
        }
      })
      shards = [...shards, ...chips].slice(-most)
    },
    /**
     * `rain` is for how long it has been raining, or 0. `orbit` turns all of them around `middle`, as if the eye went around. What melted is
     * told to `onDrop`, and what fell in the water to `onSplash`.
     */
    step: (
      dt: number,
      { level, middle, onDrop, onSplash, orbit, rain }: {
        readonly rain: number
        readonly orbit: number
        readonly middle: Place
        readonly level: number
        readonly onDrop: (at: Place, size: number, tint: Rgb) => void
        readonly onSplash: (at: Place, power: number) => void
      }
    ): void => {
      if (shards.length === 0) return
      const [c, s] = [Math.cos(orbit), Math.sin(orbit)]
      let next = 0
      const left: Array<Shard> = []
      for (const shard of shards) {
        const { axis, isChip, seed, size: [w, h, d], tint: [r, g, b], wait } = shard
        shard.age += dt
        const drag = Math.exp(-(isChip ? 0.6 : 5.6) * dt)
        shard.vx *= drag
        shard.vy *= drag
        shard.vz *= drag
        if (isChip) shard.vy -= gravity * dt
        shard.x += shard.vx * dt
        shard.y += shard.vy * dt + (isChip ? 0 : Math.sin(shard.age * 1.3 + seed) * 0.012 * dt)
        shard.z += shard.vz * dt
        // What spins slows down too, and goes on a little.
        shard.spin *= isChip ? 1 : Math.exp(-3.4 * dt)
        shard.turn += (shard.spin + (isChip ? 0 : Math.sign(shard.spin) * 0.35)) * dt
        const [qx, qz] = [shard.x - middle.x, shard.z - middle.z]
        const at = { x: middle.x + qx * c + qz * s, y: shard.y, z: middle.z + qz * c - qx * s }
        if (!isChip && rain > wait + 0.22) {
          onDrop(at, Math.cbrt(w * h * d), shard.tint)
          continue
        }
        if (isChip && shard.y < level) {
          onSplash(at, 0.25)
          continue
        }
        const k = sizeNow(shard, rain)
        if (k <= 0) continue
        left.push(shard)
        crowd.numbers.set(
          [at.x, at.y, at.z, shard.turn, ...axis, 0, w * k, h * k, d * k, 1, r, g, b, seed],
          next * each
        )
        next++
      }
      shards = left
      crowd.count = next
    },
    dispose: (): void => {
      mesh.dispose()
      mirrored.dispose()
    }
  }
}
