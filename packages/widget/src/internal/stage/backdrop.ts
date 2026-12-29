/**
 * The light around the card. The page is dimmed behind it already: this only takes away more light, or adds some. By default its light is
 * made of dots: lamps in the dark while it wakes, a burst of colour once it has.
 */
import * as Light from "../../Light.ts"
import { flat, Mesh } from "../gpu/mesh.ts"
import { sheetShape } from "../gpu/shape.ts"
import { number, numbers, pair, triple } from "../gpu/uniforms.ts"
import { cssToHex, toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { backdropShader, pulseCount } from "./backdropShader.ts"

/** @internal */
export const createBackdrop = () => {
  const uniforms = {
    uFocus: pair(1, 1),
    uShadowAt: pair(1, 1),
    uShadowHalf: pair(1, 1),
    uShadow: number(1),
    uShadowTurn: number(1),
    /** How round the corners of the shadow are. */
    uShadowRound: number(20),
    uUnit: number(1),
    /** Far enough to pass every corner, in pixels. */
    uReach: number(1),
    uTime: number(),
    uCharge: number(),
    uNight: number(),
    uDay: number(),
    uFlash: number(),
    uGather: number(),
    uFlow: number(),
    uDim: number(),
    uHalo: number(1),
    /** 1 keeps its light off the words under the card. */
    uHorizon: number(1),
    uField: number(),
    uScreen: number(),
    uStrength: number(1),
    uFoil: triple(),
    uLight: triple(),
    uPulses: numbers(pulseCount, -1)
  }
  const mesh = new Mesh(sheetShape(1, 1), {
    name: "backdrop",
    code: flat + backdropShader,
    uniforms,
    blend: "premultiplied",
    hasDepth: false
  }, -10)
  let next = 0

  return {
    mesh,
    uniforms,
    setLook: ({ appearance: { light }, palette }: Look): void => {
      const [first, second] = light.colors ?? [palette.foil, palette.light]
      uniforms.uFoil.value.set(...toRgb(cssToHex(first)))
      uniforms.uLight.value.set(...toRgb(cssToHex(second)))
      uniforms.uField.value = Math.max(0, Light.fields.indexOf(light.field))
      uniforms.uScreen.value = Math.max(0, Light.screens.indexOf(light.screen))
      uniforms.uStrength.value = light.strength
    },
    /** Sends a ring of light out. */
    pulse: (): void => {
      uniforms.uPulses.value = uniforms.uPulses.value.map((age, i) => i === next ? 0 : age)
      next = (next + 1) % pulseCount
    },
    age: (dt: number): void => {
      uniforms.uPulses.value = uniforms.uPulses.value.map((age) => age < 0 || age > 3 ? -1 : age + dt)
    }
  }
}
