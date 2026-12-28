/** @internal */
export const shared = /* wgsl */ `
fn hash(at: vec2f) -> f32 { var p = fract(at * vec2f(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
fn noise(p: vec2f) -> f32 {
  let i = floor(p);
  var f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2f(1., 0.)), f.x), mix(hash(i + vec2f(0., 1.)), hash(i + vec2f(1., 1.)), f.x), f.y);
}
fn cloud(p: vec2f) -> f32 { return noise(p) * .5 + noise(p * 2.1 + 7.) * .3 + noise(p * 4.3 + 19.) * .2; }
// Noise around a circle: the last stretch blends into the first, so no line shows where they meet.
fn around(a: f32, n: f32, y: f32) -> f32 {
  let here = noise(vec2f(a * n, y));
  if (a <= 2.3) { return here; }
  return mix(here, noise(vec2f((a - 6.28318) * n, y)), smoothstep(2.3, 3.14159, a));
}
fn roundBox(p: vec2f, b: vec2f, r: f32) -> f32 {
  let q = abs(p) - b + r;
  return min(max(q.x, q.y), 0.) + length(max(q, vec2f(0.))) - r;
}
fn spectral(t: f32) -> vec3f { return .5 + .5 * cos(6.28318 * (t + vec3f(0., .33, .67))); }
fn luma(c: vec3f) -> f32 { return dot(c, vec3f(.299, .587, .114)); }
// The same as smoothstep, and it can run down as well as up.
fn ease(a: f32, b: f32, x: f32) -> f32 { let t = saturate((x - a) / (b - a)); return t * t * (3. - 2. * t); }
`
