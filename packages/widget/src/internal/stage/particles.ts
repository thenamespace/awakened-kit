/** Bits that fly: flecks that tumble and flash, glints, streaks that point the way they go, and whatever a site chose. */
import type * as Light from "../../Light.ts"
import { Mesh } from "../gpu/mesh.ts"
import { sheetShape } from "../gpu/shape.ts"
import { none, type Texture, textureOf } from "../gpu/texture.ts"
import type { Rgb } from "../look/colour.ts"
import { shared } from "./wgsl.ts"

const most = 900

/** @internal */
export interface Bit {
  readonly shape: Shape
  readonly colour: Rgb
  x: number
  y: number
  z: number
  vx: number
  vy: number
  spin: number
  turn: number
  tumble: number
  roll: number
  size: number
  age: number
  life: number
  drag: number
  gravity: number
}

const shapes = {
  fleck: 0,
  glint: 1,
  streak: 2,
  petal: 3,
  pixel: 4,
  star: 5,
  heart: 6,
  bubble: 7,
  dot: 8,
  picture: 9
} as const

/** @internal */
export type Shape = keyof typeof shapes

/** How a kind of bits flies. */
interface Flight {
  readonly shape: Shape
  readonly size: readonly [least: number, more: number]
  readonly life: readonly [least: number, more: number]
  readonly drag: number
  readonly gravity: number
}

/** @internal */
export const flights: Readonly<Record<Exclude<Light.Particles, "none">, Flight>> & { readonly picture: Flight } = {
  foil: { shape: "fleck", size: [5, 8], life: [1.1, 1.5], drag: 2.6, gravity: 420 },
  confetti: { shape: "fleck", size: [9, 9], life: [1.6, 1.8], drag: 2.8, gravity: 340 },
  petals: { shape: "petal", size: [14, 12], life: [2.2, 2], drag: 3, gravity: 150 },
  pixels: { shape: "pixel", size: [6, 9], life: [1.1, 1.3], drag: 2.8, gravity: 260 },
  sparks: { shape: "streak", size: [3, 5], life: [0.5, 0.8], drag: 2.4, gravity: 260 },
  stars: { shape: "star", size: [12, 16], life: [1.3, 1.5], drag: 2.8, gravity: 200 },
  hearts: { shape: "heart", size: [14, 14], life: [1.6, 1.6], drag: 3.2, gravity: -70 },
  bubbles: { shape: "bubble", size: [12, 24], life: [1.8, 1.8], drag: 3.2, gravity: -120 },
  embers: { shape: "dot", size: [4, 6], life: [1.2, 1.6], drag: 2.4, gravity: -190 },
  picture: { shape: "picture", size: [26, 22], life: [1.6, 1.6], drag: 2.8, gravity: 260 }
}

const shader = /* wgsl */ `
struct Bit { @location(3) at: vec4f, @location(4) turn: vec4f, @location(5) tint: vec4f }
struct Flying {
  @builtin(position) place: vec4f, @location(0) uv: vec2f, @location(1) tint: vec4f, @location(2) @interpolate(flat) shape: f32
}
/** A bit is so wide and so high, and is turned around x, then y, then z. */
@vertex fn place(p: Point, bit: Bit) -> Flying {
  let c = cos(bit.turn.xyz);
  let s = sin(bit.turn.xyz);
  var q = vec3f(p.position.xy * vec2f(bit.at.w, bit.turn.w), 0.);
  q = vec3f(q.x * c.z - q.y * s.z, q.x * s.z + q.y * c.z, 0.);
  q = vec3f(q.x * c.y, q.y, -q.x * s.y);
  q = vec3f(q.x, q.y * c.x - q.z * s.x, q.y * s.x + q.z * c.x);
  // The alpha and the shape share a number: the shape is what is whole of it.
  return Flying(frame.view * vec4f(q + bit.at.xyz, 1.), p.uv, vec4f(bit.tint.rgb, fract(bit.tint.a)), floor(bit.tint.a));
}
fn solid(d: f32) -> f32 { let aa = fwidth(d) + .001; return 1. - smoothstep(-aa, aa, d); }
@fragment fn paint(in: Flying) -> @location(0) vec4f {
  let p = in.uv * 2. - 1.;
  let q = abs(p);
  let r = length(p);
  let picture = textureSample(uPicture, sheet, in.uv);
  var a = 1.;
  var glows = 0.;
  var c = in.tint.rgb;
  switch i32(in.shape) {
    case 0: { a = step(q.x, .9) * step(q.y, .55); }
    case 1: {
      a = saturate(1.15 - q.x * q.y * 26. - (q.x + q.y) * 1.05);
      a = a * a + .55 * exp(-r * r * 22.);
      glows = 1.;
    }
    case 2: { a = (1. - p.y * p.y) * smoothstep(-1., .9, p.x) * (1. - smoothstep(.9, 1., p.x)); glows = 1.; }
    case 3: { a = solid(q.y - .52 * (1. - pow(q.x, 2.2)) * (1. + .35 * p.x)); c *= .82 + .22 * p.x; }
    case 4: { a = 1.; }
    case 5: {
      let k = 6.28318 / 5.;
      let turn = atan2(p.x, p.y) + k * .5;
      let m = abs(turn - k * floor(turn / k) - k * .5);
      // From a tip to the notch beside it.
      let tip = vec2f(.98, 0.);
      let side = normalize(vec2f(.364, .264) - tip);
      a = solid(dot(r * vec2f(cos(m), sin(m)) - tip, vec2f(side.y, -side.x)));
    }
    case 6: {
      let h = vec2f(q.x * 1.1, p.y * 1.1 + .28);
      let low = min(length(h - vec2f(0., 1.)), length(h - .5 * max(h.x + h.y, 0.))) * sign(h.x - h.y);
      a = solid(select(low, length(h - vec2f(.25, .75)) - .3536, h.x + h.y > 1.));
    }
    case 7: {
      let shine = p - vec2f(-.4, .45);
      a = min(ease(1., .93, r) * (.1 + .9 * smoothstep(.72, .97, r)) + .8 * exp(-dot(shine, shine) * 40.), 1.);
    }
    case 8: { a = exp(-r * r * 3.2) * ease(1., .6, r); glows = .5; }
    default: { a = picture.a; c = picture.rgb; }
  }
  a *= in.tint.a;
  // What glows only adds light, so it shows over the page too.
  return vec4f(c * a, a * (1. - glows));
}`

/** Each has a place and a width, a turn and a height, and a colour. */
const each = 12

/** @internal */
export const createParticles = () => {
  const mesh = new Mesh(sheetShape(1, 1), {
    name: "bits",
    code: shared + shader,
    uniforms: {},
    textures: { uPicture: none },
    blend: "premultiplied",
    hasDepth: false,
    side: "both",
    many: each / 4
  }, 20)
  const crowd = { numbers: new Float32Array(most * each), count: 0 }
  mesh.crowd = crowd
  let bits: ReadonlyArray<Bit> = []
  let picture: Texture | null = null

  const place = (i: number, bit: Bit) => {
    const { colour: [r, g, b], shape } = bit
    const t = bit.age / bit.life
    const isFleck = shape === "fleck"
    const isStreak = shape === "streak"
    const tumbles = isFleck || shape === "petal"
    const flash = isFleck ? 0.4 + 0.9 * Math.abs(Math.sin(bit.tumble)) ** 3 : 1
    // What is solid stays to the end of its life, and light fades away.
    const alpha = Math.min(1, t * 12) * (1 - t) ** (shape === "glint" || isStreak ? 1.4 : 0.6)
    const turn = isStreak
      ? Math.atan2(bit.vy, bit.vx)
      : tumbles
      ? bit.spin
      : shape === "pixel"
      ? 0
      : Math.sin(bit.spin * 0.6) * 0.5
    const size = bit.size * (isFleck ? 1 : 1 - t * 0.35)
    const [w, h] = isStreak ? [bit.size * 9 * (1 - t * 0.7), bit.size * 0.55] : [size, size]
    crowd.numbers.set([
      bit.x,
      bit.y,
      bit.z,
      w,
      tumbles ? bit.tumble : 0,
      tumbles ? bit.tumble * 0.6 : 0,
      turn,
      h,
      r * flash,
      g * flash,
      b * flash,
      shapes[shape] + Math.min(alpha, 0.999)
    ], i * each)
  }

  return {
    mesh,
    setPicture: (image: HTMLImageElement | undefined): void => {
      picture?.dispose()
      picture = image === undefined ? null : textureOf(image)
      mesh.show("uPicture", picture ?? none)
    },
    emit: (shape: Shape, bit: Partial<Bit> & { readonly x: number; readonly y: number }, colour: Rgb): void => {
      // The oldest makes room.
      bits = [...bits.slice(1 - most), {
        shape,
        colour,
        z: 60,
        vx: 0,
        vy: 0,
        spin: Math.random() * 6.3,
        turn: (Math.random() - 0.5) * 9,
        tumble: Math.random() * 6.3,
        roll: (Math.random() - 0.5) * (shape === "petal" ? 7 : 22),
        size: 6,
        age: 0,
        life: 1,
        drag: 1.8,
        gravity: 0,
        ...bit
      }]
    },
    clear: (): void => {
      bits = []
      crowd.count = 0
    },
    step: (dt: number): void => {
      if (bits.length > 0) bits = bits.filter(({ age, life }) => age + dt < life)
      crowd.count = bits.length
      for (const [i, bit] of bits.entries()) {
        bit.age += dt
        const drag = Math.exp(-bit.drag * dt)
        bit.vx *= drag
        bit.vy = bit.vy * drag - bit.gravity * dt
        bit.x += bit.vx * dt
        bit.y += bit.vy * dt
        bit.spin += bit.turn * dt
        bit.tumble += bit.roll * dt
        place(i, bit)
      }
    },
    dispose: (): void => {
      mesh.dispose()
      picture?.dispose()
    }
  }
}
