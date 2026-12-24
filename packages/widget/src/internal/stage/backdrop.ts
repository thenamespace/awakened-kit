/**
 * The light around the card. The page is dimmed behind it already: this only takes away more light, or adds some. By default its light is
 * made of dots: lamps in the dark while it wakes, a burst of colour once it has.
 */
import * as THREE from "three"

import * as Light from "../../Light.ts"
import { cssToHex, toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { backdropFragment, backdropVertex, pulseCount } from "./backdropShader.ts"
import { premultiplied } from "./blending.ts"

const vector = () => ({ value: new THREE.Vector2(1, 1) })
const colour = () => ({ value: new THREE.Vector3() })
const number = (value = 0) => ({ value })

/** @internal */
export const createBackdrop = () => {
  const uniforms = {
    uFocus: vector(),
    uShadowAt: vector(),
    uShadowHalf: vector(),
    uShadow: number(1),
    uShadowTurn: number(1),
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
    uFoil: colour(),
    uLight: colour(),
    uPulses: { value: Array.from({ length: pulseCount }, () => -1) }
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: backdropVertex,
      fragmentShader: backdropFragment,
      depthTest: false,
      ...premultiplied
    })
  )
  mesh.renderOrder = -10
  mesh.frustumCulled = false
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
      uniforms.uPulses.value[next] = 0
      next = (next + 1) % pulseCount
    },
    age: (dt: number): void => {
      uniforms.uPulses.value = uniforms.uPulses.value.map((age) => age < 0 || age > 3 ? -1 : age + dt)
    }
  }
}
