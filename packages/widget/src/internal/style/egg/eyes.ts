/** Who is asleep in the egg: the dark, and two round eyes in it. */
import { createGaze, type Ground } from "../../stage/gaze.ts"
import { hole } from "./plates.ts"
import { eggShape } from "./shape.ts"

const dark: Ground = {
  name: "egg",
  size: 2,
  y: hole.y,
  code: /* wgsl */ `${eggShape}
fn ground(p: vec2f, near: f32) -> vec4f {
  if (abs(p.x) > profile(p.y) * .97) { discard; }
  // Not quite black: something warm is in there.
  return vec4f(mix(vec3f(.018, .014, .014), u.uTint * .16, near * .55) + u.uLight * u.uGlow * near * .05, 1.);
}
`
}

/** @internal */
export const createEyes = (orders: { readonly eyes: number; readonly shine: number }) => {
  const gaze = createGaze(dark, orders)
  gaze.shine.position.set(0, hole.y, 0.78)

  return gaze
}
