/**
 * The light in the tear. It fills only what the finger has opened, with a sharp front edge. When the strip gives, it flares for a frame
 * and thins to a line.
 */
import * as THREE from "three"

import { additive } from "./blending.ts"
import { flat } from "./glsl.ts"

/** Its width, in packs, and its height, in the pack's units. @internal */
export const seamSize = { w: 2.2, h: 170 } as const

const fragment = /* glsl */ `
precision highp float; varying vec2 vUv;
uniform float uTorn,uGlow,uFlash,uLine; uniform vec3 uTint;
void main(){
  // x runs 0 to 1 across the pack; y is in the pack's units from the seam.
  float x=(vUv.x-.5)*${seamSize.w.toFixed(1)}+.5, y=(vUv.y-.5)*${seamSize.h.toFixed(1)};
  float side=step(-.004,x)*step(x,1.004);
  float open=side*step(x,uTorn);
  float ahead=max(0.,uTorn-x);
  float fat=mix(1.6,4.4,smoothstep(0.,.35,ahead));
  float core=open*exp(-pow(y/fat,2.)*1.4);
  float d=length(vec2(max(0.,max(-x,x-uTorn))*252.,y));
  float halo=exp(-d/11.)*.5+exp(-d/34.)*.2;
  float tip=exp(-length(vec2((x-uTorn)*252.,y))/9.)*1.1;
  float light=(core*1.5+(halo+tip)*step(.003,uTorn))*uGlow;
  vec2 e=vec2((x-.5)/.62,y/38.);
  float flare=exp(-dot(e,e)*1.5)*uFlash*2.6;
  float line=exp(-abs(y)/(1.2+uLine*2.2))*uLine*exp(-pow((x-.5)/.95,4.));
  float white=core*uGlow+flare+line;
  vec3 c=mix(uTint,vec3(1.),clamp(white,0.,1.))*(light+flare+line*1.6);
  float edge=smoothstep(.5,.3,abs(vUv.x-.5))*smoothstep(.5,.36,abs(vUv.y-.5));
  gl_FragColor=vec4(c*edge,0.);
}`

/** @internal */
export const createSeam = () => {
  const uniforms = {
    uTorn: { value: 0 },
    uGlow: { value: 0 },
    uFlash: { value: 0 },
    uLine: { value: 0 },
    uTint: { value: new THREE.Vector3(1, 1, 1) }
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1),
    new THREE.ShaderMaterial({ uniforms, vertexShader: flat, fragmentShader: fragment, depthTest: false, ...additive })
  )
  mesh.renderOrder = 5

  return { mesh, uniforms }
}
