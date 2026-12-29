/**
 * Whoever was lifted out of the picture, on a sheet of their own in front of the card. Turn the card and they stand clear of it. They
 * never move by themselves.
 */
import { Mesh } from "../../gpu/mesh.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { none } from "../../gpu/texture.ts"
import { number, pair } from "../../gpu/uniforms.ts"

const shader = /* wgsl */ `
@vertex fn place(p: Point) -> Seen {
  // The origin is at the feet, so growing lifts the head over the frame.
  let grow = mix(1., 1.1, u.uPop);
  let at = vec3f((p.uv.x - .5) * grow, p.uv.y * grow, .004 + u.uPop * (.03 + .13 * p.uv.y));
  return Seen(frame.view * u.world * vec4f(at, 1.), p.uv, at, p.normal);
}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let t = textureSample(uSelf, sheet, in.uv);
  // A rim of light along whichever side faces the lamp.
  let to = vec2f(.55 + u.uTilt.x * 1.5, .8) * .012;
  let rim = saturate(t.a - textureSample(uSelf, sheet, in.uv + to).a);
  if (t.a < .004 || abs(in.at.x) > u.uHalf) { discard; }
  var c = t.rgb + rim * .3 * u.uPop;
  c = mix(c * (1. + u.uHeat * 2.), vec3f(1.), u.uHeat * .82);
  // On a card that is all picture, they fade into the part with the name.
  let a = t.a * mix(1., smoothstep(.17, .38, in.uv.y), u.uFade);
  return vec4f(c * a, a);
}`

/** @internal */
export const createFigure = (order: number) => {
  const uniforms = {
    /** 0 lies flat in the picture, 1 stands out past the frame. */
    uPop: number(),
    uHeat: number(),
    /** Half the width it may take up, in its own width. */
    uHalf: number(1),
    uFade: number(),
    uTilt: pair()
  }
  const mesh = new Mesh(sheetShape(1, 1, 1, 8), {
    name: "figure",
    code: shader,
    uniforms,
    textures: { uSelf: none },
    blend: "premultiplied"
  }, order)

  return { mesh, uniforms }
}
