/**
 * The light in the tear. It fills only what the finger has opened, with a sharp front edge. When the strip gives, it flares for a frame
 * and thins to a line.
 */
import { flat, Mesh } from "../../gpu/mesh.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { number, triple } from "../../gpu/uniforms.ts"
import { shared } from "../../stage/wgsl.ts"

/** Its width, in packs, and its height, in the pack's units. @internal */
export const seamSize = { w: 2.2, h: 170 } as const

const shader = /* wgsl */ `${shared}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  // x runs 0 to 1 across the pack; y is in the pack's units from the seam.
  let x = (in.uv.x - .5) * ${seamSize.w.toFixed(1)} + .5;
  let y = (in.uv.y - .5) * ${seamSize.h.toFixed(1)};
  let open = step(-.004, x) * step(x, 1.004) * step(x, u.uTorn);
  let fat = mix(1.6, 4.4, smoothstep(0., .35, max(0., u.uTorn - x)));
  let core = open * exp(-(y / fat) * (y / fat) * 1.4);
  let d = length(vec2f(max(0., max(-x, x - u.uTorn)) * 252., y));
  let halo = exp(-d / 11.) * .5 + exp(-d / 34.) * .2;
  let tip = exp(-length(vec2f((x - u.uTorn) * 252., y)) / 9.) * 1.1;
  let light = (core * 1.5 + (halo + tip) * step(.003, u.uTorn)) * u.uGlow;
  let e = vec2f((x - .5) / .62, y / 38.);
  let flare = exp(-dot(e, e) * 1.5) * u.uFlash * 2.6;
  let line = exp(-abs(y) / (1.2 + u.uLine * 2.2)) * u.uLine * exp(-pow(abs(x - .5) / .95, 4.));
  let white = core * u.uGlow + flare + line;
  let c = mix(u.uTint, vec3f(1.), saturate(white)) * (light + flare + line * 1.6);
  let edge = ease(.5, .3, abs(in.uv.x - .5)) * ease(.5, .36, abs(in.uv.y - .5));
  return vec4f(c * edge, 0.);
}`

/** @internal */
export const createSeam = (order: number) => {
  const uniforms = { uTorn: number(), uGlow: number(), uFlash: number(), uLine: number(), uTint: triple(1, 1, 1) }
  const mesh = new Mesh(sheetShape(1, 1), {
    name: "seam",
    code: flat + shader,
    uniforms,
    blend: "light",
    hasDepth: false,
    side: "both",
    isLit: () => uniforms.uGlow.value + uniforms.uFlash.value + uniforms.uLine.value > 0
  }, order)

  return { mesh, uniforms }
}
