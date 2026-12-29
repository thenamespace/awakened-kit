/**
 * The light that comes out of the eyes. It is added up from points along each eye, so it follows their shape: a halo in the air, the foil
 * lit around the band, and slow shafts once they are open.
 */
import { flat, Mesh } from "../../gpu/mesh.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { number, pair, triple } from "../../gpu/uniforms.ts"
import { fromLch, lchOf, toRgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { eyeShape, eyeStyle, eyeUnit } from "../../stage/eyesShader.ts"
import { shared } from "../../stage/wgsl.ts"

/** How far it reaches, in the units of the eyes. */
const span = 120

/** The lightest that foil lights up. */
const pale = 0.66

const shader = /* wgsl */ `${shared}${eyeShape}
const REACH = ${(span / 2).toFixed(1)};
fn glowing(light: f32) -> f32 { return 1. - exp(-light); }
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let p = (in.uv - .5) * vec2f(${span.toFixed(1)}, -${span.toFixed(1)});
  if (length(p) >= REACH) { return vec4f(0.); }
  var near = 0.;
  var far = 0.;
  var shafts = 0.;
  // Nine points along each eye. One eye is the other in a mirror, so a point of both is one sum.
  for (var i = 0; i < 9; i++) {
    let x = (f32(i) / 4. - 1.) * eyeWide(u.uOpen);
    let off = vec2f(p.x - 6. - x, p.x + 6. + x);
    let down = p.y - eyeMiddle(x, -x, u.uOpen);
    let dd = off * off + down * down;
    let a = 1. + dd * .42;
    let b = 1. + dd * .022;
    near += (a.x + a.y) / (a.x * a.y);
    far += (b.x + b.y) / (b.x * b.y);
  }
  for (var side = -1.; side < 2. && u.uOpen > 0.; side += 2.) {
    let d = p - vec2f(side * 6., .8);
    let r = length(d);
    let a = atan2(d.y, d.x);
    let ray = around(a, 2.6, u.uTime * .28 + side * 9.) * around(a, 5.2, -u.uTime * .2 + side * 4.);
    shafts += smoothstep(.12, .62, ray) * exp(-r / 11.) * smoothstep(1.5, 7., r);
  }
  near /= 9.;
  far /= 9.;
  let onCard = 1. - smoothstep(-.4, .4, roundBox(p - vec2f(0., u.uDrop), u.uCard, u.uCorner));
  let onBand = 1. - smoothstep(-.25, .25, eyeBand(eyeGrid(p, u.uStyle), u.uStyle));
  let halo = near * near;
  let fall = far * far;
  let streak = exp(-abs(p.y - .6) / .5) * exp(-abs(p.x) / 13.) * smoothstep(4., 11., abs(p.x)) * u.uFlare;
  // More light reaches further, and never burns out: the eyes stay the brightest thing, and keep their shape.
  let foil = glowing((halo * 1.5 + fall * .95 + shafts * u.uOpen * .85 + streak * .5) * u.uGlow) * .72;
  let glass = glowing((halo * 2.2 + fall * .05 + streak * .2) * u.uGlow) * .4;
  let air = glowing((fall * .2 + shafts * u.uOpen * .35 + streak * .4) * u.uGlow) * .42;
  // Foil takes the light in its own colour. Black glass keeps the halo and little else.
  var c = mix(u.uLight * mix(air, glass, onBand), mix(u.uFoil, u.uLight, .2 + .25 * foil) * foil, onCard * (1. - onBand));
  c *= ease(REACH, ${(span * 0.24).toFixed(1)}, length(p));
  // A little noise, so a slow fade in the dark shows no steps.
  c += (hash(in.place.xy) - .5) / 200. * smoothstep(0., .02, c.g);
  return vec4f(max(c, vec3f(0.)), 0.);
}`

/** @internal */
export const createEyeshine = (order: number) => {
  const uniforms = {
    uOpen: number(),
    uGlow: number(),
    /** The flash as they open. */
    uFlare: number(),
    uTime: number(),
    /** From the eyes down to the middle of the card, in the units of the eyes. */
    uDrop: number(),
    /** Half the card and its corners, in the same units: light on the card ends where the card does. */
    uCard: pair(16.75, 23.4),
    uCorner: number(2.1),
    uStyle: number(),
    uLight: triple(1, 1, 1),
    uFoil: triple()
  }
  const mesh = new Mesh(sheetShape(span * eyeUnit, span * eyeUnit), {
    name: "eyeshine",
    code: flat + shader,
    uniforms,
    blend: "light",
    isLit: () => uniforms.uGlow.value > 0
  }, order)

  return {
    mesh,
    uniforms,
    setLook: ({ appearance: { eyes }, palette }: Look): void => {
      uniforms.uStyle.value = eyeStyle[eyes.style]
      // Pale foil lights up in a deeper shade of itself: white eyes cannot be seen on white.
      const { c, h, l } = lchOf(palette.foil)
      uniforms.uFoil.value.set(...fromLch(l > pale ? { l: pale, c: c * 1.6, h } : { l, c, h }))
      uniforms.uLight.value.set(...toRgb(palette.light))
    }
  }
}
