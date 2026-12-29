/**
 * Whoever comes out of the egg. They stand in its lower half and look over the rim, and the shell turns around them.
 */
import { Mesh } from "../../gpu/mesh.ts"
import { sheetShape } from "../../gpu/shape.ts"
import { none, type Texture, textureOf } from "../../gpu/texture.ts"
import { number, pair, triple } from "../../gpu/uniforms.ts"
import { toRgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import { eggShape } from "./shape.ts"
import { stand, whoIn } from "./who.ts"

const shader = /* wgsl */ `${eggShape}
@vertex fn place(p: Point) -> Seen {
  let rise = u.uPop - 1.;
  // They stretch as they come up.
  let long = 1. + u.uStretch;
  let on = vec2f((p.uv.x - .5) * ${stand.size} / sqrt(long), ${stand.foot} + rise * 1.25 + p.uv.y * ${stand.size} * long);
  let at = u.world * vec4f(on, .03 + .1 * p.uv.y, 1.);
  return Seen(frame.view * at, p.uv, vec3f(on, 0.), p.normal);
}
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  let t = textureSample(uSelf, sheet, in.uv);
  // A rim of light along whichever side faces the lamp.
  let to = vec2f(.5 + u.uTilt.x * 1.5, .8) * .012;
  let rim = saturate(t.a - textureSample(uSelf, sheet, in.uv + to).a);
  // Below the rim there is only as much room as the shell has.
  let edge = rimAt(sign(in.at.x) * 1.5707963 - u.uTurn);
  if (t.a < .004 || in.at.y < -.98 || (in.at.y < edge && abs(in.at.x) > profile(in.at.y) * .95)) { discard; }
  var c = t.rgb * mix(.5, 1., smoothstep(-.62, -.12, in.at.y)) + rim * .26;
  c = mix(c * (1. + u.uHeat), mix(u.uLight, vec3f(1.), .8), u.uHeat * .85);
  return vec4f(c * t.a, t.a);
}`

/** @internal */
export const createFigure = (order: number) => {
  const uniforms = {
    /** 0 is down in the shell, 1 is up. */
    uPop: number(),
    uStretch: number(),
    uHeat: number(),
    uTilt: pair(),
    /** How far the shell is turned around them. */
    uTurn: number(),
    uLight: triple(1, 1, 1)
  }
  const mesh = new Mesh(sheetShape(1, 1), {
    name: "hatchling",
    code: shader,
    uniforms,
    textures: { uSelf: none },
    blend: "premultiplied"
  }, order)
  let shown: { readonly look: Look; readonly texture: Texture } | null = null

  return {
    mesh,
    uniforms,
    setLook: (look: Look): void => {
      uniforms.uLight.value.set(...toRgb(look.palette.light))
      if (shown?.look.artwork === look.artwork && shown.look.appearance.egg.isLifted === look.appearance.egg.isLifted) {
        return
      }
      shown?.texture.dispose()
      shown = { look, texture: textureOf(whoIn(look)) }
      mesh.show("uSelf", shown.texture)
    },
    dispose: (): void => {
      shown?.texture.dispose()
      mesh.dispose()
    }
  }
}
