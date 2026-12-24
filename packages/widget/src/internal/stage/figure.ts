/**
 * Whoever was lifted out of the picture, on a sheet of their own in front of the card. Turn the card and they stand clear of it. They
 * never move by themselves.
 */
import * as THREE from "three"

import { premultiplied } from "./blending.ts"

const vertex = /* glsl */ `
varying vec2 vUv; varying float vAcross; uniform float uPop;
void main(){
  // The origin is at the feet, so growing lifts the head over the frame.
  vUv=uv; float grow=mix(1.,1.1,uPop);
  vec3 p=vec3((uv.x-.5)*grow,uv.y*grow,.004+uPop*(.03+.13*uv.y));
  vAcross=p.x;
  gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
}`

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUv; varying float vAcross; uniform sampler2D uSelf; uniform float uPop,uHeat,uHalf,uFade; uniform vec2 uTilt;
void main(){
  vec4 t=texture2D(uSelf,vUv);
  if(t.a<.004||abs(vAcross)>uHalf) discard;
  // A rim of light along whichever side faces the lamp.
  vec2 to=vec2(.55+uTilt.x*1.5,.8)*.012;
  float rim=clamp(t.a-texture2D(uSelf,vUv+to).a,0.,1.);
  vec3 col=t.rgb+rim*.3*uPop;
  col=mix(col*(1.+uHeat*2.),vec3(1.),uHeat*.82);
  // On a card that is all picture, they fade into the part with the name.
  float a=t.a*mix(1.,smoothstep(.17,.38,vUv.y),uFade);
  gl_FragColor=vec4(col*a,a);
}`

/** @internal */
export const createFigure = () => {
  const uniforms = {
    uSelf: { value: new THREE.Texture() },
    /** 0 lies flat in the picture, 1 stands out past the frame. */
    uPop: { value: 0 },
    uHeat: { value: 0 },
    /** Half the width it may take up, in its own width. */
    uHalf: { value: 1 },
    uFade: { value: 0 },
    uTilt: { value: new THREE.Vector2() }
  }
  const mesh = new THREE.Mesh(
    new THREE.PlaneGeometry(1, 1, 1, 8),
    new THREE.ShaderMaterial({ uniforms, vertexShader: vertex, fragmentShader: fragment, ...premultiplied })
  )
  mesh.frustumCulled = false

  return { mesh, uniforms }
}
