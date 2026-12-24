/** @internal */
export const common = /* glsl */ `
float hash(vec2 p){ p=fract(p*vec2(123.34,456.21)); p+=dot(p,p+45.32); return fract(p.x*p.y); }
float noise(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f);
  return mix(mix(hash(i),hash(i+vec2(1,0)),f.x),mix(hash(i+vec2(0,1)),hash(i+vec2(1,1)),f.x),f.y); }
float cloud(vec2 p){ return noise(p)*.5+noise(p*2.1+7.)*.3+noise(p*4.3+19.)*.2; }
// Noise around a circle: the last stretch blends into the first, so no line shows where they meet.
float around(float a,float n,float y){
  return mix(noise(vec2(a*n,y)),noise(vec2((a-6.28318)*n,y)),smoothstep(2.3,3.14159,a));
}
float roundBox(vec2 p,vec2 b,float r){ vec2 q=abs(p)-b+r; return min(max(q.x,q.y),0.)+length(max(q,0.))-r; }
vec3 spectral(float t){ return .5+.5*cos(6.28318*(t+vec3(0.,.33,.67))); }
float luma(vec3 c){ return dot(c,vec3(.299,.587,.114)); }
`

/** Hands the place on the sheet to the fragment shader. @internal */
export const flat =
  "varying vec2 vUv; void main(){ vUv=uv; gl_Position=projectionMatrix*modelViewMatrix*vec4(position,1.); }"
