/** A piece of ice that flies: clear, with light along its edges. */
import { written } from "./iceShader.ts"

/** @internal */
export const shardShader = /* wgsl */ `${written}
struct Shard { @builtin(position) place: vec4f, @location(0) at: vec3f, @location(1) normal: vec3f, @location(2) rim: vec2f }
fn turned(p: vec3f, a: vec3f) -> vec3f {
  let c = cos(a);
  let s = sin(a);
  var q = vec3f(p.x, p.y * c.x - p.z * s.x, p.y * s.x + p.z * c.x);
  q = vec3f(q.x * c.y + q.z * s.y, q.y, q.z * c.y - q.x * s.y);
  return vec3f(q.x * c.z - q.y * s.z, q.x * s.z + q.y * c.z, q.z);
}
@vertex fn place(p: Point) -> Shard {
  let i = u32(p.uv.x + .5) * 2u;
  let by = u.uShards[i];
  let turn = u.uShards[i + 1u];
  let at = u.world * vec4f(turned(p.position * by.w, turn.xyz) + by.xyz, 1.);
  return Shard(frame.view * at, at.xyz, u.turned * turned(p.normal, turn.xyz), vec2f(p.uv.y, turn.w));
}
@fragment fn paint(in: Shard, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  let v = normalize(in.at - vec3f(0., 0., frame.distance));
  let n = normalize(in.normal) * select(-1., 1., isFront);
  let facing = saturate(dot(n, -v));
  let mirror = .04 + .96 * pow(1. - facing, 4.);
  let r = reflect(v, n);
  let t = refract(v, n, .763);
  let back = textureSampleLevel(room, inRoom, r, .4).rgb * frame.light;
  let ahead = textureSampleLevel(room, inRoom, t, 1.6).rgb * frame.light;
  let edge = pow(saturate(in.rim.x), 14.);
  var c = min(back, vec3f(5.)) * mirror * .8 + min(ahead, vec3f(1.5)) * mix(u.uBody, u.uSnow, .25) * .16 + u.uSnow * edge * .26;
  c += u.uLight * u.uFlash * (.04 + .9 * edge);
  let cover = saturate(.12 + mirror * .5 + edge * .3) * in.rim.y;
  return vec4f(written(c) * in.rim.y, cover);
}`
