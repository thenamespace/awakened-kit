/** Cold air that falls from the ice, and lies around its foot. */
import { flat, Mesh } from "../../gpu/mesh.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { number } from "../../gpu/uniforms.ts"
import { shared } from "../../stage/wgsl.ts"

/** In the units of the ice. */
const size = { w: 3.6, h: 2.4 } as const

const shader = /* wgsl */ `${shared}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let p = (in.uv - vec2f(.5, 0.)) * vec2f(${size.w}, ${size.h});
  let t = u.uTime;
  // It falls, and spreads where it lands.
  let q = vec2f(p.x * (1.1 + p.y * .5), p.y * .8 + t * .16);
  let bend = cloud(q * 1.3 + 3.);
  let thick = cloud(q * 2.1 + vec2f(bend * 1.8 - t * .03, bend));
  let near = exp(-pow(abs(p.x) / (1.2 - p.y * .25), 4.)) * smoothstep(0., .35, p.y) * exp(-p.y * 1.7);
  let a = saturate((thick - .36) * 2.2) * near * u.uMist;
  return vec4f(vec3f(.8, .9, 1.) * a, a);
}`

/** @internal */
export const createMist = (order: number) => {
  const uniforms = { uTime: number(), uMist: number() }
  const mesh = new Mesh(sheetShape(size.w, size.h), {
    name: "mist",
    code: flat + shader,
    uniforms,
    blend: "premultiplied",
    hasDepth: false,
    isLit: () => uniforms.uMist.value > 0.004
  }, order)
  mesh.position.set(0, size.h / 2 - 1.28, 0.3)

  return { mesh, uniforms }
}
