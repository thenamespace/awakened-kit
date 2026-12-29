/** What a ray sees of the ice. It bends as it goes in, meets the picture, splits and bubbles, and is mirrored by the sides until it finds a way out. */
import { block, table } from "./hull.ts"

/** @internal */
export const tracing = /* wgsl */ `
fn toIce(v: vec3f) -> vec3f { return vec3f(dot(v, u.uAcross), dot(v, u.uUp), dot(v, u.uOut)); }
fn toStage(v: vec3f) -> vec3f { return u.uAcross * v.x + u.uUp * v.y + u.uOut * v.z; }
fn isGem() -> bool { return u.uGem > .5; }

struct Way { near: f32, far: f32 }
fn crossing(o: vec3f, d: vec3f) -> Way {
  var w = Way(-1e5, 1e5);
  for (var i = 0; i < i32(u.uSides); i++) {
    let side = u.uPlanes[i];
    let steep = dot(side.xyz, d);
    let gap = side.w - dot(side.xyz, o);
    if (abs(steep) < 1e-5) { if (gap < 0.) { return Way(1e5, -1e5); } continue; }
    if (steep < 0.) { w.near = max(w.near, gap / steep); } else { w.far = min(w.far, gap / steep); }
  }
  return w;
}
/** Which way it looks at a point of its outside. Two sides that meet are round between them. */
fn facing(p: vec3f) -> vec3f {
  var n = vec3f(0.);
  for (var i = 0; i < i32(u.uSides); i++) {
    let side = u.uPlanes[i];
    n += side.xyz * exp((dot(side.xyz, p) - side.w) * u.uSharp);
  }
  return normalize(n);
}
/** It melted and froze again: hollows, with ridges between them. */
fn hollows(p: vec3f) -> vec3f {
  let q = p + .13 * sin(p.yzx * 4.7 + vec3f(1., 4., 2.));
  return cos(q.yzx * 7.3 + q.zxy * 3.1 + vec3f(.4, 2.1, 5.)) * .6 + cos(q.zxy * 15.1 + q.xyz * 6.7 + vec3f(3., 1., .5)) * .28
    + cos(q.xyz * 33. + 2.2 * sin(q.yzx * 19.)) * .1;
}
fn skin(p: vec3f) -> vec3f {
  let n = facing(p);
  if (isGem()) { return n; }
  // The front is smoother, or nobody could tell what is in it.
  return normalize(n + hollows(p) * .1 * mix(1., .3, smoothstep(.75, .98, abs(n.z))));
}
/** The picture as light, and how much of it there is here. Seen straight on it is as it was drawn. Its edges are lost in the ice. */
fn pictured(p: vec2f, soft: f32) -> vec4f {
  let q = p / u.uHalf;
  let c = textureSampleLevel(uPicture, sheet, q * .5 + .5, u.uFar + soft).rgb;
  if (isGem()) { return vec4f(select(c, unfilm(c), soft < .8), 1. - smoothstep(.985, 1., max(abs(q.x), abs(q.y)))); }
  let e = length(max(abs(q) - .7, vec2f(0.))) / .3;
  let on = 1. - smoothstep(.2, 1., e + (cloud(p * 5.) - .45) * .9 + (noise(p * 34.) - .5) * .12);
  // The cold took its colours. They come back from the middle.
  let cold = .8 * u.uCold * ease(u.uThaw - .35, u.uThaw + .05, length(p));
  return vec4f(mix(select(unfilm(c), c, soft > 1.), mix(c, vec3f(luma(c)), .3) * u.uChill, cold), on);
}
/** A split in the ice: a silver sheet, bright where it is seen from its side. */
fn split(o: vec3f, d: vec3f, far: f32, n: vec3f, at: vec3f, wide: f32, seed: f32) -> vec4f {
  let t = dot(at - o, n) / dot(n, d);
  if (t < 0. || t > far) { return vec4f(0.); }
  let q = o + d * t - at;
  if (dot(q, q) > wide * wide * 1.7) { return vec4f(0.); }
  let s = normalize(cross(n, vec3f(.3, 1., .2)));
  let p = vec2f(dot(q, s), dot(q, cross(n, s)));
  let a = atan2(p.y, p.x);
  let l = length(p) / (wide * (.36 + .84 * around(a, 1.7, seed) + .2 * around(a, 7., seed + 3.)));
  if (l > 1.) { return vec4f(0.); }
  let ribs = .5 + .5 * sin(l * 26. + 6. * noise(p * 9. + seed));
  let feather = around(a, 14., l * 3. + seed) * .7 + noise(p * 34. + seed) * .5;
  let m = normalize(n + .22 * vec3f(noise(p * 11.) - .5, noise(p * 11. + 9.) - .5, noise(p * 12. + 5.) - .5));
  let k = (.03 + .8 * squared(1. - abs(dot(m, d)))) * (.2 + .8 * feather) * (.7 + .3 * ribs) * smoothstep(1., .8, l)
    * (.55 + .45 * smoothstep(.4, .95, l));
  // Light runs along its edge while it grows.
  let hot = u.uHeat * (.03 + 2.4 * smoothstep(.84, .97, l)) * (.3 + feather);
  return vec4f(night(toStage(reflect(d, m))) * .9 + vec3f(.136, .19, .23) + u.uLight * hot, saturate(k * (1. + hot * 2.)));
}
fn bubbles(p: vec2f, seed: f32) -> f32 {
  let g = p * vec2f(26., 15.);
  let id = floor(g);
  if (hash(id + seed + 9.) * (.3 + cloud(p * vec2f(3.6, 1.1) + seed)) < .62) { return 0.; }
  let h = hash(id + seed);
  let k = hash(id + seed + 3.7);
  let l = length((fract(g) - .5 - (vec2f(h, k) - .5) * .6) * vec2f(1., mix(1.2, .45, k)));
  let r = .06 + .16 * h * h * k;
  return smoothstep(.05, 0., abs(l - r)) * .8 + smoothstep(r, 0., l) * .25;
}
const splitWay = array(vec3f(.7199, .3499, .5999), vec3f(-.8197, .1025, .5635), vec3f(.1507, .9242, .3516), vec3f(-.3524, -.7048, .6242),
  vec3f(.9492, -.2498, .1998), vec3f(.55, .4, .7331), vec3f(-.5, .62, .6047), vec3f(.2, -.75, .6305), vec3f(-.86, -.3, .4128), vec3f(.35, .85, .3937));
const splitAt = array(vec3f(.62, .55, .1), vec3f(-.72, -.2, .05), vec3f(.1, .83, -.1), vec3f(-.35, -.78, .1), vec3f(.74, -.5, -.1),
  vec3f(.12, .2, .2), vec3f(-.25, .1, .18), vec3f(.1, -.3, .2), vec3f(-.3, -.35, .12), vec3f(.3, .45, .15));
const splitWide = array(.5, .55, .5, .5, .42, 1., .95, 1.05, .9, .9);
/** The first are always there. The others come one after another, and then run through all of it. */
fn wideOf(i: i32) -> f32 {
  if (i < 5) { return splitWide[i] * (1. + u.uCrack * .5); }
  return splitWide[i] * saturate(u.uCrack * 1.7 - f32(i - 5) * .16);
}
/** What was frozen last, around the picture: splits, air, and a white mist of air too small to see. */
fn flaws(p: vec3f, d: vec3f, until: f32, seen: ptr<function, vec3f>, left: ptr<function, vec3f>) {
  let count = select(5, 10, u.uCrack > .01);
  for (var i = 0; i < count; i++) {
    let s = split(p, d, until, splitWay[i], splitAt[i], wideOf(i), f32(i) * 7.3);
    // The new ones are clean: they are seen by the light in them.
    let k = s.a * select(1., .32, i > 4);
    *seen += *left * s.rgb * k;
    *left *= 1. - k * .8;
  }
  for (var i = 0; i < 3; i++) {
    let t = (f32(i) * .2 - .22 - p.z) / d.z;
    if (t < 0. || t > until) { continue; }
    let q = (p + d * t).xy;
    *seen += *left * bubbles(q + f32(i) * .31, f32(i) * 5.) * smoothstep(.75, 1.05, max(abs(q.x), abs(q.y)) / u.uHalf)
      * vec3f(.27, .34, .385);
  }
  let t = (-.12 - p.z) / d.z;
  if (t > 0. && t < until) {
    let q = (p + d * t).xy;
    let out = max(abs(q.x), abs(q.y)) - u.uHalf;
    let k = min(exp(-squared(out * 6.)) * smoothstep(.3, .75, cloud(q * vec2f(5., 3.) + 3.)) * .5 + u.uMilk * .55, .9);
    *seen += *left * k * u.uSnow * vec3f(.27, .35, .4);
    *left *= 1. - k * .7;
  }
}
fn within(at: vec3f, way: vec3f, soft: f32, bounces: i32) -> vec3f {
  var p = at;
  var d = way;
  var c = vec3f(0.);
  var left = vec3f(1.);
  for (var b = 0; b < bounces; b++) {
    let far = crossing(p, d).far;
    let t = -p.z / d.z;
    let meets = t > 1e-3 && t < far;
    var shown = vec4f(0.);
    var until = far;
    if (meets) {
      shown = pictured((p + d * t).xy, soft + f32(b) * .8);
      if (shown.a > .5) { until = t; }
    }
    if (!isGem()) {
      // Further on they are too small to tell apart.
      if (b < 2) { flaws(p, d, until, &c, &left); }
      // Its colours are carried a little way into the ice.
      let m = p + d * until * .5;
      let away = length(max(abs(m.xy) - u.uHalf * .8, vec2f(0.)));
      let spill = textureSampleLevel(uPicture, sheet, clamp(m.xy / u.uHalf, vec2f(-.8), vec2f(.8)) * .5 + .5, 6.).rgb;
      c += left * spill * until * exp(-away * 4.5) * (.3 + u.uHeat * .7);
    }
    let kept = exp(-u.uAbsorb * until);
    c += left * (1. - kept) * u.uBody;
    c += left * u.uLight * u.uHeat * .16 * exp(-dot(p, p) * 1.5) * until;
    left *= kept;
    if (meets) {
      c += left * shown.a * shown.rgb * (1. + u.uHeat * .15);
      left *= 1. - shown.a;
    }
    if (max(left.x, max(left.y, left.z)) < .02) { return c; }
    p += d * far;
    let n = skin(p);
    let out = refract(d, -n, 1.31);
    if (dot(out, out) > .1) {
      let f = .02 + .98 * pow(1. - saturate(dot(out, n)), 5.);
      c += left * (1. - f) * night(toStage(out));
      left *= f;
    }
    d = normalize(reflect(d, -n));
    p -= n * 1e-3;
  }
  return c + left * night(toStage(d)) * .5;
}
/** How thick the frost is on its front, how much of that is crystals, and how those lean to the light. */
fn rime(p: vec3f, n: vec3f) -> vec3f {
  let on = smoothstep(.35, .75, n.z) * (1. - u.uGem);
  if (on * u.uFrost <= 0.) { return vec3f(0.); }
  let uv = p.xy * vec2f(${(0.5 / block.w).toFixed(4)}, .5);
  let grown = uv * u.uMirror + .5;
  let crystals = textureSampleLevel(uCrystals, sheet, grown, max(u.uFar - .5, 0.)).r;
  let beside = textureSampleLevel(uCrystals, sheet, grown + vec2f(.0035, -.003) * u.uMirror, max(u.uFar - .5, 0.)).r;
  let wiped = textureSampleLevel(uWiped, sheet, uv + .5, 0.).r;
  let mist = cloud(p.xy * 1.9 + 11.);
  // It melts from the middle, and the crystals go last.
  let melt = u.uMelt * 1.9 - length(p.xy) * .55 - crystals * .3;
  let thick = u.uFrost * (.62 + .4 * mist + .75 * crystals) * (1. - saturate(melt)) * (1. - wiped);
  return vec3f(thick, crystals, beside - crystals) * on;
}
/** It goes by so far from the ice that its sides need no look. */
fn isPast(o: vec3f, d: vec3f) -> bool {
  let c = u.uAt - o;
  return dot(c, c) - squared(dot(c, d)) > 1.9 * u.uSize * u.uSize;
}
/** The light in what is seen, and how much of it is ice. The last is for what is not seen well, as a level of the picture. */
fn ice(o: vec3f, d: vec3f, bounces: i32, blur: f32) -> vec4f {
  if (isPast(o, d)) { return vec4f(0.); }
  let a = toIce(o - u.uAt) / u.uSize;
  let v = toIce(d);
  let w = crossing(a, v);
  if (w.near > w.far || w.far < 0.) { return vec4f(0.); }
  let p = a + v * w.near;
  let even = facing(p);
  let q = p.xy + even.xy * (.6 - p.z);
  let rim = max(abs(q.x), abs(q.y) * .94);
  let frost = rime(p, even);
  var n = skin(p);
  // Drops of what melted lie on it, and bend what is under them.
  let clear = 1. - saturate(frost.x * 2.);
  if (u.uWet > 0.) {
    let g = q * 21.;
    let id = floor(g);
    let at = fract(g) - .5 - (vec2f(hash(id), hash(id + 5.)) - .5) * .5;
    let r = .12 + .3 * hash(id + 9.) * u.uWet;
    let bead = step(.45, hash(id + 3.)) * smoothstep(r, r * .55, length(at)) * clear * u.uWet;
    n = normalize(n + bead * vec3f(at / r, 0.) * .75);
  }
  let old = (1. - u.uGem) * ease(.62, 1.02, rim + (cloud(q * 4.) - .5) * .5) * .76;
  let soft = max(old, saturate(frost.x * 1.25)) * 5.5;
  let mirrored = .02 + .98 * pow(1. - saturate(dot(n, -v)), 5.);
  var back = 0.;
  var told = 0.;
  if (isGem() && even.z < -.7) {
    // The back is ground, and what is written on it is polished.
    back = 1.;
    told = textureSampleLevel(uFacts, sheet, vec2f(-p.x, p.y) / ${
  (table.half * 2).toFixed(3)
} + .5, 0.).r * u.uTold * step(blur, .5);
  }
  var c = within(p, refract(v, n, 1. / 1.31), max(soft, back * 5.) + blur, bounces) * (1. - mirrored)
    + night(toStage(reflect(v, n))) * mirrored * (1. - back * .8);
  let sun = vec3f(-.3904, .7807, .4880);
  if (isGem()) {
    let grain = noise(p.xy * 90.) * .5 + cloud(p.xy * 5.);
    c = mix(c, (c * .24 + vec3f(.018, .026, .036)) * (.6 + .5 * grain), back);
    return vec4f(c + told * vec3f(1.1, 1.25, 1.35), smoothstep(0., .02, w.far - w.near));
  }
  // It is bruised and white along its edges.
  var most = -1e5;
  var next = -1e5;
  for (var i = 0; i < i32(u.uSides); i++) {
    let over = dot(u.uPlanes[i].xyz, p) - u.uPlanes[i].w;
    if (over > most) { next = most; most = over; } else { next = max(next, over); }
  }
  let edge = exp((next - most) * mix(60., 22., cloud(q * 6.)));
  let rough = normalize(even + .5 * vec3f(noise(q * 70.) - .5, noise(q * 70. + 4.) - .5, 0.));
  let snow = mix(vec3f(.26, .37, .47), vec3f(.86, 1., 1.08), saturate(dot(toStage(rough), sun))) * u.uSnow;
  c += edge * snow * .34;
  c = mix(c, snow * .5, old * .6);
  // The crystals stand up from the glass, so each has a lit side.
  let white = snow * (.36 + .5 * frost.y - frost.z * .9) + u.uLight * u.uHeat * .4;
  c = mix(c, max(white, vec3f(0.)), saturate(1. - exp(-1.55 * frost.x)));
  return vec4f(c, smoothstep(0., .035, w.far - w.near));
}
`
