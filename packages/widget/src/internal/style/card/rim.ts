/** The line printed around the back of the card, lit: it fills from the foot of the card to the top as it wakes. */
import { flat, Mesh } from "../../gpu/mesh.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { number, triple } from "../../gpu/uniforms.ts"
import { card } from "../../print/measures.ts"
import { shared } from "../../stage/wgsl.ts"

/** How much wider and taller than the card the light is drawn, in the card's units, so its glow can fade out past the edge. */
const past = 120

const shader = /* wgsl */ `${shared}
const HALF = vec2f(${(card.w / 2).toFixed(1)}, ${(card.h / 2).toFixed(1)});
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let p = (in.uv - .5) * (HALF * 2. + ${past.toFixed(1)});
  let d = abs(roundBox(p, HALF - 28., max(0., u.uRadius - 18.)));
  // 0 at the foot, 1 at the top, the same way up both sides.
  let side = abs(p.x) / HALF.x * .2;
  let up = mix(.19, .81, (p.y + HALF.y) / (HALF.y * 2.));
  let along = select(select(up, 1. - side, p.y > HALF.y - 44.), side, p.y < -HALF.y + 44.);
  let lit = ease(u.uFull * 1.03 + .012, u.uFull * 1.03 - .012, along) * step(.001, u.uFull);
  let ahead = (along - u.uFull) / .03;
  let head = exp(-ahead * ahead) * step(.001, u.uFull) * step(u.uFull, .995);
  let thread = exp(-d * d / 6.76);
  let glow = (exp(-d / 9.) * .42 + exp(-d / 30.) * .14) * ease(${(28 + past / 2).toFixed(1)}, 28., d);
  let c = (mix(u.uLight, vec3f(1.), .6) * thread + u.uLight * glow) * min(1.7, lit + head * 1.4) * u.uPower;
  return vec4f(c, 0.);
}`

/** @internal */
export const createRim = (order: number) => {
  const uniforms = { uFull: number(), uPower: number(), uRadius: number(40), uLight: triple(1, 1, 1) }
  const mesh = new Mesh(sheetShape((card.w + past) / card.h, (card.h + past) / card.h), {
    name: "rim",
    code: flat + shader,
    uniforms,
    blend: "light",
    isLit: () => uniforms.uPower.value > 0
  }, order)

  return { mesh, uniforms }
}
