import { eyeBand, eyePixel } from "../print/eyes.ts"

/** One of the drawing's units, on the plane of the eyes. @internal */
export const eyeUnit = 4 / 3 / 50

/** The styles by the number the shaders know them by. @internal */
export const eyeStyle = { visor: 0, goggles: 1, pixel: 2, bare: 3, image: 4, none: 5 } as const

const [halfW, halfH] = [(eyeBand.w / 2).toFixed(2), (eyeBand.h / 2).toFixed(2)]

/**
 * The shape of an eye, from shut to open. It first draws straight and tilts, as a line of light, and then parts. `x` runs from the middle
 * of the eye, `side` is the same towards the nose, y is down. Needs `roundBox`.
 *
 * @internal
 */
export const eyeShape = /* glsl */ `
float eyeTurn(float open){ return smoothstep(0.,.6,open); }
float eyePart(float open){ return smoothstep(.22,1.,open); }
float eyeMiddle(float x,float side,float open){ return mix(-.05+1.05*(1.-x*x/6.76),.4167*side,eyeTurn(open)); }
float eyeWide(float open){ return mix(2.5,3.,eyeTurn(open)); }
float eyeBand(vec2 p,float style){
  if(style>2.5) return 1e3;
  if(style>.5&&style<1.5) return min(min(length(p-vec2(-6.2,0.)),length(p-vec2(6.2,0.)))-6.3,roundBox(p,vec2(16.,1.3),1.3));
  return roundBox(p,vec2(${halfW},${halfH}),${halfH});
}
vec2 eyeGrid(vec2 p,float style){
  return style>1.5&&style<2.5?(floor(p/${eyePixel.toFixed(2)})+.5)*${eyePixel.toFixed(2)}:p;
}
`
