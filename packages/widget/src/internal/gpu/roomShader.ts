import { sampling } from "./sampling.ts"

/** How far the edge of a lamp fades, in radians. */
const soft = 0.012
/** So many directions are looked in for a sheet that is a little rough. */
const looks = 64
/** Along one side of the cube, for a very rough one. */
const wide = 16

/** The names of two of its entries. @internal */
export const rough = "rough"
/** @internal */
export const gather = "gather"

/** @internal */
export const roomShader = /* wgsl */ `${sampling}
@group(0) @binding(0) var light: texture_cube<f32>;
@group(0) @binding(1) var smooth_: sampler;
@group(0) @binding(2) var into: texture_storage_2d_array<rgba16float, write>;
struct Job { wall: vec3f, rough: f32, vivid: vec3f, size: f32 }
@group(0) @binding(3) var<uniform> job: Job;

/** Where a point of the cube is, seen from the middle. */
fn directionOf(id: vec3u) -> vec3f {
  let at = (vec2f(id.xy) + .5) / f32(textureDimensions(into).x) * 2. - 1.;
  switch id.z {
    case 0u: { return normalize(vec3f(1., -at.y, -at.x)); }
    case 1u: { return normalize(vec3f(-1., -at.y, at.x)); }
    case 2u: { return normalize(vec3f(at.x, 1., at.y)); }
    case 3u: { return normalize(vec3f(at.x, -1., -at.y)); }
    case 4u: { return normalize(vec3f(at.x, -at.y, 1.)); }
    default: { return normalize(vec3f(-at.x, -at.y, -1.)); }
  }
}
fn below(x: f32) -> f32 { return 1. / (1. + exp(-1.7 * x)); }
/** A lamp or a flag that faces the middle of the room, over what is behind it. */
fn hang(behind: vec3f, d: vec3f, at: vec3f, w: f32, h: f32, colour: vec3f) -> vec3f {
  let far = length(at);
  let out = -at / far;
  let ahead = -dot(d, out);
  if (ahead <= .05) { return behind; }
  let across = normalize(cross(vec3f(0., 1., 0.), out));
  let p = d * far / ahead - at;
  let q = vec2f(dot(p, across), dot(p, cross(out, across))) / (far * ${soft});
  let reach = vec2f(w, h) * .5 / (far * ${soft});
  let cover = (below(reach.x - q.x) - below(-reach.x - q.x)) * (below(reach.y - q.y) - below(-reach.y - q.y));
  return mix(behind, colour, cover);
}
@compute @workgroup_size(8, 8) fn draw(@builtin(global_invocation_id) id: vec3u) {
  let d = directionOf(id);
  let white = vec3f(1.);
  let black = vec3f(.01, .01, .012);
  // The furthest first.
  var c = hang(job.wall, d, vec3f(3.2, 1., 9.3), .5, 8., white * 4.);
  c = hang(c, d, vec3f(5.6, 0., 8.), 1.1, 12., black);
  // One thin tube: the highlight that runs over the foil as it tilts.
  c = hang(c, d, vec3f(-.9, 1.5, 9.5), .16, 6., white * 6.);
  c = hang(c, d, vec3f(-2., 8., 5.), 9., 3., white * 7.);
  c = hang(c, d, vec3f(-4.6, 0., 8.4), 1.4, 12., black);
  c = hang(c, d, vec3f(0., -8.5, 4.), 14., 3., black);
  c = hang(c, d, vec3f(8.5, 0., 3.), 1.3, 9., job.vivid * 5.);
  c = hang(c, d, vec3f(-8., 2., 3.), 2.2, 9., white * 6.);
  textureStore(into, id.xy, id.z, vec4f(c, 1.));
}
@compute @workgroup_size(8, 8) fn halve(@builtin(global_invocation_id) id: vec3u) {
  if (id.x >= textureDimensions(into).x || id.y >= textureDimensions(into).y) { return; }
  textureStore(into, id.xy, id.z, textureSampleLevel(light, smooth_, directionOf(id), 0.));
}
/** Looks where a rough sheet sends most of its light. Where it sends little, a blurred copy stands for more of the room. */
@compute @workgroup_size(8, 8) fn ${rough}(@builtin(global_invocation_id) id: vec3u) {
  let n = directionOf(id);
  let a2 = pow(job.rough, 4.);
  let bias = log2(job.size) + .5 * log2(6. / (${looks}. * a2)) + .5;
  let up = select(vec3f(1., 0., 0.), vec3f(0., 0., 1.), abs(n.z) < .999);
  let across = normalize(cross(up, n));
  let along = cross(n, across);
  var sum = vec4f(0.);
  for (var i = 0u; i < ${looks}u; i++) {
    let x = spread(i, ${looks}u);
    let q = 1. / (1. - x.x + a2 * x.x);
    let l = (1. - x.x - a2 * x.x) * q;
    if (l <= 0.) { continue; }
    let turn = 2. * PI * x.y;
    let slant = 2. * job.rough * job.rough * sqrt(x.x * (1. - x.x)) * q;
    let d = n * l + (across * cos(turn) + along * sin(turn)) * slant;
    sum += vec4f(textureSampleLevel(light, smooth_, d, max(log2(a2 * q) + bias, 0.)).rgb, 1.) * l;
  }
  textureStore(into, id.xy, id.z, sum / sum.w);
}
/** Adds up all of the room. Of two directions that face each other, only one is on the side the sheet faces. */
@compute @workgroup_size(8, 8) fn ${gather}(@builtin(global_invocation_id) id: vec3u) {
  let n = directionOf(id);
  let a2 = pow(job.rough, 4.);
  let level = log2(job.size / ${wide}.);
  var sum = vec4f(0.);
  for (var i = 0u; i < ${wide * wide * 3}u; i++) {
    let at = (vec2f(f32(i % ${wide}u), f32(i / ${wide}u % ${wide}u)) + .5) * ${2 / wide} - 1.;
    let side = i / ${wide * wide}u;
    var d = select(select(vec3f(at, 1.), vec3f(at.x, 1., at.y), side == 1u), vec3f(1., at), side == 0u);
    let near = inverseSqrt(1. + dot(at, at));
    let facing = dot(n, d);
    d *= select(1., -1., facing < 0.);
    let l = abs(facing) * near;
    let e = 1. + a2 + (a2 - 1.) * l;
    sum += vec4f(textureSampleLevel(light, smooth_, d, level).rgb, 1.) * (l * near * near * near / (e * e));
  }
  textureStore(into, id.xy, id.z, sum / sum.w);
}`
