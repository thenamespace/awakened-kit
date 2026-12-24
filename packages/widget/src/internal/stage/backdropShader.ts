import { common } from "./glsl.ts"

/** How many rings of light can be out at once. @internal */
export const pulseCount = 5

/** @internal */
export const backdropVertex =
  "varying vec2 vPos; void main(){ vec4 w=modelMatrix*vec4(position,1.); vPos=w.xy; gl_Position=projectionMatrix*viewMatrix*w; }"

/**
 * A field says how much light there is at a point, and a screen what it is made of. `night` is the field while it wakes and `day` once it
 * has.
 *
 * @internal
 */
export const backdropFragment = /* glsl */ `
precision highp float;
varying vec2 vPos;
uniform vec2 uFocus,uShadowAt,uShadowHalf;
uniform float uTime,uCharge,uNight,uDay,uFlash,uShadow,uShadowTurn,uUnit,uGather,uFlow,uDim,uReach,uHalo,uHorizon,uField,uScreen,uStrength;
uniform vec3 uFoil,uLight;
uniform float uPulses[${pulseCount}];
${common}
bool is(float a,float b){ return abs(a-b)<.5; }
float pulses(float r,float slow,float speed,float wide){
  float c=0.;
  for(int i=0;i<${pulseCount};i++){ float age=uPulses[i]; if(age<0.) continue;
    c+=exp(-age*slow)*exp(-pow((r-100.-age*speed)/wide,2.)); }
  return c;
}
float bolts(float r,float a,float beat){
  float bend=a+(noise(vec2(r*.022,beat*7.))-.5)*.5+(noise(vec2(r*.09,beat*3.))-.5)*.12;
  float w=abs(around(clamp(bend,-3.14159,3.14159),2.4,beat*1.7)-.5);
  return pow(smoothstep(.075,0.,w),2.);
}
// Smoke folds into itself, so its shape is bent by smoke.
float smoke(vec2 p,vec2 drift){
  float bend=cloud(p*.6+drift);
  return cloud(p+drift+vec2(bend,-bend)*2.6);
}
float sky(vec2 p){
  vec2 g=p/(17.*uUnit); vec2 i=floor(g); float h=hash(i);
  return step(.8,h)*exp(-dot(fract(g)-.5,fract(g)-.5)*mix(38.,9.,fract(h*31.)))*(.55+.45*sin(uTime*2.+h*90.));
}
float curtain(vec2 d,float t){
  return pow(noise(vec2(d.x*.014+noise(vec2(d.y*.004,t*.6))*2.4,t)),2.)*(.35+.65*noise(vec2(d.x*.07,d.y*.006)));
}
float night(vec2 at,float r,float a){
  vec2 d=(at-uFocus)/uUnit;
  if(uField<.5) return pow(.62*around(a,7.,r*.0045-uFlow)+.38*around(a,15.,r*.006-uFlow*1.4),3.)*3.2;
  if(is(uField,1.)) return pow(.5+.5*sin(r*.052-uFlow*7.),4.)*1.35;
  if(is(uField,2.)) return .75*exp(-r/420.);
  if(is(uField,3.)) return curtain(d,uFlow*.8)*3.4;
  if(is(uField,4.)) return smoothstep(.34,.86,smoke(d*.0062,vec2(uFlow*.2,-uFlow*.45)))*1.5;
  if(is(uField,5.)) return bolts(r,a,floor(uTime*9.))*2.6;
  if(is(uField,6.)) return sky(at)*3.;
  return 0.;
}
float day(vec2 at,float r,float a){
  vec2 d=(at-uFocus)/uUnit;
  if(uField<.5) return .5+.5*cos(a*12.+uTime*.1);
  if(is(uField,1.)) return .5+.5*cos(r*.075-uTime*.9);
  if(is(uField,2.)) return .6;
  if(is(uField,3.)) return min(1.,curtain(d,uTime*.12)*3.);
  if(is(uField,4.)) return smoothstep(.25,.75,smoke(d*.0068,vec2(uTime*.05,-uTime*.08)))*1.2;
  if(is(uField,5.)) return .15+.85*bolts(r,a,floor(uTime*5.));
  if(is(uField,6.)) return min(1.4,sky(at)*2.4);
  return 0.;
}
/* How far a point of the screen reaches, in each of its shapes. */
float mark(vec2 d){
  vec2 q=abs(d);
  if(is(uScreen,1.)) return max(q.x,q.y)*1.1;
  if(is(uScreen,2.)) return q.y*1.4;
  if(is(uScreen,3.)) return min(max(q.x*.92,q.y*2.9),max(q.y*.92,q.x*2.9));
  return length(d);
}
vec2 middleOf(vec2 g,vec2 p,float cell){ vec2 at=(floor(g)+.5)*cell; return is(uScreen,2.)?vec2(p.x,at.y):at; }
// Lamps, close together, lit by whatever is inside the card.
vec4 lamps(vec2 p){
  float cell=(uScreen<.5?6.5:is(uScreen,1.)?9.:is(uScreen,2.)?6.:11.)*uUnit;
  bool isSmooth=uScreen>3.5;
  vec2 at=isSmooth?p:middleOf(p/cell,p,cell);
  float r=length(at-uFocus)/uUnit,a=atan(at.y-uFocus.y,at.x-uFocus.x);
  float g=max(0.,uGather);
  float c=night(at,r,a)*uCharge*(.35+.6*uCharge)*smoothstep(mix(90.,40.,g),mix(230.,130.,g),r)*smoothstep(800.,300.,r);
  // Drawn in, it leaves the edges of the page and thickens around the card.
  c*=mix(1.,.56+1.5*smoothstep(640.,170.,r),g);
  c+=pulses(r,1.9,470.,38.)*.95;
  c+=exp(-pow(r/(170.+60.*uCharge),2.))*uCharge*uCharge*(.8+.6*g);
  c*=uStrength;
  float lit=clamp(c/(1.+c*.35),0.,1.);
  float size=cell*.52*pow(lit,.45);
  float cover=isSmooth?lit*.85+(hash(gl_FragCoord.xy)-.5)/90.*step(.01,lit)
    :(1.-smoothstep(size-.6,size+.6,mark(p-at)))*step(.012,lit);
  // Each part of the page is mostly one of the two colours: half of each is a grey. They keep their colour at full strength, so the eyes
  // stay the whitest thing there is.
  vec3 hue=mix(mix(uFoil,uLight,.15+.85*smoothstep(.25,.68,noise((at-uFocus)/uUnit*.0055+vec2(3.7,uTime*.12)))),vec3(1.),pow(lit,3.)*.2);
  return vec4(hue*(.35+.6*lit),1.)*cover;
}
// A printer's screen, thinning out into the page.
vec4 halo(vec2 p){
  float cell=(is(uScreen,3.)?12.:9.)*uUnit;
  bool isSmooth=uScreen>3.5;
  // Dots stand on the diagonal, as they do in print.
  mat2 m=uScreen<.5?mat2(.7071,.7071,-.7071,.7071):mat2(1.);
  vec2 g=m*p/cell; vec2 at=isSmooth?p:is(uScreen,2.)?vec2(p.x,(floor(g.y)+.5)*cell):(floor(g)+.5)*cell*m;
  vec2 d=at-uFocus; float r=length(d*vec2(1.,.86))/uUnit,a=atan(d.y,d.x);
  float burst=day(at,r,a);
  // It rises like a sun: full over the card, gone by the words under it.
  float up=mix(1.,smoothstep(-150.,95.,at.y/uUnit),uHorizon);
  float tone=(smoothstep(430.,120.,r)*(.22+.44*burst)+pulses(r,2.4,560.,50.)*.7)*up*uStrength;
  float size=.62*sqrt(clamp(tone,0.,1.)*uHalo);
  vec2 q=fract(g)-.5; if(is(uScreen,2.)) q.x=0.;
  float cover=isSmooth?clamp(tone*uHalo*1.5,0.,.94)+(hash(gl_FragCoord.xy)-.5)/90.*step(.01,tone*uHalo)
    :(1.-smoothstep(size-.08,size+.08,mark(q)))*step(.004,tone*uHalo);
  return vec4(mix(uFoil,uLight,.35+.65*min(1.,burst)),1.)*cover;
}
void main(){
  float r=length(vPos-uFocus);
  float ring=uDay*uReach;
  float isDay=uDay>=1.?1.:1.-smoothstep(ring-2.,ring+2.,r);
  // Premultiplied: alpha is how much of the page is covered.
  float dark=mix(uNight*.55,.6*uHalo,isDay);
  dark=1.-(1.-dark)*(1.-uDim);
  vec4 col=vec4(vec3(.008,.008,.012)*dark,dark);
  vec2 s=vPos-uShadowAt; s.x/=max(.12,uShadowTurn);
  float far=roundBox(s-vec2(0.,-26.)*uUnit,uShadowHalf*.96,20.);
  float shade=(1.-smoothstep(-50.*uUnit,64.*uUnit,far))*.6*uShadow*uHalo;
  vec4 lights=vec4(0.);
  if(uField<6.5){
    if(uNight>0.&&isDay<1.) lights=lamps(vPos)*uNight*(1.-isDay);
    if(isDay>0.) lights=mix(lights,halo(vPos)*(1.-uDim),isDay);
  }
  col=lights+col*(1.-lights.a);
  col=vec4(col.rgb*(1.-shade),1.-(1.-col.a)*(1.-shade));
  float edge=uDay>0.&&uDay<1.?exp(-pow((r-ring)/(30.*uUnit),2.))*(1.-uDay):0.;
  float white=clamp(edge+uFlash*exp(-pow(r/((230.+uFlash*230.)*uUnit),2.)),0.,1.);
  gl_FragColor=mix(col,vec4(1.),white);
}`
