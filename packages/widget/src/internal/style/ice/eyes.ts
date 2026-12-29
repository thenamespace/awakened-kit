/** Who is asleep in the ice: two round eyes that glow in front of the picture, with the cold and the dark behind them. */
import { createGaze, type Ground } from "../../stage/gaze.ts"
import { picture } from "./shape.ts"

const dark: Ground = {
  name: "ice",
  size: 1.7,
  y: 0,
  // They are seen on any picture, so it gives way around them.
  code: /* wgsl */ `
fn ground(p: vec2f, near: f32) -> vec4f {
  let a = smoothstep(.1, .95, near) * .76;
  return vec4f(vec3f(.01, .03, .05) * a + u.uLight * u.uGlow * near * near * .16, a);
}
`
}

/** @internal */
export const createEyes = (orders: { readonly eyes: number; readonly shine: number }) => {
  const gaze = createGaze(dark, orders)
  gaze.mesh.position.set(0, picture.y, 0.06)
  gaze.shine.position.set(0, picture.y, 0.3)

  return gaze
}
