/** What every point of the ice knows: where it is, how thick the frost is there, what is written in it, and the water that stands on it. */
import { lastLevel } from "../../gpu/room.ts"
import { shared } from "../../stage/wgsl.ts"
import { block, picture } from "./shape.ts"
import { footTop, papers } from "./words.ts"

/** Beads of water that run down. @internal */
export const mostDrops = 8

const { facts, name } = papers
const f = (value: number): string => value.toFixed(4)

/** @internal */
export const written = /* wgsl */ `
fn written(c: vec3f) -> vec3f {
  return select(1.055 * pow(max(c, vec3f(0.)), vec3f(1. / 2.4)) - .055, c * 12.92, c <= vec3f(.0031308));
}
fn sees(d: vec3f, rough: f32) -> vec3f {
  return textureSampleLevel(room, inRoom, normalize(u.turned * d), rough * ${lastLevel}.).rgb * frame.light;
}
`

/** @internal */
export const iceShader = /* wgsl */ `${shared}${written}
const MIDDLE = vec2f(0., ${f(picture.y)});
const SIDE = ${f(picture.half)};
struct Ice { @builtin(position) place: vec4f, @location(0) at: vec3f, @location(1) normal: vec3f }
@vertex fn place(p: Point) -> Ice {
  return Ice(frame.view * u.world * vec4f(p.position, 1.), p.position, p.normal);
}
// From the stage into the block. It is hardly ever stretched, but it can be.
fn into(at: vec3f) -> vec3f {
  let q = at - u.world[3].xyz;
  let m = mat3x3f(u.world[0].xyz, u.world[1].xyz, u.world[2].xyz);
  return vec3f(dot(m[0], q) / dot(m[0], m[0]), dot(m[1], q) / dot(m[1], m[1]), dot(m[2], q) / dot(m[2], m[2]));
}
// Points on the sides go on where the front ends, as if it was unfolded.
fn unfolded(at: vec3f, n: vec3f) -> vec2f { return at.xy + n.xy * (u.uHalf.z - at.z) * .9; }
// How much is wiped away for a letter, sharp and with what lies around it.
fn words(p: vec2f, back: f32) -> vec2f {
  if (back > .5) {
    let at = vec2f(-p.x / ${f(facts.w * 2)}, p.y / ${f(facts.h * 2)}) + .5;
    if (u.uTold < .01 || abs(at.y - .5) > .5) { return vec2f(0.); }
    return vec2f(textureSample(uFacts, sheet, at).r, textureSampleBias(uFacts, sheet, at, 3.).r) * u.uTold;
  }
  let at = vec2f(p.x / ${f(name.w * 2)}, (p.y - ${f(name.y)}) / ${f(name.h * 2)}) + .5;
  if (u.uNamed < .01 || abs(at.y - .5) > .5) { return vec2f(0.); }
  return vec2f(textureSample(uName, sheet, at).r, textureSampleBias(uName, sheet, at, 3.).r) * u.uNamed;
}
// How thick the frost is: x with its crystals, y without them.
fn frostAt(p: vec2f, back: f32, lod: f32) -> vec2f {
  let on = p / vec2f(${f(block.w)}, 1.) * .5 * u.uMirror + .5;
  // Past the edge it is the same sheet again, the other way round.
  let crystals = textureSampleLevel(uCrystals, sheet, 1. - abs(1. - abs(on)), lod).r;
  let mist = cloud(p * 1.9 + 11.);
  let q = abs(p) - u.uHalf.xy;
  let rim = exp(-max(0., -max(q.x, q.y)) * 5.);
  let wiped = textureSampleLevel(uWiped, sheet, vec2f(p.x / ${f(block.w * 2)}, p.y * .5) + .5, 0.).r * (1. - back);
  var thick = u.uFrost * (.3 + .55 * mist + .55 * rim);
  // What a finger took off, and what the warmth takes after that. Both go round the crystals.
  let off = max(wiped * 1.9, u.uMelt * (1.7 - .45 * rim));
  thick -= off * (1. - .35 * crystals);
  // What was wiped lies along the edge.
  let heap = wiped * exp(-pow((thick - .1) / .12, 2.)) * .5;
  // Once it is polished, only its foot and its back are frosted.
  let foot = ease(${f(footTop + 0.05)}, ${
  f(footTop - 0.03)
}, p.y - crystals * .05 - mist * .07) * u.uNamed * (1. - back);
  thick = max(thick, max(foot, back * u.uTold) * (.55 + .35 * mist + .25 * rim));
  return vec2f(saturate(thick + heap + crystals * .55 * smoothstep(-.05, .3, thick)), thick);
}
// It melted and froze again, so it is not flat: which way it leans.
fn wave(p: vec2f) -> vec2f {
  let q = p + vec2f(sin(p.y * 3.7 + 1.), sin(p.x * 4.1)) * .16;
  return vec2f(
    cos(q.x * 6.3 + q.y * 2.1) * .6 + cos(q.x * 3.1 - q.y * 7.7 + 2.) * .4,
    cos(q.y * 5.2 - q.x * 1.7 + 4.) * .6 + cos(q.y * 9.1 + q.x * 4.4) * .4
  ) * .05;
}
fn bead(p: vec2f, size: f32, seed: f32) -> vec3f {
  let g = p * size;
  let id = floor(g);
  let h = hash(id + seed);
  let k = hash(id + seed + 41.);
  let r = .1 + .26 * k * k;
  let q = (fract(g) - .5 - (vec2f(h, k) - .5) * .5) * vec2f(1., .86) / r;
  return vec3f(q, 1.) * step(.66, fract(h * 7.7 + seed * .1)) * (1. - smoothstep(.86, 1., length(q)));
}
// Water that stands on it, and the beads that run: how they bend the surface, and where they are.
fn water(p: vec2f, clear: f32) -> vec3f {
  let outside = smoothstep(-.02, .05, roundBox(p - MIDDLE, vec2f(SIDE), .05));
  let wet = clear * max(u.uWet, u.uDamp * outside);
  if (wet < .01) { return vec3f(0.); }
  for (var i = 0; i < ${mostDrops}; i++) {
    let drop = u.uDrops[i];
    if (drop.z <= 0.) { continue; }
    var q = (p - drop.xy) / drop.z;
    // What runs is longer behind.
    q.y *= select(1., 1. / (1. + drop.w), q.y > 0.);
    let r = length(q);
    if (r < 1.) { return vec3f(q, 1.) * (1. - smoothstep(.88, 1., r)); }
  }
  // The small ones dry first.
  let b = bead(p, 15., 3.) * smoothstep(.02, .3, wet);
  if (b.z > .01) { return b; }
  return bead(p + .37, 27., 8.) * smoothstep(.55, .9, wet);
}
// How far a point is from a crack, once it has come that far: 1 is on it. x is what breaks, and y the hairlines beside that.
fn crackAt(p: vec2f, wide: f32) -> vec2f {
  let t = textureSampleLevel(uCracks, sheet, vec2f(p.x / ${f(block.w * 2)}, p.y * .5) + .5, 0.);
  let own = wide * (.45 + 1.1 * noise(p * 9.));
  return vec2f(smoothstep(own, 0., t.r) * smoothstep(0., .07, u.uCrack - t.g), smoothstep(own * .8, 0., t.b) * smoothstep(.1, .3, u.uCrack - t.g));
}
`
