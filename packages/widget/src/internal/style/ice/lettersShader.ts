/** The name, in letters cut from ice. They are drawn flat, and get their thickness from how far a point is from their edge. */

/** @internal */
export const lettersShader = /* wgsl */ `
fn thick(at: vec2f) -> f32 {
  return textureSampleLevel(uName, sheet, at, 1.).r * .5 + textureSampleLevel(uName, sheet, at, 2.6).r * .5;
}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let v = towards(in.at);
  let size = vec2f(u.uLetters.x * 2., u.uLetters.y);
  let here = textureSample(uName, sheet, in.uv);
  let e = .008 / size;
  let slant = vec2f(thick(in.uv - vec2f(e.x, 0.)) - thick(in.uv + vec2f(e.x, 0.)), thick(in.uv - vec2f(0., e.y)) - thick(in.uv + vec2f(0., e.y)));
  let n = normalize(vec3f(slant * 1.5, 1.));
  let p = eye() + v * ((u.uLetters.z - eye().z) / v.z);
  let up = p.y - u.uLevel;
  // Clear at its foot, where it is wet, and white with light at its top.
  let tall = saturate(up / .2);
  let clear = night(refract(v, n, 1. / 1.31)) * .5 + night(reflect(v, n)) * 1.1;
  let rim = length(slant) * 1.2;
  var c = clear + mix(vec3f(.2, .3, .38), vec3f(.7, .82, .9), tall) + rim * vec3f(.5, .62, .7) * (.4 + .6 * saturate(slant.y + .4));
  c += u.uLight * .1 + (vec3f(1.) + u.uLight) * u.uWritten * exp(-squared((p.x / u.uLetters.x - (1. - u.uWritten) * 2.4 + 1.2) * 3.)) * 2.;
  // It grows up out of the water. What reaches under the water is lost in it.
  let a = here.r * smoothstep(-.045, .004, up) * ease(0., .07, u.uNamed * .36 - .09 - up);
  let line = here.g * u.uNamed * .94;
  return vec4f(written(c) * a + vec3f(.86, .93, 1.) * line, a + line);
}
`
