/**
 * The light that comes out of the eyes. It is added up from points along each eye, so it follows their shape: a halo in the air, the foil
 * lit around the band, and slow shafts once they are open.
 */
import * as THREE from "three"

import { toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { additive } from "./blending.ts"
import { eyeShape, eyeStyle, eyeUnit } from "./eyesShader.ts"
import { common, flat } from "./glsl.ts"

/** How far it reaches, in the units of the eyes. The card is about 33 by 47. */
const span = 120

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUv; uniform float uOpen,uGlow,uFlare,uTime,uDrop,uStyle; uniform vec3 uLight,uFoil;
${common}
${eyeShape}
void main(){
  vec2 p=(vUv-.5)*${span.toFixed(1)}; p.y=-p.y;
  float near=0.,far=0.,shafts=0.;
  for(int s=0;s<2;s++){
    float side=s==0?-1.:1.;
    for(int i=0;i<9;i++){
      float x=(float(i)/4.-1.)*eyeWide(uOpen);
      vec2 d=p-vec2(side*6.+x,eyeMiddle(x,-side*x,uOpen));
      float dd=dot(d,d);
      near+=1./(1.+dd*.42);
      far+=1./(1.+dd*.022);
    }
    vec2 d=p-vec2(side*6.,.8); float r=length(d);
    float ray=around(atan(d.y,d.x),2.6,uTime*.28+side*9.)*around(atan(d.y,d.x),5.2,-uTime*.2+side*4.);
    shafts+=smoothstep(.12,.62,ray)*exp(-r/11.)*smoothstep(1.5,7.,r);
  }
  near/=9.; far/=9.;
  float onCard=1.-smoothstep(-.4,.4,roundBox(p-vec2(0.,uDrop),vec2(16.75,23.4),2.1));
  float onBand=1.-smoothstep(-.25,.25,eyeBand(eyeGrid(p,uStyle),uStyle));
  float fall=far*far*.62;
  vec3 hot=mix(uLight,vec3(1.),.55);
  // Black glass keeps the halo and little else. Foil takes the light in its own colour.
  vec3 c=hot*near*near*mix(1.6,3.4,onBand);
  c+=mix(uFoil,hot,.12)*fall*onCard*(1.-onBand)*1.25;
  c+=hot*fall*(.16*(1.-onCard)+.05*onBand);
  c+=mix(hot,uFoil*1.4,onCard*.7)*shafts*uOpen*mix(.75,.12,onBand)*mix(.4,1.,onCard);
  float streak=exp(-abs(p.y-.6)/.42)*exp(-abs(p.x)/13.)*.42+exp(-abs(p.y-.6)/2.6)*exp(-abs(p.x)/12.)*.16;
  c+=hot*streak*uFlare;
  c*=uGlow*smoothstep(${(span / 2).toFixed(1)},${(span * 0.24).toFixed(1)},length(p));
  // A little noise, so a slow fade in the dark shows no steps.
  c+=(hash(gl_FragCoord.xy)-.5)/200.*smoothstep(0.,.02,c.g);
  gl_FragColor=vec4(max(c,0.),0.);
}`

/** @internal */
export const createEyeshine = () => {
  const uniforms = {
    uOpen: { value: 0 },
    uGlow: { value: 0 },
    /** The flash as they open. */
    uFlare: { value: 0 },
    uTime: { value: 0 },
    /** From the eyes down to the middle of the card, in the units of the eyes. */
    uDrop: { value: 0 },
    uStyle: { value: 0 },
    uLight: { value: new THREE.Vector3(1, 1, 1) },
    uFoil: { value: new THREE.Vector3() }
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(span * eyeUnit, span * eyeUnit),
    new THREE.ShaderMaterial({ uniforms, vertexShader: flat, fragmentShader: fragment, ...additive })
  )

  return {
    mesh,
    uniforms,
    setLook: ({ appearance: { eyes }, palette }: Look): void => {
      uniforms.uStyle.value = eyeStyle[eyes.style]
      uniforms.uFoil.value.set(...toRgb(palette.foil))
      uniforms.uLight.value.set(...toRgb(palette.light))
    }
  }
}
