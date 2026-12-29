/** The front of the card: the picture, the part with the name, and the holographic finish over both. */
import { flat, type Paint } from "../../gpu/mesh.ts"
import { none, type Texture } from "../../gpu/texture.ts"
import { number, pair, triple } from "../../gpu/uniforms.ts"
import { cssToHex, toRgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { plateColours } from "../../print/card.ts"
import { card } from "../../print/measures.ts"
import { shared } from "../../stage/wgsl.ts"

/** Where the picture is on the card, from its top left corner, for each layout. @internal */
export const artBox = {
  plate: { x: 0, y: 0, side: card.w },
  frame: { x: 34, y: 34, side: card.w - 68 },
  // As high as the card, so its sides are cut off.
  full: { x: (card.w - card.h) / 2, y: 0, side: card.h }
} as const

const holo = { none: 0, rainbow: 1, cosmos: 2, stripes: 3, cracked: 4, sparkle: 5 } as const

const shader = /* wgsl */ `${shared}
const SIZE = vec2f(${card.w.toFixed(1)}, ${card.h.toFixed(1)});
const PLATE = ${card.plate.toFixed(1)};
const TOP = ${(card.h - card.plate).toFixed(1)};
// How far into the rainbow a point is, how much of it shows, and how many specks there are.
fn finish(p: vec2f) -> vec3f {
  let along = dot(p, vec2f(.0019, .0011)) + u.uTilt.x * 1.5 - u.uTilt.y * 1.1;
  let band = pow(.5 + .5 * cos(along * 6.283), 3.);
  if (u.uHolo < .5) { return vec3f(along, 0., 0.); }
  if (u.uHolo < 1.5) { return vec3f(along, band, 1.); }
  if (u.uHolo < 2.5) {
    // Discs of many sizes, each with a turn of its own.
    var lit = 0.;
    var turn = along;
    for (var i = 0.; i < 3.; i += 1.) {
      let q = p / (54. + i * 47.) + i * .37;
      let h = hash(floor(q) + i * 31.);
      let r = .12 + .3 * h;
      let disc = ease(r, r - .05, length(fract(q) - .5 - (vec2f(h, fract(h * 17.)) - .5) * .3));
      let own = along * 1.6 + h * 3.;
      let shows = disc * pow(.5 + .5 * cos(own * 6.283), 2.);
      if (shows > lit) { lit = shows; turn = own; }
    }
    return vec3f(turn, max(lit * 1.25, band * .35), 1.);
  }
  if (u.uHolo < 3.5) {
    let own = along * 1.3 + floor((p.x + p.y * .45) / 44.) * .31;
    return vec3f(own, pow(.5 + .5 * cos(own * 6.283), 2.) * 1.1, .6);
  }
  if (u.uHolo < 4.5) {
    // The nearest of a set of scattered points: each shard has its own tilt.
    let g = p / 92.;
    var best = 9.;
    var next = 9.;
    var h = 0.;
    for (var y = -1.; y <= 1.; y += 1.) {
      for (var x = -1.; x <= 1.; x += 1.) {
        let o = vec2f(x, y);
        let k = hash(floor(g) + o);
        let at = o + vec2f(k, fract(k * 37.7)) - fract(g);
        let d = dot(at, at);
        if (d < best) { next = best; best = d; h = k; } else if (d < next) { next = d; }
      }
    }
    let own = along * 1.8 + h * 2.;
    return vec3f(own, pow(.5 + .5 * cos(own * 6.283), 2.) * 1.1 + ease(.05, 0., sqrt(next) - sqrt(best)) * .6, .5);
  }
  return vec3f(along, band * .25, 4.);
}
fn hump(x: f32) -> f32 { return exp(-x * x); }
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let px = vec2f(in.uv.x, 1. - in.uv.y) * SIZE;
  let p = px - SIZE * .5;
  let edge = -roundBox(p, SIZE * .5, u.uRadius);
  let a = vec2f(px.x - u.uArt.x, u.uArt.y + u.uArt.z - px.y) / u.uArt.z;
  let off = max(
    max(u.uArt.x - px.x, px.x - u.uArt.x - u.uArt.z),
    max(u.uArt.y - px.y, px.y - u.uArt.y - u.uArt.z)
  );
  let art = 1. - smoothstep(-.8, .8, off);
  var pic = textureSample(uRoom, sheet, saturate(a)).rgb;
  // Their shadow falls on the wall behind them, wider the further they stand out.
  let grow = mix(1., 1.1, u.uPop);
  let thrown = vec2f((a.x - .5) / grow + .5, a.y / grow)
    + vec2f(-.012 - u.uTilt.x * .05, .012 + u.uTilt.y * .05) * (1. + u.uPop * 1.6);
  let shade = textureSampleBias(uSelf, sheet, saturate(thrown), 3.6).a * step(0., thrown.y) * u.uHasFigure;
  pic *= mix(vec3f(1.), vec3f(.42, .44, .52), shade * (.25 + .45 * u.uPop));
  // One slow rainbow, and grain that catches light one speck at a time.
  let f = finish(p);
  let band = f.y * u.uHoloPower;
  let rainbow = spectral(f.x * 1.4 + p.y * .0006);
  let g = floor(px / 3.4);
  let speck = smoothstep(mix(.955, .9, step(2., f.z)), 1., hash(g))
    * pow(.5 + .5 * cos(hash(g + 7.) * 40. + u.uTilt.x * 46. + u.uTilt.y * 38.), 10.) * min(f.z, 1.6) * u.uHoloPower;
  let lift = luma(pic);
  pic += rainbow * band * (.05 + .17 * lift) + speck * (.18 + .8 * lift) * mix(vec3f(1.), rainbow, .4);
  let plate = u.uPaper * (1.05 - .12 * max(0., px.y - TOP) / PLATE) + rainbow * band * .09 + speck * .35;
  var c = mix(plate, pic, art * (1. - u.uIsFull * smoothstep(TOP - 110., TOP + 80., px.y) * .94));
  c *= 1. - .22 * (1. - smoothstep(0., 7., off)) * (1. - art);
  let ink = textureSample(uPlate, sheet, vec2f(in.uv.x, 1. - (px.y - TOP) / PLATE));
  c = mix(c, ink.rgb / max(ink.a, .001), ink.a * step(TOP, px.y));
  // A new name is pressed in behind a bright line.
  let runs = hump((px.x / SIZE.x - mix(-.2, 1.2, u.uStamp)) / .09) * step(.001, u.uStamp) * step(u.uStamp, .999);
  c += runs * .9 * step(TOP, px.y);
  c = mix(c, u.uBorder, u.uHasBorder * (1. - smoothstep(12.2, 13.8, edge)));
  c += (1. - smoothstep(.5, 2.8, edge)) * .45;
  let sweep = hump((in.uv.x + in.uv.y * .5 - mix(-.4, 1.9, u.uSheen)) / .13) * step(.001, u.uSheen)
    * step(u.uSheen, .999);
  c += (rainbow * .5 + .4) * sweep;
  let glare = p / SIZE + u.uTilt * 1.4 - vec2f(-.12, -.36);
  c += .13 * exp(-dot(glare, glare) * 5.);
  return vec4f(mix(c * (1. + u.uHeat * 2.), vec3f(1.), u.uHeat * .82), 1.);
}`

/** @internal */
export const createFront = (plate: Texture) => {
  const uniforms = {
    uPaper: triple(),
    uBorder: triple(),
    uHasBorder: number(),
    uArt: triple(),
    uIsFull: number(),
    uRadius: number(40),
    uHolo: number(1),
    uHoloPower: number(1),
    uTilt: pair(),
    uHeat: number(),
    uSheen: number(),
    uStamp: number(),
    uPop: number(),
    uHasFigure: number()
  }
  const paint: Paint = {
    name: "front",
    code: flat + shader,
    uniforms,
    textures: { uRoom: none, uSelf: none, uPlate: plate },
    blend: "over"
  }

  return {
    paint,
    uniforms,
    setLook: (look: Look): void => {
      const { border, corners, holo: finish, holoStrength, layout } = look.appearance.card
      const { side, x, y } = artBox[layout]
      uniforms.uPaper.value.set(...toRgb(plateColours(look).paper))
      uniforms.uHasBorder.value = border === null ? 0 : 1
      if (border !== null) uniforms.uBorder.value.set(...toRgb(cssToHex(border)))
      uniforms.uArt.value.set(x, y, side)
      uniforms.uIsFull.value = layout === "full" ? 1 : 0
      uniforms.uRadius.value = corners * 100
      uniforms.uHolo.value = holo[finish]
      uniforms.uHoloPower.value = holoStrength
    }
  }
}
