/** The front of the card: the picture, the part with the name, and the holographic finish over both. */
import * as THREE from "three"

import { cssToHex, toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import { plateColours } from "../print/card.ts"
import { card } from "../print/measures.ts"
import { common, flat } from "./glsl.ts"

/** Where the picture is on the card, from its top left corner, for each layout. @internal */
export const artBox = {
  plate: { x: 0, y: 0, side: card.w },
  frame: { x: 34, y: 34, side: card.w - 68 },
  // As high as the card, so its sides are cut off.
  full: { x: (card.w - card.h) / 2, y: 0, side: card.h }
} as const

const holo = { none: 0, rainbow: 1, cosmos: 2, stripes: 3, cracked: 4, sparkle: 5 } as const

const fragment = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform sampler2D uRoom,uSelf,uPlate; uniform vec3 uPaper,uBorder,uArt; uniform vec2 uTilt;
uniform float uHeat,uSheen,uStamp,uPop,uHasFigure,uRadius,uIsFull,uHasBorder,uHolo,uHoloPower;
${common}
const vec2 SIZE=vec2(${card.w.toFixed(1)},${card.h.toFixed(1)});
const float PLATE=${card.plate.toFixed(1)}; const float TOP=SIZE.y-PLATE;
// How far into the rainbow a point is, how much of it shows, and how many specks there are.
vec3 finish(vec2 p){
  float along=dot(p,vec2(.0019,.0011))+uTilt.x*1.5-uTilt.y*1.1;
  float band=pow(.5+.5*cos(along*6.283),3.);
  if(uHolo<.5) return vec3(along,0.,0.);
  if(uHolo<1.5) return vec3(along,band,1.);
  if(uHolo<2.5){
    // Discs of many sizes, each with a turn of its own.
    float lit=0.,turn=along;
    for(int i=0;i<3;i++){
      float cell=54.+float(i)*47.; vec2 g=floor(p/cell+float(i)*.37); vec2 d=fract(p/cell+float(i)*.37)-.5;
      float h=hash(g+float(i)*31.); float r=.12+.3*h;
      float disc=smoothstep(r,r-.05,length(d-(vec2(h,fract(h*17.))-.5)*.3));
      float own=along*1.6+h*3.; float shows=disc*pow(.5+.5*cos(own*6.283),2.);
      if(shows>lit){ lit=shows; turn=own; }
    }
    return vec3(turn,max(lit*1.25,band*.35),1.);
  }
  if(uHolo<3.5){ float own=along*1.3+floor((p.x+p.y*.45)/44.)*.31; return vec3(own,pow(.5+.5*cos(own*6.283),2.)*1.1,.6); }
  if(uHolo<4.5){
    // The nearest of a set of scattered points: each shard has its own tilt.
    vec2 g=p/92.; vec2 i=floor(g),f=fract(g); float best=9.,next=9.,h=0.;
    for(int y=-1;y<=1;y++) for(int x=-1;x<=1;x++){
      vec2 o=vec2(float(x),float(y)); float k=hash(i+o); vec2 at=o+vec2(k,fract(k*37.7))-f; float d=dot(at,at);
      if(d<best){ next=best; best=d; h=k; } else if(d<next) next=d;
    }
    float own=along*1.8+h*2.;
    return vec3(own,pow(.5+.5*cos(own*6.283),2.)*1.1+smoothstep(.05,0.,sqrt(next)-sqrt(best))*.6,.5);
  }
  return vec3(along,band*.25,4.);
}
void main(){
  vec2 px=vec2(vUv.x,1.-vUv.y)*SIZE; vec2 p=px-SIZE*.5;
  float edge=-roundBox(p,SIZE*.5,uRadius);
  vec2 a=vec2(px.x-uArt.x,uArt.y+uArt.z-px.y)/uArt.z;
  float off=max(max(uArt.x-px.x,px.x-uArt.x-uArt.z),max(uArt.y-px.y,px.y-uArt.y-uArt.z));
  float art=1.-smoothstep(-.8,.8,off);
  vec3 pic=texture2D(uRoom,clamp(a,0.,1.)).rgb;
  // Their shadow falls on the wall behind them, wider the further they stand out.
  vec2 thrown=vec2((a.x-.5)/mix(1.,1.1,uPop)+.5,a.y/mix(1.,1.1,uPop))+vec2(-.012-uTilt.x*.05,.012+uTilt.y*.05)*(1.+uPop*1.6);
  float shade=texture2D(uSelf,clamp(thrown,0.,1.),3.6).a*step(0.,thrown.y)*uHasFigure;
  pic*=mix(vec3(1.),vec3(.42,.44,.52),shade*(.25+.45*uPop));
  // One slow rainbow, and grain that catches light one speck at a time.
  vec3 f=finish(p); float band=f.y*uHoloPower;
  vec3 rainbow=spectral(f.x*1.4+p.y*.0006);
  vec2 g=floor(px/3.4); float h=hash(g);
  float speck=smoothstep(mix(.955,.9,step(2.,f.z)),1.,h)*pow(.5+.5*cos(hash(g+7.)*40.+uTilt.x*46.+uTilt.y*38.),10.)*min(f.z,1.6)*uHoloPower;
  float lift=luma(pic);
  pic+=rainbow*band*(.05+.17*lift)+speck*(.18+.8*lift)*mix(vec3(1.),rainbow,.4);
  vec3 plate=uPaper*(1.05-.12*max(0.,px.y-TOP)/PLATE)+rainbow*band*.09+speck*.35;
  vec3 col=mix(plate,pic,art*(1.-uIsFull*smoothstep(TOP-110.,TOP+80.,px.y)*.94));
  col*=1.-.22*(1.-smoothstep(0.,7.,off))*(1.-art);
  vec4 ink=texture2D(uPlate,vec2(vUv.x,1.-(px.y-TOP)/PLATE));
  col=mix(col,ink.rgb/max(ink.a,.001),ink.a*step(TOP,px.y));
  // A new name is pressed in behind a bright line.
  float runs=exp(-pow((px.x/SIZE.x-mix(-.2,1.2,uStamp))/.09,2.))*step(.001,uStamp)*step(uStamp,.999);
  col+=runs*.9*step(TOP,px.y);
  col=mix(col,uBorder,uHasBorder*(1.-smoothstep(12.2,13.8,edge)));
  col+=(1.-smoothstep(.5,2.8,edge))*.45;
  float sweep=exp(-pow((vUv.x+vUv.y*.5-mix(-.4,1.9,uSheen))/.13,2.))*step(.001,uSheen)*step(uSheen,.999);
  col+=(rainbow*.5+.4)*sweep;
  vec2 glare=p/SIZE-vec2(-uTilt.x,-uTilt.y)*1.4-vec2(-.12,-.36);
  col+=.13*exp(-dot(glare,glare)*5.);
  col=mix(col*(1.+uHeat*2.),vec3(1.),uHeat*.82);
  gl_FragColor=vec4(col,1.);
}`

/** @internal */
export const createFront = (plate: THREE.Texture) => {
  const uniforms = {
    uRoom: { value: new THREE.Texture() },
    uSelf: { value: new THREE.Texture() },
    uPlate: { value: plate },
    uPaper: { value: new THREE.Vector3() },
    uBorder: { value: new THREE.Vector3() },
    uHasBorder: { value: 0 },
    uArt: { value: new THREE.Vector3() },
    uIsFull: { value: 0 },
    uRadius: { value: 40 },
    uHolo: { value: 1 },
    uHoloPower: { value: 1 },
    uTilt: { value: new THREE.Vector2() },
    uHeat: { value: 0 },
    uSheen: { value: 0 },
    uStamp: { value: 0 },
    uPop: { value: 0 },
    uHasFigure: { value: 0 }
  }
  const material = new THREE.ShaderMaterial({
    uniforms,
    vertexShader: flat,
    fragmentShader: fragment,
    transparent: true
  })

  return {
    material,
    uniforms,
    setLook: (look: Look): void => {
      const { border, corners, holo: finish, holoStrength, layout } = look.appearance.card
      const { side, x, y } = artBox[layout]
      uniforms.uPaper.value.set(...toRgb(plateColours(look).paper))
      uniforms.uHasBorder.value = border === null ? 0 : 1
      if (border !== null) uniforms.uBorder.value.set(...toRgb(cssToHex(border)))
      uniforms.uArt.value.set(x, y, side)
      uniforms.uIsFull.value = layout === "full" ? 1 : 0
      uniforms.uRadius.value = corners * 100
      uniforms.uHolo.value = holo[finish]
      uniforms.uHoloPower.value = holoStrength
    }
  }
}
