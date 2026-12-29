/**
 * What is seen in the ice. Light goes in, bends, and meets the picture or a wall. A wall sends most of it back, so the sides show the picture
 * again, and that is what makes it a block and not a sheet of glass.
 */
import { iceShader } from "./iceShader.ts"

/** @internal */
export const bodyShader = /* wgsl */ `${iceShader}
const BENDS = 1.31;
fn printAt(p: vec2f, blur: f32, grain: f32) -> vec4f {
  let uv = (p - MIDDLE) / SIDE * .5 + .5;
  var c = vec3f(0.);
  if (blur < .04) { c = textureSampleLevel(uPicture, sheet, uv, u.uSharp).rgb; }
  else {
    let lod = max(u.uSharp, blur * 5.);
    for (var i = 0; i < 6; i++) {
      let a = f32(i) * 2.4 + grain * 3.;
      c += textureSampleLevel(uPicture, sheet, uv + vec2f(cos(a), sin(a)) * sqrt((f32(i) + .5) / 6.) * blur * .09, lod).rgb;
    }
    c /= 6.;
  }
  let edge = roundBox(p - MIDDLE, vec2f(SIDE), .03);
  return vec4f(c, 1. - smoothstep(-mix(u.uSoft, .16, saturate(blur)), .004, edge));
}
// Small bubbles that could not get out, each a ring of light.
fn bubbles(p: vec2f) -> f32 {
  let g = p * vec2f(17., 12.);
  let id = floor(g);
  let h = hash(id + 5.);
  let q = fract(g) - .5 - (vec2f(h, hash(id + 9.)) - .5) * .7;
  let r = .035 + .11 * h * h;
  let d = length(q * vec2f(.7, 1.));
  let many = step(.62, hash(id + 2.) + .3 * cloud(p * 2. + 5.));
  return many * (smoothstep(r, r * .7, d) * .25 + smoothstep(.03, 0., abs(d - r)) * .5 + smoothstep(.03, 0., length(q - vec2f(-r, r) * .4)));
}
fn cold(c: vec3f) -> vec3f {
  let grey = mix(c, vec3f(luma(c)), .45);
  return mix(c, grey * u.uChill, u.uCold);
}
// Cracks are sheets that go into the ice, so they are followed for a while.
fn sheets(at: vec3f, d: vec3f) -> f32 {
  var sum = 0.;
  for (var i = 0; i < 5; i++) {
    let deep = f32(i) * .06;
    var q = at.xy + d.xy / max(-d.z, .2) * deep;
    q += vec2f(sin(q.y * 5. + 1.), cos(q.x * 6.)) * deep * .22;
    let split = crackAt(q, u.uWide * (.05 + deep * .55));
    sum += (split.x + split.y * .5) * (1. - deep * 2.4) * (.2 + .8 * noise(q * 26.));
  }
  return sum * .24;
}
@fragment fn paint(in: Ice) -> @location(0) vec4f {
  let eye = into(vec3f(0., 0., frame.distance));
  let v = normalize(in.at - eye);
  let flat_ = normalize(in.normal);
  let p = unfolded(in.at, flat_);
  let isBack = step(flat_.z, -.5);
  let frost = frostAt(p, isBack, 0.);
  let drop = water(p, 1. - smoothstep(.02, .5, frost.y));
  let n = normalize(flat_ + vec3f(wave(p) * u.uWavy + drop.xy * .55, 0.));
  var d = refract(v, n, 1. / BENDS);
  let blur = saturate(max(frost.x * 1.05, u.uHaze * .03) * (1. - drop.z));
  var at = clamp(in.at, -u.uHalf * .999, u.uHalf * .999);
  let inside = at.xy + d.xy * ((u.uHalf.z * .45 - at.z) / min(d.z, -.01));
  var c = bubbles(inside) * u.uBubbles * u.uBody * u.uLevel * (1. - isBack);
  // The colours of the picture get into the ice around it.
  let beside = clamp((at.xy - MIDDLE) / SIDE, vec2f(-.9), vec2f(.9)) * .5 + .5;
  let spill = textureSampleLevel(uPicture, sheet, beside, 5.5).rgb;
  let outside = max(0., roundBox(at.xy - MIDDLE, vec2f(SIDE), .05));
  let own = mix(u.uBody, cold(spill), u.uSpill * exp(-outside * 3.5));
  let warm = u.uLight * u.uHeat * exp(-dot(at.xy - MIDDLE, at.xy - MIDDLE) * 2.2);
  let grain = hash(in.place.xy);
  var through = vec3f(1.);
  for (var i = 0; i < 4; i++) {
    // Along a wall it never gets there.
    d = select(d, vec3f(1e-4), abs(d) < vec3f(1e-4));
    let far = (sign(d) * u.uHalf - at) / d;
    let t = min(far.x, min(far.y, far.z));
    let toPrint = -at.z / d.z;
    if (toPrint > 1e-3 && toPrint < t) {
      let print = printAt(at.xy + d.xy * toPrint, blur + f32(i) * .05, grain);
      c += through * exp(-u.uTint * toPrint) * (cold(print.rgb) * u.uLevel + print.rgb * warm * .6) * print.a;
      through *= 1. - print.a;
    }
    // The ice itself is a little lit from everywhere.
    let mist = 1. - exp(-t * u.uHaze);
    c += through * mist * (own * u.uLevel + warm * .5);
    through *= exp(-u.uTint * t) * (1. - mist);
    at += d * t;
    let wall = select(select(vec3f(0., 0., sign(d.z)), vec3f(0., sign(d.y), 0.), far.y <= t), vec3f(sign(d.x), 0., 0.), far.x <= t);
    let out = refract(d, -wall, BENDS);
    if (dot(out, out) > .1) {
      // Out of it, and what is seen there is the room.
      let isBehind = abs(wall.z) > .5;
      c += through * sees(out, .35) * select(.6, .05, isBehind);
      through *= select(.25, .72, isBehind);
      break;
    }
    d = reflect(d, wall);
    at = clamp(at, -u.uHalf * .999, u.uHalf * .999);
  }
  if (u.uCrack > 0. && flat_.z > .3) {
    let split = sheets(in.at, refract(v, flat_, 1. / BENDS));
    let near = exp(-length(in.at.xy - MIDDLE) * 1.5);
    c += split * (u.uSnow * .3 * u.uLevel + u.uLight * u.uHeat * (.4 + 3.2 * near));
  }
  c = mix(c, mix(u.uLight, vec3f(1.), .7) * 1.1, u.uFlash);
  let left = dot(through, vec3f(.333)) * (1. - u.uFlash);
  return vec4f(written(c), max(1. - left * u.uClear, 0.));
}`
