/** Bits that fly: flecks that tumble and flash, glints, streaks that point the way they go, and whatever a site chose. */
import * as THREE from "three"

import type * as Light from "../../Light.ts"
import type { Rgb } from "../look/colour.ts"
import { premultiplied } from "./blending.ts"

const most = 900

/** @internal */
export interface Bit {
  x: number
  y: number
  z: number
  vx: number
  vy: number
  spin: number
  turn: number
  tumble: number
  roll: number
  size: number
  age: number
  life: number
  drag: number
  gravity: number
}

const shapes = {
  fleck: 0,
  glint: 1,
  streak: 2,
  petal: 3,
  pixel: 4,
  star: 5,
  heart: 6,
  bubble: 7,
  dot: 8,
  picture: 9
} as const

/** @internal */
export type Shape = keyof typeof shapes

/** How a kind of bits flies. */
interface Flight {
  readonly shape: Shape
  readonly size: readonly [least: number, more: number]
  readonly life: readonly [least: number, more: number]
  readonly drag: number
  readonly gravity: number
}

/** @internal */
export const flights: Readonly<Record<Exclude<Light.Particles, "none">, Flight>> & { readonly picture: Flight } = {
  foil: { shape: "fleck", size: [5, 8], life: [1.1, 1.5], drag: 2.6, gravity: 420 },
  confetti: { shape: "fleck", size: [9, 9], life: [1.6, 1.8], drag: 2.8, gravity: 340 },
  petals: { shape: "petal", size: [14, 12], life: [2.2, 2], drag: 3, gravity: 150 },
  pixels: { shape: "pixel", size: [6, 9], life: [1.1, 1.3], drag: 2.8, gravity: 260 },
  sparks: { shape: "streak", size: [3, 5], life: [0.5, 0.8], drag: 2.4, gravity: 260 },
  stars: { shape: "star", size: [12, 16], life: [1.3, 1.5], drag: 2.8, gravity: 200 },
  hearts: { shape: "heart", size: [14, 14], life: [1.6, 1.6], drag: 3.2, gravity: -70 },
  bubbles: { shape: "bubble", size: [12, 24], life: [1.8, 1.8], drag: 3.2, gravity: -120 },
  snow: { shape: "dot", size: [5, 9], life: [2.4, 2], drag: 2.4, gravity: 70 },
  embers: { shape: "dot", size: [4, 6], life: [1.2, 1.6], drag: 2.4, gravity: -190 },
  picture: { shape: "picture", size: [26, 22], life: [1.6, 1.6], drag: 2.8, gravity: 260 }
}

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUv; varying vec4 vTint; varying float vShape; uniform sampler2D uPicture;
float solid(float d){ float aa=fwidth(d)+.001; return 1.-smoothstep(-aa,aa,d); }
void main(){
  vec2 p=vUv*2.-1.; float a; float glows=0.; vec3 c=vTint.rgb;
  if(vShape<.5) a=step(abs(p.x),.9)*step(abs(p.y),.55);
  else if(vShape<1.5){ vec2 q=abs(p); float star=q.x*q.y*26.+(q.x+q.y)*1.05; a=clamp(1.15-star,0.,1.); a*=a; a+=.55*exp(-dot(p,p)*22.); glows=1.; }
  else if(vShape<2.5){ a=(1.-p.y*p.y)*smoothstep(-1.,.9,p.x)*(1.-smoothstep(.9,1.,p.x)); glows=1.; }
  else if(vShape<3.5){ float w=.52*(1.-pow(abs(p.x),2.2))*(1.+.35*p.x); a=solid(abs(p.y)-w); c*=.82+.22*p.x; }
  else if(vShape<4.5) a=1.;
  else if(vShape<5.5){ float k=6.28318/5.; float m=abs(mod(atan(p.x,p.y)+k*.5,k)-k*.5);
    // From a tip to the notch beside it.
    vec2 q=length(p)*vec2(cos(m),sin(m)),tip=vec2(.98,0.),side=normalize(vec2(.364,.264)-tip); a=solid(dot(q-tip,vec2(side.y,-side.x))); }
  else if(vShape<6.5){ vec2 q=vec2(abs(p.x)*1.1,p.y*1.1+.28); float d=q.x+q.y>1.?length(q-vec2(.25,.75))-.3536:min(length(q-vec2(0.,1.)),length(q-.5*max(q.x+q.y,0.)))*sign(q.x-q.y); a=solid(d); }
  else if(vShape<7.5){ float r=length(p); a=smoothstep(1.,.93,r)*(.1+.9*smoothstep(.72,.97,r)); a+=.8*exp(-dot(p-vec2(-.4,.45),p-vec2(-.4,.45))*40.); a=min(a,1.); }
  else if(vShape<8.5){ a=exp(-dot(p,p)*3.2)*smoothstep(1.,.6,length(p)); glows=.5; }
  else { vec4 t=texture2D(uPicture,vUv); a=t.a; c=t.rgb; }
  a*=vTint.a;
  // What glows only adds light, so it shows over the page too.
  gl_FragColor=vec4(c*a,a*(1.-glows));
}`

const vertex = /* glsl */ `
attribute vec4 aTint; attribute float aShape;
varying vec2 vUv; varying vec4 vTint; varying float vShape;
void main(){ vUv=uv; vTint=aTint; vShape=aShape; gl_Position=projectionMatrix*modelViewMatrix*instanceMatrix*vec4(position,1.); }`

/** @internal */
export const createParticles = () => {
  const geometry = new THREE.PlaneGeometry(1, 1)
  const tints = new THREE.InstancedBufferAttribute(new Float32Array(most * 4), 4)
  const kinds = new THREE.InstancedBufferAttribute(new Float32Array(most), 1)
  geometry.setAttribute("aTint", tints)
  geometry.setAttribute("aShape", kinds)
  const uniforms = { uPicture: { value: new THREE.Texture() } }
  const mesh = new THREE.InstancedMesh(
    geometry,
    new THREE.ShaderMaterial({
      uniforms,
      vertexShader: vertex,
      fragmentShader: fragment,
      depthTest: false,
      side: THREE.DoubleSide,
      ...premultiplied
    }),
    most
  )
  mesh.frustumCulled = false
  mesh.renderOrder = 20
  const bits: Array<Bit | null> = Array.from({ length: most }, () => null)
  const colours: Array<Rgb> = Array.from({ length: most }, () => [1, 1, 1])
  const dummy = new THREE.Object3D()
  let cursor = 0

  const hide = (i: number) => {
    tints.setW(i, 0)
    dummy.scale.setScalar(0)
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }

  const place = (i: number, bit: Bit, t: number) => {
    const shape = kinds.getX(i)
    const isFleck = shape === shapes.fleck
    const isStreak = shape === shapes.streak
    const tumbles = isFleck || shape === shapes.petal
    const flash = isFleck ? 0.4 + 0.9 * Math.abs(Math.sin(bit.tumble)) ** 3 : 1
    const [r, g, b] = colours[i] ?? [1, 1, 1]
    // What is solid stays to the end of its life, and light fades away.
    const alpha = Math.min(1, t * 12) * (1 - t) ** (shape === shapes.glint || isStreak ? 1.4 : 0.6)
    tints.setXYZW(i, r * flash, g * flash, b * flash, alpha)
    dummy.position.set(bit.x, bit.y, bit.z)
    const turn = isStreak
      ? Math.atan2(bit.vy, bit.vx)
      : tumbles
      ? bit.spin
      : shape === shapes.pixel
      ? 0
      : Math.sin(bit.spin * 0.6) * 0.5
    dummy.rotation.set(tumbles ? bit.tumble : 0, tumbles ? bit.tumble * 0.6 : 0, turn)
    if (isStreak) dummy.scale.set(bit.size * 9 * (1 - t * 0.7), bit.size * 0.55, 1)
    else dummy.scale.setScalar(bit.size * (isFleck ? 1 : 1 - t * 0.35))
    dummy.updateMatrix()
    mesh.setMatrixAt(i, dummy.matrix)
  }

  return {
    mesh,
    setPicture: (picture: THREE.Texture): void => {
      uniforms.uPicture.value.dispose()
      uniforms.uPicture.value = picture
    },
    emit: (shape: Shape, bit: Partial<Bit> & { readonly x: number; readonly y: number }, colour: Rgb): void => {
      const i = cursor
      cursor = (cursor + 1) % most
      bits[i] = {
        z: 60,
        vx: 0,
        vy: 0,
        spin: Math.random() * 6.3,
        turn: (Math.random() - 0.5) * 9,
        tumble: Math.random() * 6.3,
        roll: (Math.random() - 0.5) * (shape === "petal" ? 7 : 22),
        size: 6,
        age: 0,
        life: 1,
        drag: 1.8,
        gravity: 0,
        ...bit
      }
      colours[i] = colour
      kinds.setX(i, shapes[shape])
      kinds.needsUpdate = true
    },
    clear: (): void => {
      bits.fill(null)
    },
    step: (dt: number): void => {
      for (const [i, bit] of bits.entries()) {
        if (bit === null || bit.age + dt >= bit.life) {
          bits[i] = null
          hide(i)
          continue
        }
        bit.age += dt
        const drag = Math.exp(-bit.drag * dt)
        bit.vx *= drag
        bit.vy = bit.vy * drag - bit.gravity * dt
        bit.x += bit.vx * dt
        bit.y += bit.vy * dt
        bit.spin += bit.turn * dt
        bit.tumble += bit.roll * dt
        place(i, bit, bit.age / bit.life)
      }
      mesh.instanceMatrix.needsUpdate = true
      tints.needsUpdate = true
    }
  }
}
