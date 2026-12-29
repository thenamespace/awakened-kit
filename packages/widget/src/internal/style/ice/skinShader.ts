/** What is on the ice: frost, water, the ends of the cracks, and the room in its polish. */
import { iceShader } from "./iceShader.ts"

/** @internal */
export const skinShader = /* wgsl */ `${iceShader}
@fragment fn paint(in: Ice) -> @location(0) vec4f {
  let eye = into(vec3f(0., 0., frame.distance));
  let v = normalize(in.at - eye);
  let flat_ = normalize(in.normal);
  let p = unfolded(in.at, flat_);
  let isBack = step(flat_.z, -.5);
  let said = words(p, isBack);
  let e = .004;
  let bare = frostAt(p, isBack, 0.);
  let slope = vec2f(bare.x - frostAt(p + vec2f(e, 0.), isBack, 1.).x, bare.x - frostAt(p + vec2f(0., e), isBack, 1.).x);
  // What a letter was wiped out of lies around it.
  let frost = bare + vec2f((said.y - said.x) * .4 * step(.01, bare.y), 0.);
  let clear = 1. - smoothstep(.02, .5, frost.y);
  let drop = water(p, clear);
  let n = normalize(flat_ + vec3f(wave(p) * u.uWavy + drop.xy * .9, 0.) * clear);
  let facing = saturate(dot(n, -v));
  let mirror = u.uMirrored + .98 * pow(1. - facing, 5.);
  let shine = min(sees(reflect(v, n), .06 + .1 * u.uWavy), vec3f(6.)) * mirror * (.35 + .65 * clear);
  // Frost is snow with light from above in it.
  let bumpy = normalize(flat_ + vec3f(slope * vec2f(1. - 2. * isBack, 1.) * 3.2, 0.));
  let sun = saturate(dot(normalize(u.turned * bumpy), vec3f(-.342, .781, .522)));
  var snow = mix(u.uShade, u.uSnow, saturate(.12 + (sun - .12) * 1.05 + bare.x * .16 + (said.y - said.x) * .3)) * u.uLevel;
  let g = floor(p * 260.);
  snow += step(.985, hash(g)) * pow(saturate(.5 + .5 * sin(hash(g + 3.) * 50. + dot(v.xy, vec2f(60., 47.)))), 12.) * .5 * u.uLevel;
  snow += u.uLight * u.uHeat * exp(-length(p - MIDDLE) * 2.4) * .5;
  // What is written is the dark of the ice under the frost.
  snow = mix(snow, u.uInk + u.uLight * u.uWritten, said.x);
  let cover = max(1. - exp(-saturate(frost.x) * 2.1), said.x * .94) * (1. - u.uFlash);
  let glint = drop.z * pow(saturate(dot(reflect(v, n), normalize(into(vec3f(-.4, .8, .7) + u.world[3].xyz)))), 24.) * 1.2 * u.uLevel;
  var light = shine + vec3f(glint);
  if (u.uCrack > 0. && flat_.z > .3) {
    // One lip of a crack is in the light, and the other in the shade.
    let split = dot(crackAt(p, .042 * u.uWide), vec2f(1., .55));
    let lip = dot(crackAt(p + vec2f(.005, -.005), .042 * u.uWide), vec2f(1., .55)) * (1. - split);
    light += lip * u.uSnow * .8 * u.uLevel + split * (u.uSnow * .4 * u.uLevel + u.uLight * u.uHeat * (.3 + 2. * exp(-length(p - MIDDLE) * 1.5)));
  }
  return vec4f(written(snow) * cover + written(light) * (1. - cover * .7), cover);
}`
