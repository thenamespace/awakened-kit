/**
 * How a printed sheet takes the light of the room: as metal, as ink, under lacquer, with a film of colours on it. The sums are those of
 * three.js (MIT, copyright three.js authors, https://github.com/mrdoob/three.js), which this was compared with. They come from
 * Fdez-Agüera, "A Multiple-Scattering Microfacet Model", and Belcour and Barla, "A Practical Extension to Microfacet Theory for the
 * Modeling of Varying Iridescence".
 */
import { lastLevel } from "../gpu/room.ts"

/** `shaded` is a point of a sheet in the light of the room. `u` has the numbers of `createSurface`. @internal */
export const surfaceLight = /* wgsl */ `
const PI = 3.14159265;
fn schlick(f0: vec3f, facing: f32) -> vec3f { return f0 + (1. - f0) * exp2((-5.55473 * facing - 6.98316) * facing); }
fn lit(v: vec3f, n: vec3f, rough: f32) -> vec3f {
  let r = normalize(mix(reflect(-v, n), n, pow(rough, 4.)));
  let level = ${lastLevel}. * (1. - (1. - rough) * (1. - rough));
  return textureSampleLevel(room, inRoom, r, level).rgb * frame.light;
}
fn tableAt(rough: f32, facing: f32) -> vec2f { return textureSampleLevel(table, inRoom, vec2f(rough, facing), 0.).rg; }

struct Sent { once: vec3f, again: vec3f }
// Light that is sent back at once, and light that bounces between the bumps first.
fn sent(t: vec2f, f0: vec3f) -> Sent {
  let once = f0 * t.x + t.y;
  let lost = 1. - t.x - t.y;
  let average = f0 + (1. - f0) * .047619;
  return Sent(once, once * average / (1. - lost * average) * lost);
}

fn sensitivity(path: f32, shift: vec3f) -> vec3f {
  let phase = 2. * PI * path * 1e-9;
  let spread = vec3f(4.3278e9, 9.3046e9, 6.6121e9);
  var xyz = vec3f(5.4856e-13, 4.4201e-13, 5.2481e-13) * sqrt(2. * PI * spread)
    * cos(vec3f(1.6810e6, 1.7953e6, 2.2084e6) * phase + shift) * exp(-phase * phase * spread);
  xyz.x += 9.7470e-14 * sqrt(2. * PI * 4.5282e9) * cos(2.2399e6 * phase + shift.x) * exp(-4.5282e9 * phase * phase);
  return mat3x3f(
    3.2404542, -.9692660, .0556434,
    -1.5371385, 1.8760108, -.2040259,
    -.4985314, .0415560, 1.0572252
  ) * (xyz / 1.0685e-7);
}
// What a thin film over a colour sends back, as the colour it seems to have from straight ahead.
fn film(facing: f32, base: vec3f) -> vec3f {
  const ior = 1.5;
  const thick = 390.;
  let inside = sqrt(1. - (1. - facing * facing) / (ior * ior));
  let r0 = pow((ior - 1.) / (ior + 1.), 2.);
  let first = schlick(vec3f(r0), facing).x;
  let through = 1. - first;
  let root = sqrt(clamp(base, vec3f(0.), vec3f(.9999)));
  let below = (1. + root) / (1. - root);
  let r1 = (below - ior) / (below + ior);
  let second = schlick(r1 * r1, inside);
  let shift = PI + select(vec3f(0.), vec3f(PI), below < vec3f(ior));
  let both = clamp(first * second, vec3f(1e-5), vec3f(.9999));
  let rest = through * through * second / (1. - both);
  let path = 2. * ior * thick * inside;
  let r = sqrt(both);
  var c = (rest - through) * r;
  var sum = first + rest + c * 2. * sensitivity(path, shift);
  c *= r;
  sum += c * 2. * sensitivity(2. * path, 2. * shift);
  let x5 = min(pow(1. - facing, 5.), .9999);
  return (max(sum, vec3f(0.)) - x5) / (1. - x5);
}

// Keeps the colours of the print, and rolls off only what is brighter than paper (Khronos PBR Neutral).
fn developed(light: vec3f) -> vec3f {
  const from_ = .76;
  let least = min(light.r, min(light.g, light.b));
  var c = light - select(.04, least - 6.25 * least * least, least < .08);
  let peak = max(c.r, max(c.g, c.b));
  if (peak < from_) { return c; }
  let d = 1. - from_;
  let top = 1. - d * d / (peak + d - from_);
  c *= top / peak;
  return mix(c, vec3f(top), 1. - 1. / (.15 * (peak - top) + 1.));
}
fn written(c: vec3f) -> vec3f {
  return select(1.055 * pow(max(c, vec3f(0.)), vec3f(1. / 2.4)) - .055, c * 12.92, c <= vec3f(.0031308));
}

// relief is what is pressed out of it there, and on is how much of the material shows.
fn shaded(colour: vec3f, relief: vec3f, on: f32, uv: vec2f, at: vec3f, flat_: vec3f) -> vec3f {
  let v = normalize(vec3f(0., 0., frame.distance) - at);

  // The directions of the picture on the sheet. Down is positive here, and up is in the picture.
  let q0 = dpdx(at);
  let q1 = -dpdy(at);
  let s0 = dpdx(uv);
  let s1 = -dpdy(uv);
  let p1 = cross(q1, flat_);
  let p0 = cross(flat_, q0);
  let t = p1 * s0.x + p0 * s1.x;
  let b = p1 * s0.y + p0 * s1.y;
  let long = max(dot(t, t), dot(b, b));
  let scale = select(inverseSqrt(long), 0., long == 0.);
  let bump = relief * 2. - 1.;
  let n = normalize(t * scale * bump.x * u.uFolds + b * scale * bump.y * u.uFolds + flat_ * bump.z);

  let metal = u.uMetal * on;
  let turn = max(abs(dpdx(flat_)), abs(dpdy(flat_)));
  let bent = max(turn.x, max(turn.y, turn.z));
  let rough = min(max(mix(.88, u.uRough, on), .045) + bent, 1.);
  let coat = u.uCoat * on;
  let coatRough = min(max(u.uCoatRough, .045) + bent, 1.);

  let facing = saturate(dot(n, v));
  let t0 = tableAt(rough, facing);
  var ink = vec3f(.04);
  var foil = colour;
  if (u.uFilm > 0.) {
    ink = mix(ink, film(facing, ink), u.uFilm);
    foil = mix(foil, film(facing, colour), u.uFilm);
  }
  let asInk = sent(t0, ink);
  let asFoil = sent(t0, foil);
  // Brushed metal smears the room across the brush.
  var across = n;
  if (u.uBrushed > 0.) {
    let along = b * scale;
    let up = normalize(cross(cross(along, v), along));
    across = normalize(mix(up, n, pow(1. - u.uBrushed * (1. - rough), 4.)));
  }
  let around = textureSampleLevel(room, inRoom, n, ${lastLevel}.).rgb * frame.light;
  let body = around * colour * (1. - metal) * (1. - asInk.once - asInk.again);
  let gloss = lit(v, across, rough) * mix(asInk.once + asInk.again, asFoil.once + asFoil.again, metal);

  var glow = colour * u.uGlow;
  if (u.uHolo + u.uGlitter > 0.) {
    // Dark ink stays dark, so eyes and text can be read.
    let rich = saturate(metal * 1.4) * mix(.14, 1., smoothstep(.01, .2, dot(colour, vec3f(.3, .59, .11))));
    let swing = dot(n.xy, vec2f(1.5, 1.1)) + dot(v.xy, vec2f(1.6, 1.1));
    let place = dot(uv, vec2f(1.1, .8));
    let bow = .5 + .5 * cos(6.28318 * (place * 1.2 + swing * .8 + vec3f(0., .33, .67)));
    let band = pow(.5 + .5 * cos(6.28318 * (place * .8 + swing * .55)), 2.);
    glow += u.uHolo * rich * bow * (.1 + .5 * band) * u.uLevel;
    var q = fract(floor(uv * vec2f(170., 255.)) * vec2f(.1234, .4562));
    q += dot(q, q + 45.32);
    let h = fract(q.x * q.y * 91.7);
    let twinkle = pow(.5 + .5 * cos(h * 97. + swing * (9. + h * 16.)), 14.) * step(.5, fract(h * 7.3));
    glow += u.uGlitter * rich * twinkle * mix(vec3f(1.), bow, .5) * 1.7 * u.uLevel;
  }

  let over = saturate(dot(flat_, v));
  let lacquer = tableAt(coatRough, over);
  var c = body + gloss + glow;
  c = c * (1. - coat * schlick(vec3f(.04), over)) + lit(v, flat_, coatRough) * (.04 * lacquer.x + lacquer.y) * coat;
  return written(developed(c));
}
`

/** @internal */
export const surfaceShader = /* wgsl */ `${surfaceLight}
@fragment fn paint(in: Seen, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  let print = textureSample(uPrint, sheet, in.uv);
  let relief = textureSample(uRelief, sheet, in.uv).xyz;
  // Without a mask it shines everywhere. With one, what is left out is dull ink.
  let on = mix(1., textureSample(uMask, sheet, in.uv).r, u.uIsMasked);
  let flat_ = normalize(in.normal) * select(-1., 1., isFront);
  return vec4f(shaded(print.rgb * u.uTint, relief, on, in.uv, in.at, flat_), print.a);
}
`
