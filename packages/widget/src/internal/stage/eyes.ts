/** The eyes as an object on the card: `uOpen` parts the lids, `uLit` lights them. What they shed is in eyeshine.ts. */
import { flat, Mesh } from "../gpu/mesh.ts"
import { sheetShape } from "../gpu/shape.ts"
import { none, type Texture, textureOf } from "../gpu/texture.ts"
import { number, pair, triple, type Vector } from "../gpu/uniforms.ts"
import { cssToHex, toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { eyeColour, eyePicture } from "../print/eyes.ts"
import { eyeShape, eyeStyle, eyeUnit } from "./eyesShader.ts"
import { shared } from "./wgsl.ts"

const shader = /* wgsl */ `${shared}${eyeShape}
fn picture(t: vec4f, at: vec2f) -> vec4f { return vec4f(t.rgb * t.a, t.a) * step(abs(at.x), 1.) * step(abs(at.y), 1.); }
@fragment fn paint(in: Seen) -> @location(0) vec4f {
  var p = (in.uv - .5) * vec2f(50., -42.);
  let aa = fwidth(p.x) * 1.2;
  let asleepAt = p / u.uAsleepHalf;
  let awakeAt = p / u.uAwakeHalf;
  let asleep = textureSample(uAsleep, sheet, asleepAt * vec2f(.5, -.5) + .5);
  let awake = textureSample(uAwake, sheet, awakeAt * vec2f(.5, -.5) + .5);
  if (u.uStyle > 3.5) {
    let seen = mix(picture(asleep, asleepAt), picture(awake, awakeAt), smoothstep(.3, .7, u.uOpen));
    return vec4f(seen.rgb * mix(.35, 1., u.uLit) + u.uLight * seen.a * u.uGlow * .25, seen.a);
  }
  let isPixel = u.uStyle > 1.5 && u.uStyle < 2.5;
  p = eyeGrid(p, u.uStyle);
  let e = vec2f(abs(p.x) - select(6., 5.625, isPixel), p.y);
  let turn = eyeTurn(u.uOpen);
  let part = eyePart(u.uOpen);
  let wide = eyeWide(u.uOpen);
  let slope = mix(-2.1 * e.x / 6.76, -.4167, turn);
  let tall = mix(mix(.68, .42, turn), 1.5, part);
  let middle = eyeMiddle(e.x, -e.x, u.uOpen) - select(0., .4 * step(2., abs(e.x)) * (1. - turn), isPixel);
  let across = abs(p.y - middle) / sqrt(1. + slope * slope);
  let cap = length(vec2f(max(abs(e.x) - wide, 0.), across)) - tall;
  let cut = max(abs(e.x) - wide, across - tall);
  let eye = mix(cap, cut, smoothstep(.1, .7, u.uOpen));
  let inBand = 1. - smoothstep(-aa, aa, eyeBand(p, u.uStyle));
  let inEye = 1. - smoothstep(-aa, aa, eye);
  // White hot inside, and its own colour at the lids.
  let hot = min(1., u.uGlow);
  let lit = mix(
    mix(u.uLight, vec3f(1.), .35),
    mix(u.uEye, vec3f(1.), hot),
    mix(1., ease(0., -.5, eye), hot)
  );
  let cover = max(inBand, select(0., inEye, u.uStyle > 2.5));
  // A light band darkens like glass as the eyes light up, or they would be white on white.
  let band = u.uBand * mix(1., mix(1., .2, smoothstep(.12, .55, luma(u.uBand))), smoothstep(0., .3, u.uGlow));
  return vec4f(mix(band * mix(.3, 1., u.uLit), lit * u.uLit, inEye) * cover, cover);
}`

/** @internal */
export const createEyes = (order: number) => {
  const uniforms = {
    uOpen: number(),
    uGlow: number(),
    uLit: number(1),
    uStyle: number(),
    uLight: triple(1, 1, 1),
    uBand: triple(),
    uEye: triple(1, 1, 1),
    uAsleepHalf: pair(1, 1),
    uAwakeHalf: pair(1, 1)
  }
  const mesh = new Mesh(sheetShape(50 * eyeUnit, 42 * eyeUnit), {
    name: "eyes",
    code: flat + shader,
    uniforms,
    textures: { uAsleep: none, uAwake: none },
    blend: "premultiplied"
  }, order)
  let pictures: ReadonlyArray<Texture> = []

  const show = (name: string, half: Vector, image: HTMLImageElement | undefined): ReadonlyArray<Texture> => {
    if (image === undefined) {
      mesh.show(name, none)
      return []
    }
    const texture = textureOf(image)
    mesh.show(name, texture)
    const { naturalHeight: h, naturalWidth: w } = image
    const k = Math.min(eyePicture.w / w, eyePicture.h / h)
    half.set((w * k) / 2, (h * k) / 2)

    return [texture]
  }
  const dispose = () => {
    for (const texture of pictures) texture.dispose()
  }

  return {
    mesh,
    uniforms,
    setLook: (look: Look): void => {
      const { appearance: { eyes }, palette, pictures: known } = look
      uniforms.uStyle.value = eyeStyle[eyes.style]
      uniforms.uLight.value.set(...toRgb(palette.light))
      uniforms.uBand.value.set(...toRgb(cssToHex(eyes.band)))
      uniforms.uEye.value.set(...toRgb(cssToHex(eyeColour(look))))
      const asleep = eyes.image === null ? undefined : known.get(eyes.image)
      const awake = eyes.awakeImage === null ? undefined : known.get(eyes.awakeImage)
      dispose()
      pictures = [
        ...show("uAsleep", uniforms.uAsleepHalf.value, asleep),
        ...show("uAwake", uniforms.uAwakeHalf.value, awake ?? asleep)
      ]
    },
    dispose
  }
}
