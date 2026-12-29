/**
 * Two round eyes of somebody who is asleep in something. The lids are shut in an arc, part in one movement, and then the pupils find
 * whoever is looking. A style says what is behind them.
 */
import { flat, Mesh } from "../gpu/mesh.ts"
import { sheetShape } from "../gpu/shape.ts"
import { none, type Texture, textureOf } from "../gpu/texture.ts"
import { number, pair, triple } from "../gpu/uniforms.ts"
import { cssToHex, toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { shared } from "./wgsl.ts"

const kinds = { visor: 0, goggles: 0, bare: 0, pixel: 1, image: 2, none: 3 } as const
/** How large a picture of eyes may be. */
const picture = { w: 0.42, h: 0.2 } as const

const eye = /* wgsl */ `
const APART = .205;
const WIDE = .112;
const PUPIL = .069;
/** Below 0 between the lids. d runs from the middle of an eye, and the lids meet where they are shut. */
fn lids(d: vec2f, open: f32) -> f32 {
  let x = d.x / WIDE;
  let bow = sqrt(max(0., 1. - x * x));
  let low = -.1 * bow - .012 + .034;
  let high = mix(low, .135 * bow - .012, open);
  let tall = max(mix(.0165, .004, open), (high - low) * .5);
  let slope = 1. + .8 * abs(x) * (1. - .4 * open);
  let across = max(abs(d.y - (high + low) * .5) - tall, 0.) / slope;
  let beside = max(abs(d.x) - WIDE * .985, 0.);
  let inside = max((abs(d.y - (high + low) * .5) - tall) / slope, abs(d.x) - WIDE);
  return select(inside, length(vec2f(across, beside)), across + beside > 0.);
}
`

/** What is behind the eyes. @internal */
export interface Ground {
  readonly name: string
  /** `fn ground(p: vec2f, near: f32) -> vec4f`, with its alpha in it. `near` is 1 at the eyes and 0 far from them. */
  readonly code: string
  /** Of the sheet they are painted on, and how far over its middle they are. */
  readonly size: number
  readonly y: number
}

const shaderOn = ({ code, size, y }: Ground): string =>
  /* wgsl */ `${shared}${eye}${code}
fn picture(t: vec4f, at: vec2f) -> vec4f { return vec4f(t.rgb * t.a, t.a) * step(abs(at.x), 1.) * step(abs(at.y), 1.); }
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let p = (in.uv - .5) * ${size.toFixed(2)};
  // The eyes are deeper in than what they look out of, so they move less than that does.
  var q = (p - vec2f(0., ${y}) - u.uShift) / u.uSize;
  let isPixel = abs(u.uKind - 1.) < .5;
  let aa = fwidth(q.x) * .8;
  if (isPixel) { q = (floor(q / .027) + .5) * .027; }
  let near = exp(-dot(q * vec2f(1.6, 2.6), q * vec2f(1.6, 2.6)));
  let behind = ground(p, near);
  let asleepAt = q / u.uAsleepHalf;
  let awakeAt = q / u.uAwakeHalf;
  let asleep = textureSample(uAsleep, sheet, asleepAt * .5 + .5);
  let awake = textureSample(uAwake, sheet, awakeAt * .5 + .5);
  var c = behind.rgb;
  if (u.uKind > 2.5) { return behind; }
  if (u.uKind > 1.5) {
    let seen = mix(picture(asleep, asleepAt), picture(awake, awakeAt), smoothstep(.3, .7, u.uOpen));
    return vec4f(mix(c, seen.rgb, seen.a) + u.uLight * seen.a * u.uGlow * .2, mix(behind.a, 1., seen.a)) * u.uSeen;
  }
  let d = vec2f(q.x - sign(q.x) * APART, q.y);
  let lid = lids(d, u.uOpen);
  let white = 1. - smoothstep(-aa, aa, lid);
  // The light of an eye falls on the dark around it.
  c += mix(u.uLight, u.uEye, .3) * exp(-max(lid, 0.) * 22.) * (.05 + .5 * u.uGlow) * (1. - white);
  var ball = mix(u.uEye, vec3f(1.), min(1., u.uGlow * .7));
  ball *= 1. - .16 * smoothstep(-.03, 0., lid) * u.uOpen;
  // The pupil looks where it is told, and the light goes round it.
  let look = d - vec2f(0., .012) - u.uGaze * vec2f(.04, .03);
  let pupil = (1. - smoothstep(-aa, aa, length(look * vec2f(1., .92)) - PUPIL * u.uPupil)) * smoothstep(.25, .7, u.uOpen);
  let glint = max(1. - smoothstep(-aa, aa, length(look - vec2f(.022, .027)) - .02), .8 - .8 * smoothstep(-aa, aa, length(look + vec2f(.024, .024)) - .0095));
  ball = mix(ball, mix(vec3f(.05, .035, .04), u.uLight * .32, smoothstep(PUPIL * .5, PUPIL, length(look))), pupil * step(.01, u.uPupil));
  ball = mix(ball, vec3f(1.), glint * pupil);
  return vec4f(mix(c, ball * mix(.62, 1., u.uLit), white), mix(behind.a, 1., white)) * u.uSeen;
}`

/** How far the light from the eyes reaches, in the units of the eyes. */
const span = 3.4

const shineShader = /* wgsl */ `${shared}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let p = (in.uv - .5) * ${span.toFixed(1)};
  let r = length(p * vec2f(.8, 1.));
  if (r >= ${(span / 2).toFixed(2)}) { return vec4f(0.); }
  var shafts = 0.;
  for (var side = -1.; side < 2.; side += 2.) {
    let d = p - vec2f(side * .205, 0.);
    let far = length(d);
    let a = atan2(d.y, d.x);
    let ray = around(a, 2.4, u.uTime * .3 + side * 9.) * around(a, 5.4, -u.uTime * .22 + side * 4.);
    // More of it falls than rises.
    let down = .6 + .4 * smoothstep(.6, -.8, d.y / max(far, .01));
    shafts += smoothstep(.1, .6, ray) * exp(-far * 1.75) * smoothstep(.26, .6, far) * down;
  }
  let halo = exp(-dot(p * vec2f(1.5, 2.8), p * vec2f(1.5, 2.8)));
  let streak = exp(-abs(p.y) * 34.) * exp(-abs(p.x) * 1.9) * u.uFlare;
  let light = 1. - exp(-(halo * .1 + shafts * 1.35 * u.uOpen + streak * .7) * u.uGlow);
  var c = mix(u.uLight, vec3f(1.), light * .3) * light * .6 * ease(${(span / 2).toFixed(2)}, .5, r);
  c += (hash(in.place.xy) - .5) / 200. * smoothstep(0., .02, c.g);
  return vec4f(max(c, vec3f(0.)), 0.);
}`

/** @internal */
export const createGaze = (ground: Ground, orders: { readonly eyes: number; readonly shine: number }) => {
  const uniforms = {
    uOpen: number(),
    uGlow: number(),
    uLit: number(1),
    /** How much of them shows at all. */
    uSeen: number(1),
    uKind: number(),
    uSize: number(1),
    /** How large the pupils are. Those of a light that is let go are small. */
    uPupil: number(1),
    /** Where they look, from -1 to 1. */
    uGaze: pair(),
    uShift: pair(),
    uLight: triple(1, 1, 1),
    uEye: triple(1, 1, 1),
    uTint: triple(),
    uAsleepHalf: pair(1, 1),
    uAwakeHalf: pair(1, 1)
  }
  const mesh = new Mesh(sheetShape(ground.size, ground.size), {
    name: `${ground.name} eyes`,
    code: flat + shaderOn(ground),
    uniforms,
    textures: { uAsleep: none, uAwake: none },
    blend: "premultiplied"
  }, orders.eyes)
  const shineUniforms = {
    uOpen: uniforms.uOpen,
    uGlow: uniforms.uGlow,
    uLight: uniforms.uLight,
    uTime: number(),
    /** The flash as they open. */
    uFlare: number()
  }
  const shine = new Mesh(sheetShape(span, span), {
    name: "gaze shine",
    code: flat + shineShader,
    uniforms: shineUniforms,
    blend: "light",
    hasDepth: false,
    isLit: () => uniforms.uGlow.value > 0
  }, orders.shine)
  let pictures: ReadonlyArray<Texture> = []

  const show = (name: "uAsleep" | "uAwake", image: HTMLImageElement | undefined): ReadonlyArray<Texture> => {
    if (image === undefined) {
      mesh.show(name, none)
      return []
    }
    const texture = textureOf(image)
    mesh.show(name, texture)
    const { naturalHeight: h, naturalWidth: w } = image
    const k = Math.min(picture.w / w, picture.h / h)
    uniforms[`${name}Half`].value.set(w * k, h * k)

    return [texture]
  }
  const forget = () => {
    for (const texture of pictures) texture.dispose()
  }

  return {
    mesh,
    shine,
    uniforms,
    shineUniforms,
    setLook: ({ appearance: { eyes }, palette, pictures: known }: Look): void => {
      uniforms.uKind.value = kinds[eyes.style]
      uniforms.uSize.value = eyes.size
      uniforms.uLight.value.set(...toRgb(palette.light))
      uniforms.uTint.value.set(...toRgb(palette.foil))
      uniforms.uEye.value.set(...toRgb(cssToHex(eyes.eye ?? "#fff8ec")))
      shine.isVisible = eyes.style !== "none"
      const asleep = eyes.image === null ? undefined : known.get(eyes.image)
      const awake = eyes.awakeImage === null ? undefined : known.get(eyes.awakeImage)
      forget()
      pictures = [...show("uAsleep", asleep), ...show("uAwake", awake ?? asleep)]
    },
    dispose: (): void => {
      forget()
      mesh.dispose()
      shine.dispose()
    }
  }
}
