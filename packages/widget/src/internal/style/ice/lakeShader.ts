/** The night over the water, and what the water mirrors. It dims the page more the closer it is to the ice, and never all of it. */
import { shared } from "../../stage/wgsl.ts"
import { table } from "./hull.ts"
import { night } from "./nightShader.ts"
import { nameLine, sheets } from "./print.ts"
import { tracing } from "./tracing.ts"

/** How many rings can run over the water at once. @internal */
export const mostRings = 10

/** Where a point of the stage is on the lake, and the way there from the eye. */
const looking = /* wgsl */ `
fn eye() -> vec3f { return vec3f(0., 0., frame.distance / u.uScale); }
fn towards(at: vec3f) -> vec3f { return normalize(at / u.uScale - vec3f(u.uAside, 0., 0.) - eye()); }
`

/** @internal */
export const iceCode = shared + night + tracing + looking

/** @internal */
export const lakeShader = /* wgsl */ `
/** How the water slants. */
fn waves(p: vec2f) -> vec2f {
  let w = p * vec2f(1., .55);
  let t = u.uTime;
  var n = vec2f((noise(w * 2.3 + t * .35) - .5) * .03 + (noise(w * 6. - t * .5) - .5) * .02,
    (noise(w * 2.6 + 7. - t * .3) - .5) * .05 + (noise(w * 7. + 4. + t * .4) - .5) * .03);
  for (var i = 0; i < ${mostRings}; i++) {
    let ring = u.uRings[i];
    if (ring.z < 0.) { continue; }
    let q = p - ring.xy;
    let r = max(length(q), .01);
    let d = r - .1 - ring.z * .95;
    n += q / r * cos(d * 15.) * exp(-squared(d * 3.4) - ring.z * 1.1 - r * .35) * ring.w * .12;
  }
  return n;
}
fn stars(s: vec2f) -> f32 {
  let g = s * 11.5;
  let id = floor(g);
  let h = hash(id);
  if (h < .93) { return 0.; }
  let q = fract(g) - .5 - (vec2f(hash(id + 3.), hash(id + 8.)) - .5) * .8;
  let twinkle = .75 + .25 * sin(u.uTime * (1. + h * 2.) + h * 90.);
  return exp(-dot(q, q) * mix(240., 90., fract(h * 77.))) * fract(h * 31.) * .7 * twinkle;
}
fn sky(s: vec2f) -> vec3f {
  let low = exp(-max(s.y, 0.) * 2.4);
  return vec3f(.014, .021, .034) + (vec3f(.01, .02, .03) + u.uLight * .05 * u.uAurora) * low + aurora(s * vec2f(.8, .75));
}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let s = in.at.xy / u.uScale - vec2f(u.uAside, 0.);
  let v = towards(in.at);
  // What is behind the ice cannot be seen.
  if (u.uSeen > .99 && !isPast(eye(), v)) {
    let o = toIce(eye() - u.uAt) / u.uSize;
    let hit = crossing(o, toIce(v));
    if (hit.far - hit.near > .05 && (eye() + v * hit.near * u.uSize).y > u.uLevel + .04) { return vec4f(0., 0., 0., 1.); }
  }
  var c = vec3f(0.);
  if (v.y >= 0.) { c = sky(s) + stars(s) * ease(.05, .6, s.y); }
  else {
    let p = eye() + v * (u.uLevel / v.y);
    let n2 = waves(p.xz - u.uAt.xz);
    // Far away the waves are too small to see.
    let calm = ease(-46., -6., p.z);
    let n = normalize(vec3f(n2.x * calm, 1., n2.y * calm));
    let m = reflect(v, n);
    let f = .02 + .98 * pow(1. - saturate(dot(n, -v)), 3.5);
    var seen = sky(vec2f(s.x + n.x * 3., -s.y + n.z * 5.) ) * .8;
    let q = p - u.uAt;
    let r = length(q.xz / u.uSize);
    let near = ice(p, m, 3, 2.);
    seen = mix(seen, min(near.rgb, vec3f(.5)), near.a);
    // The name stands on the water, so it is seen in it too.
    let t = (u.uLetters.z - p.z) / m.z;
    if (u.uNamed > 0. && t > 0.) {
      let at = p + m * t;
      let name = textureSampleLevel(uName, sheet, vec2f(at.x / u.uLetters.x * .5 + .5, ${
  (1 - nameLine.base / sheets.name.h).toFixed(4)
} + (at.y - u.uLevel) / u.uLetters.y), 3.6).r;
      seen += name * u.uNamed * exp((s.y - u.uLevel) * 13.) * vec3f(.5, .75, .9) * .5;
    }
    let deep = vec3f(.005, .011, .019) + exp(-r * r * .5) * (vec3f(.018, .026, .031) + u.uLight * u.uHeat * .12);
    // Words stand on the water closer by, and have to be read.
    let quiet = 1. - .82 * ease(.03, .42, u.uLevel - s.y);
    c = mix(deep, seen, saturate(f * 1.12) * quiet);
  }
  // The light as it breaks: around the ice, and along the water.
  let burst = (s - u.uAt.xy) * vec2f(1., select(1., 1.3, v.y < 0.));
  c += u.uGlow * mix(u.uLight, vec3f(.9, 1., 1.1), .72) * (1.5 * exp(-dot(burst, burst) * .9) + .14 / (1. + dot(burst, burst)));
  let far = length((s - u.uAt.xy * .4) * vec2f(.62, .74));
  let dark = mix(.985, .95, ease(.7, 2.7, far)) * u.uSeen;
  // What shines does so over the page too.
  return vec4f(written(c * u.uSeen * mix(1., .45, ease(.9, 2.9, far))), dark);
}
`

/** @internal */
export const blockShader = /* wgsl */ `
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let v = towards(in.at);
  // A crystal has hard edges in it, so each point of the screen looks more than once.
  let across = dpdx(in.at);
  let down = dpdy(in.at);
  // Its table is even, so there once is enough.
  let o = toIce(eye() - u.uAt) / u.uSize;
  let d = toIce(v);
  let on = o.xy + d.xy * (${table.front.toFixed(2)} - o.z) / d.z;
  let rays = select(i32(u.uRays), 1, max(abs(on.x), abs(on.y)) < ${(table.half - 0.06).toFixed(2)} && d.z < -.8);
  var c = vec4f(0.);
  for (var i = 0; i < rays; i++) {
    let off = (vec2f(f32(i) + .5, fract(f32(i) * 2.6180) * f32(rays) + .25) / f32(rays) - .5) * f32(min(rays - 1, 1));
    let one = ice(eye(), towards(in.at + across * off.x + down * off.y), i32(u.uBounces), 0.);
    c += vec4f(min(one.rgb, vec3f(4.)) * one.a, one.a);
  }
  c = vec4f(c.rgb / max(c.a, .001), c.a / f32(rays));
  if (c.a <= 0.) { discard; }
  c = vec4f(c.rgb * u.uLit, c.a);
  // Below the water it is only a shimmer, and the water climbs up it a little where they meet.
  let hit = crossing(toIce(eye() - u.uAt) / u.uSize, toIce(v)).near * u.uSize;
  let p = eye() + v * hit;
  let over = p.y - u.uLevel - (noise(p.xz * 6. + u.uTime * .6) - .5) * .02;
  let under = ease(.012, -.02, over) * u.uSeen;
  let line = exp(-squared(over * 90.)) * u.uSeen;
  let a = c.a * mix(1., .2, under);
  return vec4f(written(c.rgb + line * vec3f(.1, .16, .2)) * a, a);
}
`
