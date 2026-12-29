import { shared } from "./wgsl.ts"

/** How many rings of light can be out at once. @internal */
export const pulseCount = 5

/**
 * A field says how much light there is at a point, and a screen what it is made of. `night` is the field while it wakes and `day` once it
 * has.
 *
 * @internal
 */
export const backdropShader = /* wgsl */ `${shared}
fn is(a: f32, b: f32) -> bool { return abs(a - b) < .5; }
fn square(x: f32) -> f32 { return x * x; }
fn pulses(r: f32, slow: f32, speed: f32, wide: f32) -> f32 {
  var c = 0.;
  for (var i = 0; i < ${pulseCount}; i++) {
    let age = u.uPulses[i / 4][i % 4];
    if (age >= 0.) { c += exp(-age * slow) * exp(-square((r - 100. - age * speed) / wide)); }
  }
  return c;
}
fn bolts(r: f32, a: f32, beat: f32) -> f32 {
  let bend = a + (noise(vec2f(r * .022, beat * 7.)) - .5) * .5 + (noise(vec2f(r * .09, beat * 3.)) - .5) * .12;
  let w = abs(around(clamp(bend, -3.14159, 3.14159), 2.4, beat * 1.7) - .5);
  return square(ease(.075, 0., w));
}
// Smoke folds into itself, so its shape is bent by smoke.
fn smoke(p: vec2f, drift: vec2f) -> f32 {
  let bend = cloud(p * .6 + drift);
  return cloud(p + drift + vec2f(bend, -bend) * 2.6);
}
fn sky(p: vec2f) -> f32 {
  let g = p / (17. * u.uUnit);
  let h = hash(floor(g));
  let q = fract(g) - .5;
  return step(.8, h) * exp(-dot(q, q) * mix(38., 9., fract(h * 31.))) * (.55 + .45 * sin(u.uTime * 2. + h * 90.));
}
fn curtain(d: vec2f, t: f32) -> f32 {
  return square(noise(vec2f(d.x * .014 + noise(vec2f(d.y * .004, t * .6)) * 2.4, t)))
    * (.35 + .65 * noise(vec2f(d.x * .07, d.y * .006)));
}
fn night(at: vec2f, r: f32, a: f32) -> f32 {
  let d = (at - u.uFocus) / u.uUnit;
  if (u.uField < .5) {
    return pow(.62 * around(a, 7., r * .0045 - u.uFlow) + .38 * around(a, 15., r * .006 - u.uFlow * 1.4), 3.) * 3.2;
  }
  if (is(u.uField, 1.)) { return pow(.5 + .5 * sin(r * .052 - u.uFlow * 7.), 4.) * 1.35; }
  if (is(u.uField, 2.)) { return .75 * exp(-r / 420.); }
  if (is(u.uField, 3.)) { return curtain(d, u.uFlow * .8) * 3.4; }
  if (is(u.uField, 4.)) {
    return smoothstep(.34, .86, smoke(d * .0062, vec2f(u.uFlow * .2, -u.uFlow * .45))) * 1.5;
  }
  if (is(u.uField, 5.)) { return bolts(r, a, floor(u.uTime * 9.)) * 2.6; }
  if (is(u.uField, 6.)) { return sky(at) * 3.; }
  return 0.;
}
fn day(at: vec2f, r: f32, a: f32) -> f32 {
  let d = (at - u.uFocus) / u.uUnit;
  if (u.uField < .5) { return .5 + .5 * cos(a * 12. + u.uTime * .1); }
  if (is(u.uField, 1.)) { return .5 + .5 * cos(r * .075 - u.uTime * .9); }
  if (is(u.uField, 2.)) { return .6; }
  if (is(u.uField, 3.)) { return min(1., curtain(d, u.uTime * .12) * 3.); }
  if (is(u.uField, 4.)) {
    return smoothstep(.25, .75, smoke(d * .0068, vec2f(u.uTime * .05, -u.uTime * .08))) * 1.2;
  }
  if (is(u.uField, 5.)) { return .15 + .85 * bolts(r, a, floor(u.uTime * 5.)); }
  if (is(u.uField, 6.)) { return min(1.4, sky(at) * 2.4); }
  return 0.;
}
/* How far a point of the screen reaches, in each of its shapes. */
fn mark(d: vec2f) -> f32 {
  let q = abs(d);
  if (is(u.uScreen, 1.)) { return max(q.x, q.y) * 1.1; }
  if (is(u.uScreen, 2.)) { return q.y * 1.4; }
  if (is(u.uScreen, 3.)) { return min(max(q.x * .92, q.y * 2.9), max(q.y * .92, q.x * 2.9)); }
  return length(d);
}
// Lamps, close together, lit by whatever is inside the card.
fn lamps(p: vec2f, grain: f32) -> vec4f {
  let cell = select(select(select(11., 6., is(u.uScreen, 2.)), 9., is(u.uScreen, 1.)), 6.5, u.uScreen < .5) * u.uUnit;
  let isSmooth = u.uScreen > 3.5;
  let middle = (floor(p / cell) + .5) * cell;
  let at = select(select(middle, vec2f(p.x, middle.y), is(u.uScreen, 2.)), p, isSmooth);
  let r = length(at - u.uFocus) / u.uUnit;
  let a = atan2(at.y - u.uFocus.y, at.x - u.uFocus.x);
  let g = max(0., u.uGather);
  var c = night(at, r, a) * u.uCharge * (.35 + .6 * u.uCharge) * smoothstep(mix(90., 40., g), mix(230., 130., g), r)
    * ease(800., 300., r);
  // Drawn in, it leaves the edges of the page and thickens around the card.
  c *= mix(1., .56 + 1.5 * ease(640., 170., r), g);
  c += pulses(r, 1.9, 470., 38.) * .95;
  c += exp(-square(r / (170. + 60. * u.uCharge))) * u.uCharge * u.uCharge * (.8 + .6 * g);
  c *= u.uStrength;
  let lit = saturate(c / (1. + c * .35));
  let size = cell * .52 * pow(lit, .45);
  let cover = select(
    (1. - smoothstep(size - .6, size + .6, mark(p - at))) * step(.012, lit),
    lit * .85 + grain * step(.01, lit),
    isSmooth
  );
  // Each part of the page is mostly one of the two colours: half of each is a grey. They keep their colour at full strength, so the eyes
  // stay the whitest thing there is.
  let part = noise((at - u.uFocus) / u.uUnit * .0055 + vec2f(3.7, u.uTime * .12));
  let hue = mix(mix(u.uFoil, u.uLight, .15 + .85 * smoothstep(.25, .68, part)), vec3f(1.), lit * lit * lit * .2);
  return vec4f(hue * (.35 + .6 * lit), 1.) * cover;
}
// A printer's screen, thinning out into the page.
fn halo(p: vec2f, grain: f32) -> vec4f {
  let cell = select(9., 12., is(u.uScreen, 3.)) * u.uUnit;
  let isSmooth = u.uScreen > 3.5;
  // Dots stand on the diagonal, as they do in print.
  let isTurned = u.uScreen < .5;
  let g = select(p, vec2f(p.x - p.y, p.x + p.y) * .7071, isTurned) / cell;
  let middle = (floor(g) + .5) * cell;
  let back = select(middle, vec2f(middle.x + middle.y, middle.y - middle.x) * .7071, isTurned);
  let at = select(select(back, vec2f(p.x, middle.y), is(u.uScreen, 2.)), p, isSmooth);
  let d = at - u.uFocus;
  let r = length(d * vec2f(1., .86)) / u.uUnit;
  let burst = day(at, r, atan2(d.y, d.x));
  // It rises like a sun: full over the card, gone by the words under it.
  let up = mix(1., smoothstep(-150., 95., at.y / u.uUnit), u.uHorizon);
  let tone = (ease(430., 120., r) * (.22 + .44 * burst) + pulses(r, 2.4, 560., 50.) * .7) * up * u.uStrength;
  let size = .62 * sqrt(saturate(tone) * u.uHalo);
  var q = fract(g) - .5;
  if (is(u.uScreen, 2.)) { q.x = 0.; }
  let cover = select(
    (1. - smoothstep(size - .08, size + .08, mark(q))) * step(.004, tone * u.uHalo),
    clamp(tone * u.uHalo * 1.5, 0., .94) + grain * step(.01, tone * u.uHalo),
    isSmooth
  );
  return vec4f(mix(u.uFoil, u.uLight, .35 + .65 * min(1., burst)), 1.) * cover;
}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let p = in.at.xy;
  let r = length(p - u.uFocus);
  let ring = u.uDay * u.uReach;
  let isDay = select(1. - smoothstep(ring - 2., ring + 2., r), 1., u.uDay >= 1.);
  let grain = (hash(in.place.xy) - .5) / 90.;
  // Premultiplied: alpha is how much of the page is covered.
  var dark = mix(u.uNight * .55, .6 * u.uHalo, isDay);
  dark = 1. - (1. - dark) * (1. - u.uDim);
  var c = vec4f(vec3f(.008, .008, .012) * dark, dark);
  var s = p - u.uShadowAt;
  s.x /= max(.12, u.uShadowTurn);
  let far = roundBox(s - vec2f(0., -26.) * u.uUnit, u.uShadowHalf * .96, u.uShadowRound);
  let shade = (1. - smoothstep(-50. * u.uUnit, 64. * u.uUnit, far)) * .6 * u.uShadow * u.uHalo;
  var lights = vec4f(0.);
  if (u.uField < 6.5) {
    if (u.uNight > 0. && isDay < 1.) { lights = lamps(p, grain) * u.uNight * (1. - isDay); }
    if (isDay > 0.) { lights = mix(lights, halo(p, grain) * (1. - u.uDim), isDay); }
  }
  c = lights + c * (1. - lights.a);
  c = vec4f(c.rgb * (1. - shade), 1. - (1. - c.a) * (1. - shade));
  let edge = select(0., exp(-square((r - ring) / (30. * u.uUnit))) * (1. - u.uDay), u.uDay > 0. && u.uDay < 1.);
  let white = saturate(edge + u.uFlash * exp(-square(r / ((230. + u.uFlash * 230.) * u.uUnit))));
  return mix(c, vec4f(1.), white);
}`
