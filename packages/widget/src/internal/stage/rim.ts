/** The line printed around the back of the card, lit: it fills from the foot of the card to the top as it wakes. */
import * as THREE from "three"

import { card } from "../print/measures.ts"
import { additive } from "./blending.ts"
import { common, flat } from "./glsl.ts"

/** How much wider and taller than the card the light is drawn, in the card's units, so its glow can fade out past the edge. */
const past = 120

const fragment = /* glsl */ `
precision highp float; varying vec2 vUv;
uniform float uFull,uPower,uRadius; uniform vec3 uLight;
${common}
void main(){
  const vec2 HALF=vec2(${(card.w / 2).toFixed(1)},${(card.h / 2).toFixed(1)});
  vec2 p=(vUv-.5)*(HALF*2.+${past.toFixed(1)});
  float d=abs(roundBox(p,HALF-28.,max(0.,uRadius-18.)));
  // 0 at the foot, 1 at the top, the same way up both sides.
  float along=p.y<-HALF.y+44.?abs(p.x)/HALF.x*.2:p.y>HALF.y-44.?1.-abs(p.x)/HALF.x*.2:mix(.19,.81,(p.y+HALF.y)/(HALF.y*2.));
  float lit=smoothstep(uFull*1.03+.012,uFull*1.03-.012,along)*step(.001,uFull);
  float head=exp(-pow((along-uFull)/.03,2.))*step(.001,uFull)*step(uFull,.995);
  float thread=exp(-pow(d/2.6,2.));
  float glow=(exp(-d/9.)*.42+exp(-d/30.)*.14)*smoothstep(${(28 + past / 2).toFixed(1)},28.,d);
  vec3 c=(mix(uLight,vec3(1.),.6)*thread+uLight*glow)*min(1.7,lit+head*1.4)*uPower;
  gl_FragColor=vec4(c,0.);
}`

/** @internal */
export const createRim = () => {
  const uniforms = {
    uFull: { value: 0 },
    uPower: { value: 0 },
    uRadius: { value: 40 },
    uLight: { value: new THREE.Vector3(1, 1, 1) }
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry((card.w + past) / card.h, (card.h + past) / card.h),
    new THREE.ShaderMaterial({ uniforms, vertexShader: flat, fragmentShader: fragment, ...additive })
  )

  return { mesh, uniforms }
}
