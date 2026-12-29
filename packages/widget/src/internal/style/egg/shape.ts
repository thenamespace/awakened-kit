/**
 * The shape of the egg: 2 high, around the middle, and turned around its axis. A point on it has two angles: `around`, from the front, and
 * `up`, from the bottom to the top. What the shaders know of it is here too, so both sides agree.
 */

/** @internal */
export interface Point3 {
  readonly x: number
  readonly y: number
  readonly z: number
}

const widest = 0.76
/** How long one radian is on the way from the bottom to the top. */
const arc = 0.89

/** What is printed is laid over the front like a sheet, and over the back in a mirror, so nothing is squeezed where the egg is narrow. @internal */
export const printed = { w: 2.5, h: 2.8 } as const

/** The teeth of the lower half, once the rest is gone: how many there are, how high it stands and how far they reach. */
const teeth = { count: 17, y: -0.36, uneven: 0.19, sharp: 0.22 } as const

/** How far it is from the axis at a height. @internal */
export const radiusAt = (y: number): number =>
  widest * Math.sqrt(Math.max(0, 1 - y * y)) * (1 - 0.17 * y - 0.05 * y * y)

/** Where a point of the front is on the sheet that is printed, from its top left corner, each from 0 to 1. @internal */
export const onSheet = (x: number, y: number): { readonly u: number; readonly v: number } => {
  const r = radiusAt(y)

  return {
    u: (Math.asin(Math.max(-1, Math.min(1, x / r))) * r) / printed.w + 0.5,
    v: 0.5 - ((Math.acos(-y) - Math.PI / 2) * arc) / printed.h
  }
}

/** @internal */
export const pointAt = (around: number, up: number): Point3 => {
  const y = -Math.cos(up)
  const r = radiusAt(y)

  return { x: Math.sin(around) * r, y, z: Math.cos(around) * r }
}

/** The point of the egg on the way from one point to another, or `null` when that misses it. @internal */
export const meet = (from: Point3, to: Point3): Point3 | null => {
  const at = (t: number): Point3 => ({
    x: from.x + (to.x - from.x) * t,
    y: from.y + (to.y - from.y) * t,
    z: from.z + (to.z - from.z) * t
  })
  const isInside = ({ x, y, z }: Point3) => Math.hypot(x, z) < radiusAt(y)
  const steps = 160
  for (let i = 1; i <= steps; i++) {
    if (!isInside(at(i / steps))) continue
    let [low, high] = [(i - 1) / steps, i / steps]
    for (let j = 0; j < 12; j++) {
      const middle = (low + high) / 2
      if (isInside(at(middle))) high = middle
      else low = middle
    }

    return at(high)
  }

  return null
}

const tooth = (n: number) => Math.sin((n % teeth.count) * 12.9898) * 0.5 + 0.5

/** How high the lower half reaches on a side, once the rest is gone. @internal */
export const rimAt = (around: number): number => {
  const turn = around / (Math.PI * 2) + 0.5
  const t = (turn - Math.floor(turn)) * teeth.count
  const [i, f] = [Math.floor(t), t - Math.floor(t)]

  return teeth.y + (tooth(i) + (tooth(i + 1) - tooth(i)) * f) * teeth.uneven + (Math.abs(f - 0.5) - 0.25) * teeth.sharp
}

/** @internal */
export const eggShape = /* wgsl */ `
const TURN = 6.2831853;
fn profile(y: f32) -> f32 { return ${widest} * sqrt(max(0., 1. - y * y)) * (1. - .17 * y - .05 * y * y); }
fn onEgg(a: vec2f) -> vec3f {
  let y = -cos(a.y);
  return vec3f(sin(a.x) * profile(y), y, cos(a.x) * profile(y));
}
fn outOfEgg(a: vec2f) -> vec3f {
  let c = cos(a.y);
  let s = sin(a.y);
  let slope = ${widest} * (c * (1. + .17 * c - .05 * c * c) + s * s * (-.17 + .1 * c));
  return normalize(vec3f(sin(a.x) * s, -slope, cos(a.x) * s));
}
fn onPrint(a: vec2f) -> vec2f {
  let side = select(a.x, sign(a.x) * 3.1415927 - a.x, abs(a.x) > 1.5707963);
  return vec2f(side * profile(-cos(a.y)), (a.y - 1.5707963) * ${arc}) / vec2f(${printed.w}, ${printed.h}) + .5;
}
fn tooth(n: f32) -> f32 { return sin((n - ${teeth.count}. * floor(n / ${teeth.count}.)) * 12.9898) * .5 + .5; }
fn rimAt(around: f32) -> f32 {
  let t = fract(around / TURN + .5) * ${teeth.count}.;
  let f = fract(t);
  return ${teeth.y} + mix(tooth(floor(t)), tooth(floor(t) + 1.), f) * ${teeth.uneven} + (abs(f - .5) - .25) * ${teeth.sharp};
}
`

/** Where a height of the egg is, from its bottom to its top. @internal */
export const upAt = (y: number): number => Math.acos(-y)
