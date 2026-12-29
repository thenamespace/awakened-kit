/** The shell: its print, where it is cracked, what is left of it, and how it takes the light. One shader is for the shell and its pieces. */
import { surfaceLight } from "../../stage/surfaceShader.ts"
import { labels } from "./labels.ts"
import { bending, hole } from "./plates.ts"
import { eggShape } from "./shape.ts"

const labelAt = ({ bow, h, lean, round, w, y }: typeof labels[keyof typeof labels]) =>
  `Label(vec2f(${Math.cos(lean).toFixed(5)}, ${Math.sin(lean).toFixed(5)}), ${y.toFixed(3)}, ${bow.toFixed(3)}, vec2f(${
    w.toFixed(3)
  }, ${h.toFixed(3)}), ${round.toFixed(3)})`

const seen = /* wgsl */ `
struct Shelled {
  @builtin(position) place: vec4f, @location(0) angles: vec2f, @location(1) at: vec3f, @location(2) normal: vec3f,
  // Which plate this is a piece of, or -1. Then 1 for the piece of a hole, and how hot it is.
  @location(3) @interpolate(flat) own: vec4f
}
`

/** The whole shell, or all that is left of it. @internal */
export const wholeShell = /* wgsl */ `
@vertex fn place(p: Point) -> Shelled {
  let angles = vec2f((p.uv.x - .5) * TURN, p.uv.y * 3.1415927);
  let at = u.world * vec4f(onEgg(angles), 1.);
  return Shelled(frame.view * at, angles, at.xyz, u.turned * outOfEgg(angles), vec4f(-1., 0., 0., 0.));
}
`

/** One piece of it, somewhere else. @internal */
export const oneShard = /* wgsl */ `
struct Shard {
  @location(3) part: vec4f, @location(4) from_: vec4f, @location(5) by: vec4f, @location(6) turn: vec4f
}
@vertex fn place(p: Point, shard: Shard) -> Shelled {
  let angles = mix(shard.part.xz, shard.part.yw, p.uv);
  let c = cos(shard.turn.xyz);
  let s = sin(shard.turn.xyz);
  let turned = mat3x3f(c.z, s.z, 0., -s.z, c.z, 0., 0., 0., 1.);
  let over = mat3x3f(c.y, 0., -s.y, 0., 1., 0., s.y, 0., c.y);
  let tipped = mat3x3f(1., 0., 0., 0., c.x, s.x, 0., -s.x, c.x);
  let spin = tipped * over * turned;
  let at = u.world * vec4f(spin * (onEgg(angles) - shard.from_.xyz) * shard.by.w + shard.from_.xyz + shard.by.xyz, 1.);
  return Shelled(frame.view * at, angles, at.xyz, u.turned * (spin * outOfEgg(angles)), vec4f(shard.from_.w, shard.turn.w, 0., 0.));
}
`

/** @internal */
export const shellShader = (place: string) =>
  /* wgsl */ `${surfaceLight}${eggShape}${bending}${seen}${place}
struct Label { lean: vec2f, y: f32, bow: f32, half: vec2f, round: f32 }
const NAME = ${labelAt(labels.name)};
const FACTS = ${labelAt(labels.facts)};

struct Break {
  plate: i32,
  /** To where the plate ends. */
  edge: f32,
  /** How far inside a crack this is. Outside it is below 0. */
  open: f32,
  /** How much of the crack closest to it can be seen, and which way that is. */
  shown: f32,
  to: vec3f,
  loose: f32
}
fn broken(p: vec3f, around: f32, toRim: f32) -> Break {
  var b = Break(-1, 1e3, -1e3, 0., vec3f(0.), 0.);
  let count = i32(u.uPlates);
  let q = bent(p);
  var least = 1e3;
  for (var i = 0; i < count; i++) {
    let d = q - u.uPlate[i].xyz;
    let dd = dot(d, d);
    if (dd < least) { least = dd; b.plate = i; }
  }
  let mine = u.uPlate[b.plate];
  b.loose = mine.w;
  // How far the cracks have come, from each hit and from the hole.
  var gone = 1e3;
  for (var k = 0; k < 4; k++) {
    let hit = u.uHit[k];
    if (hit.w > 0.) { gone = min(gone, distance(p, hit.xyz) / hit.w); }
  }
  // A crack further than .2 is not seen from here, and neither is its light. Most of them are, and those cost next to nothing.
  let reach = sqrt(least) + .4;
  for (var i = 0; i < count; i++) {
    let other = u.uPlate[i].xyz;
    let to = other - q;
    if (i == b.plate || dot(to, to) > reach * reach) { continue; }
    let across = normalize(other - mine.xyz);
    let e = dot((other + mine.xyz) * .5 - q, across);
    b.edge = min(b.edge, e);
    // Each crack ends somewhere else, and is widest where it began.
    let pair_ = vec2f(f32(min(i, b.plate)), f32(max(i, b.plate)));
    let far = .5 + fract(sin(dot(pair_, vec2f(12.9898, 78.233))) * 43758.5453) * .75;
    let part = saturate((1. - gone / far) * 1.6);
    if (part <= 0.) { continue; }
    let open = (.002 + .0085 * part) * u.uWide + (.016 * u.uGap) * part - e;
    if (open > b.open) { b.open = open; b.shown = part; b.to = across; }
  }
  // Last of all it breaks along the rim, from the front to the back.
  let part = saturate((u.uRing * 1.25 - abs(around) / 3.1415927) * 5.);
  let open = .01 * part + .015 * u.uGap * part - abs(toRim);
  if (part > 0. && open > b.open) { b.open = open; b.shown = part; b.to = vec3f(0., -sign(toRim), 0.); }
  return b;
}
// Above 0 outside the hole.
fn outOfHole(p: vec3f) -> f32 {
  if (p.z < 0.) { return 1e3; }
  var d = 1e3;
  var side = 1.;
  for (var i = 0; i < ${hole.corners}; i++) {
    let a = u.uCorner[i].xy;
    let b = u.uCorner[(i + 1) % ${hole.corners}].xy;
    let e = b - a;
    let w = p.xy - a;
    let to = w - e * saturate(dot(w, e) / dot(e, e));
    d = min(d, dot(to, to));
    let isUnder = vec3<bool>((p.y >= a.y), (p.y < b.y), (e.x * w.y > e.y * w.x));
    if (all(isUnder) || all(!isUnder)) { side = -side; }
  }
  return side * sqrt(d);
}
fn boxed(p: vec2f, half: vec2f, r: f32) -> f32 {
  let q = abs(p) - half + r;
  return min(max(q.x, q.y), 0.) + length(max(q, vec2f(0.))) - r;
}

@fragment fn paint(in: Shelled, @builtin(front_facing) isFront: bool) -> @location(0) vec4f {
  let p = onEgg(in.angles);
  let isPiece = in.own.x >= 0.;
  let toRim = (p.y - rimAt(in.angles.x)) / 1.93;
  // Looking for the hole and the cracks is most of the work, so not where nothing is left, nor on the inside, which shows no cracks.
  if (!isPiece && u.uIsOpen > 0. && toRim > .05) { discard; }
  var toHole = 1e3;
  if (isPiece || (u.uHole > 0. && u.uIsOpen == 0.)) { toHole = outOfHole(p); }
  var b = Break(-1, 1e3, -1e3, 0., vec3f(0.), 0.);
  if (isPiece || (isFront && u.uHit[0].w + u.uHit[3].w > 0.)) { b = broken(p, in.angles.x, toRim); }

  // How far this is from where the shell ends.
  var left = toHole;
  if (isPiece) {
    if (f32(b.plate) != in.own.x) { discard; }
    left = min(b.edge, select(min(toRim, toHole), -toHole, in.own.y > .5));
  } else if (u.uIsOpen > 0.) { left = -toRim; }
  let fine = fwidth(left) * .75;
  let cover = select(smoothstep(-fine, fine, left), 1., left > .5);
  if (cover <= 0.) { discard; }

  let flat_ = normalize(in.normal) * select(-1., 1., isFront);
  let heat = max(u.uHeat, in.own.z);
  if (!isFront) {
    // The inside is chalk, and darker the deeper it is.
    let deep = mix(.42, 1., smoothstep(-1., -.2, p.y));
    let around = textureSampleLevel(room, inRoom, flat_, 5.).rgb * frame.light;
    var c = written(developed(u.uInside * (around * .8 + .16 * u.uLevel) * deep * mix(1., .8, smoothstep(.06, 0., left))));
    c += u.uLight * u.uGlow_ * .35;
    return vec4f(mix(c, vec3f(1.), heat * .85), cover);
  }

  let uv = onPrint(in.angles);
  var colour = textureSample(uPrint, sheet, uv).rgb;
  var on = 1.;
  // The name is on the front, and the facts are on the back.
  let isBack = abs(in.angles.x) > 1.5707963;
  let side = select(1., -1., isBack);
  let lean_ = select(NAME.lean, FACTS.lean, isBack);
  let half = select(NAME.half, FACTS.half, isBack);
  let shown = select(u.uNamed, u.uTold, isBack);
  var s = vec2f(p.x * side, p.y * lean_.x - p.z * side * lean_.y - select(NAME.y, FACTS.y, isBack));
  s.y -= p.x * p.x * select(NAME.bow, FACTS.bow, isBack);
  s /= max(shown, .001);
  let written_ = s / half * .5 + .5;
  let ink = select(textureSample(uName, sheet, written_).rgb, textureSample(uFacts, sheet, written_).rgb, isBack);
  var paper = 0.;
  if (shown > 0.) {
    let d = boxed(s, half * vec2f(1., select(1., u.uTall, isBack)), select(NAME.round, FACTS.round, isBack));
    let soft = fwidth(d) * .75;
    paper = 1. - smoothstep(-soft, soft, d);
    // It lies on the shell, so it throws a little shade.
    colour *= 1. - .32 * (1. - smoothstep(0., .035, d + s.y * .03)) * (1. - paper);
    colour = mix(colour, mix(ink, vec3f(1.), u.uPressed * .7), paper);
    on = mix(1., .35, paper);
  }

  // Where it ends it is as thick as a shell is.
  let cut = 1. - smoothstep(.02 - fine, .02 + fine, left);
  let lip = (1. - smoothstep(.02, .032, left)) * (1. - cut);
  colour = mix(colour * (1. - .45 * lip), u.uInside * 1.04, cut);
  on *= 1. - cut;

  // A plate that is loose leans, and its edges are chipped.
  let hidden = 1. - paper;
  let id = f32(b.plate);
  let lean = (fract(vec3f(id * .618, id * .414, id * .732)) - .5) * b.loose * .34;
  let chip = b.to * smoothstep(-.02, 0., b.open) * b.shown * .55;
  let n = normalize(flat_ + (u.turned * (lean + chip)) / max(1e-4, length(u.turned * vec3f(0., 1., 0.))) * hidden);
  // Where one crack takes over from another it jumps, and that is no edge.
  let thin = min(fwidth(b.open) * .75, fwidth(p.x) + fwidth(p.y));
  let crack = smoothstep(-thin, thin, b.open) * hidden * step(.001, b.shown);
  colour *= 1. - .3 * smoothstep(-.03, 0., b.open) * b.shown * hidden;
  colour = mix(colour, vec3f(.012, .006, .004), crack * .92);
  on *= 1. - crack;
  var c = shaded(colour, vec3f(.5, .5, 1.), on, uv, in.at, n);

  // Light from inside: it stands in the cracks and falls on what is beside them.
  let glow = u.uGlow_;
  if (glow > 0.) {
    let beside = exp(min(0., b.open) * 26.) * b.shown * hidden * .8 + exp(min(0., -toHole) * 9.) * u.uHole * .62;
    c += u.uLight * (1. - exp(-beside * glow)) * mix(.75, .25, max(c.r, max(c.g, c.b)));
    // It glows like a coal before it shines.
    let coal = mix(vec3f(1., .55, .45), vec3f(1.), smoothstep(.05, .55, glow));
    c = mix(c, mix(u.uLight * coal, vec3f(1.), saturate(glow * .62)), crack * smoothstep(0., .3, glow));
    c = mix(c, mix(u.uLight, vec3f(1.), .5), cut * saturate(glow * .7) * u.uHole);
  }
  if (paper > 0. && u.uSheen > 0. && u.uSheen < 1.) {
    c += paper * exp(-pow((s.x + s.y * .5 - mix(-.8, .8, u.uSheen)) * 9., 2.)) * .5;
  }
  return vec4f(mix(c, mix(u.uLight, vec3f(1.), .7), heat * .9), cover);
}
`
