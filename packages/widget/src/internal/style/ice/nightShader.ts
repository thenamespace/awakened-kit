/** The night around the ice: what is in the sky, and what of it a ray sees that leaves the ice. */

/** @internal */
export const night = /* wgsl */ `
fn squared(x: f32) -> f32 { return x * x; }
/** One curtain of an aurora. It hangs in folds, bright at its foot, and rays run up it. */
fn curtain(x: f32, y: f32, t: f32, foot: f32) -> f32 {
  let fold = x + .35 * sin(x * 1.7 + t * .5) + .16 * noise(vec2f(x * 3.1 + t * .3, 3.));
  let up = y - foot - .16 * sin(fold * 1.9 + t * .4) - .07 * sin(fold * 4.3 - t * .3);
  let rays = .35 + .65 * noise(vec2f(fold * 13. + t * .5, y * .35)) * (.5 + noise(vec2f(fold * 31., t * .3)));
  return smoothstep(-.03, .05, up) * exp(-max(up, 0.) * 2.6) * rays * (.35 + .65 * noise(vec2f(fold * 1.2 - t * .2, 8.)));
}
/** x to the side and y over the horizon, both about 1 at the edge of the stage. It comes up out of the water. */
fn aurora(p: vec2f) -> vec3f {
  if (u.uAurora <= .001) { return vec3f(0.); }
  let low = (1. - min(u.uAurora, 1.)) * .5;
  let a = curtain(p.x * 1.1, p.y, u.uTime, .12 - low);
  let b = curtain(p.x * .8 + 4., p.y, u.uTime * .8 + 9., .34 - low * 1.5) * .7;
  let up = saturate(p.y);
  return (mix(u.uLight, u.uFoil, saturate(up * 1.6)) * a + mix(u.uFoil, u.uLight, up) * b) * u.uAurora;
}
fn lamp(d: vec3f, at: vec3f, wide: f32, soft: f32) -> f32 { return smoothstep(wide - soft, wide + soft, dot(d, at)); }
/** What there is to see in a direction. */
fn night(d: vec3f) -> vec3f {
  var c = mix(vec3f(.006, .014, .028), vec3f(.03, .07, .13), ease(-.3, 1., d.y));
  c += aurora(vec2f(atan2(d.x, abs(d.z) + .2), d.y * 1.1)) * .8;
  c += lamp(d, vec3f(-.4682, .7491, .4682), .87, .025) * vec3f(3.6, 4., 4.4);
  c += lamp(d, vec3f(.9372, .2466, -.2466), .93, .02) * vec3f(1.5, 2.4, 3.2);
  c += lamp(d, vec3f(-.9000, .0947, -.4263), .95, .02) * vec3f(1.1, 1.8, 2.5);
  c += exp(-squared(d.y * 7.)) * vec3f(.062, .086, .105);
  return c + u.uGlow * mix(u.uLight, vec3f(1.), .6) * ease(-.6, .9, d.y) * .9;
}
/** Bright light as film takes it, so nothing is cut off, and what a picture has to be for film to show it as it is. */
fn film(c: vec3f) -> vec3f { let x = c * .92; return saturate((x * (2.51 * x + .03)) / (x * (2.43 * x + .59) + .14)); }
fn unfilm(c: vec3f) -> vec3f {
  let y = min(c, vec3f(.94));
  let a = 2.51 - 2.43 * y;
  let b = .59 * y - .03;
  return (b + sqrt(b * b + .56 * a * y)) / (2. * a) / .92;
}
fn written(c: vec3f) -> vec3f { return pow(film(c), vec3f(1. / 2.2)); }
`
