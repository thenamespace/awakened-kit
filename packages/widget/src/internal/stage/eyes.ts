/** The eyes as an object on the card: `uOpen` parts the lids, `uLit` lights them. What they shed is in eyeshine.ts. */
import * as THREE from "three"

import { cssToHex, toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { eyeColour, eyePicture } from "../print/eyes.ts"
import { premultiplied } from "./blending.ts"
import { eyeShape, eyeStyle, eyeUnit } from "./eyesShader.ts"
import { common, flat } from "./glsl.ts"
import { textureOf } from "./textures.ts"

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform float uOpen,uGlow,uLit,uStyle; uniform vec3 uLight,uBand,uEye;
uniform sampler2D uAsleep,uAwake; uniform vec2 uAsleepHalf,uAwakeHalf;
${common}
${eyeShape}
vec4 picture(sampler2D map,vec2 p,vec2 size){
  vec2 at=p/size; vec4 t=texture2D(map,at*vec2(.5,-.5)+.5);
  return vec4(t.rgb*t.a,t.a)*step(abs(at.x),1.)*step(abs(at.y),1.);
}
void main(){
  vec2 p=(vUv-.5)*vec2(50.,42.); p.y=-p.y;
  float aa=fwidth(p.x)*1.2;
  if(uStyle>3.5){
    vec4 seen=mix(picture(uAsleep,p,uAsleepHalf),picture(uAwake,p,uAwakeHalf),smoothstep(.3,.7,uOpen));
    seen.rgb=seen.rgb*mix(.35,1.,uLit)+uLight*seen.a*uGlow*.25;
    gl_FragColor=seen;
    return;
  }
  bool isPixel=uStyle>1.5&&uStyle<2.5;
  p=eyeGrid(p,uStyle);
  vec2 e=vec2(abs(p.x)-(isPixel?5.625:6.),p.y);
  float turn=eyeTurn(uOpen),part=eyePart(uOpen),wide=eyeWide(uOpen);
  float slope=mix(-2.1*e.x/6.76,-.4167,turn);
  float tall=mix(mix(.68,.42,turn),1.5,part);
  float middle=eyeMiddle(e.x,-e.x,uOpen)-(isPixel?.4*step(2.,abs(e.x))*(1.-turn):0.);
  float across=abs(p.y-middle)/sqrt(1.+slope*slope);
  float cap=length(vec2(max(abs(e.x)-wide,0.),across))-tall;
  float cut=max(abs(e.x)-wide,across-tall);
  float eye=mix(cap,cut,smoothstep(.1,.7,uOpen));
  float inBand=1.-smoothstep(-aa,aa,eyeBand(p,uStyle));
  float inEye=1.-smoothstep(-aa,aa,eye);
  // White hot inside, and its own colour at the lids.
  float hot=min(1.,uGlow);
  vec3 lit=mix(mix(uLight,vec3(1.),.35),mix(uEye,vec3(1.),hot),mix(1.,smoothstep(0.,-.5,eye),hot));
  float cover=max(inBand,uStyle>2.5?inEye:0.);
  // A light band darkens like glass as the eyes light up, or they would be white on white.
  vec3 band=uBand*mix(1.,mix(1.,.2,smoothstep(.12,.55,luma(uBand))),smoothstep(0.,.3,uGlow));
  gl_FragColor=vec4(mix(band*mix(.3,1.,uLit),lit*uLit,inEye)*cover,cover);
}`

/** @internal */
export const createEyes = () => {
  const uniforms = {
    uOpen: { value: 0 },
    uGlow: { value: 0 },
    uLit: { value: 1 },
    uStyle: { value: 0 },
    uLight: { value: new THREE.Vector3(1, 1, 1) },
    uBand: { value: new THREE.Vector3() },
    uEye: { value: new THREE.Vector3(1, 1, 1) },
    uAsleep: { value: new THREE.Texture() },
    uAwake: { value: new THREE.Texture() },
    uAsleepHalf: { value: new THREE.Vector2(1, 1) },
    uAwakeHalf: { value: new THREE.Vector2(1, 1) }
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(50 * eyeUnit, 42 * eyeUnit),
    new THREE.ShaderMaterial({ uniforms, vertexShader: flat, fragmentShader: fragment, ...premultiplied })
  )

  const show = (into: { value: THREE.Texture }, half: THREE.Vector2, image: HTMLImageElement | undefined) => {
    into.value.dispose()
    into.value = image === undefined ? new THREE.Texture() : textureOf(image, false)
    if (image === undefined) return
    const [w, h] = [image.naturalWidth || 1, image.naturalHeight || 1]
    const k = Math.min(eyePicture.w / w, eyePicture.h / h)
    half.set((w * k) / 2, (h * k) / 2)
  }

  return {
    mesh,
    uniforms,
    setLook: (look: Look): void => {
      const { appearance: { eyes }, palette, pictures } = look
      uniforms.uStyle.value = eyeStyle[eyes.style]
      uniforms.uLight.value.set(...toRgb(palette.light))
      uniforms.uBand.value.set(...toRgb(cssToHex(eyes.band)))
      uniforms.uEye.value.set(...toRgb(cssToHex(eyeColour(look))))
      const asleep = eyes.image === null ? undefined : pictures.get(eyes.image)
      const awake = eyes.awakeImage === null ? undefined : pictures.get(eyes.awakeImage)
      show(uniforms.uAsleep, uniforms.uAsleepHalf.value, asleep)
      show(uniforms.uAwake, uniforms.uAwakeHalf.value, awake ?? asleep)
    },
    dispose: (): void => {
      uniforms.uAsleep.value.dispose()
      uniforms.uAwake.value.dispose()
    }
  }
}
