/** The materials: how a printed sheet takes the light. */
import * as THREE from "three"

import type * as Material from "../../Material.ts"
import { hexOf, lchOf } from "../look/colour.ts"
import type { Look } from "../look/look.ts"

interface Kind {
  readonly metal: number
  readonly rough: number
  /** Clear lacquer on top, and how rough that is. */
  readonly coat: number
  readonly coatRough: number
  /** Light through the ink, so the colour holds where the sheet reflects dark. */
  readonly glow: number
  /** How deep the folds look. */
  readonly folds: number
  readonly holo?: number
  readonly glitter?: number
  readonly iridescence?: number
  readonly anisotropy?: number
  readonly sheen?: number
}

const kinds: Readonly<Record<Material.Name, Kind>> = {
  foil: { metal: 0.75, rough: 0.3, coat: 0.6, coatRough: 0.2, glow: 0.3, folds: 0.42 },
  chrome: { metal: 1, rough: 0.07, coat: 1, coatRough: 0.03, glow: 0.12, folds: 0.4 },
  holographic: { metal: 0.85, rough: 0.24, coat: 0.7, coatRough: 0.12, glow: 0.22, folds: 0.42, holo: 1 },
  pearl: { metal: 0.25, rough: 0.36, coat: 1, coatRough: 0.12, glow: 0.24, folds: 0.36, iridescence: 0.7 },
  brushed: { metal: 0.95, rough: 0.4, coat: 0.15, coatRough: 0.4, glow: 0.2, folds: 0.3, anisotropy: 0.95 },
  glitter: { metal: 0.7, rough: 0.42, coat: 0.5, coatRough: 0.2, glow: 0.3, folds: 0.38, glitter: 1 },
  gloss: { metal: 0, rough: 0.34, coat: 1, coatRough: 0.03, glow: 0.24, folds: 0.4 },
  satin: { metal: 0.35, rough: 0.52, coat: 0.25, coatRough: 0.45, glow: 0.26, folds: 0.36 },
  matte: { metal: 0, rough: 0.86, coat: 0, coatRough: 1, glow: 0.2, folds: 0.34 },
  paper: { metal: 0, rough: 1, coat: 0, coatRough: 1, glow: 0.18, folds: 0.24 },
  velvet: { metal: 0, rough: 1, coat: 0, coatRough: 1, glow: 0.12, folds: 0.26, sheen: 1 },
  glow: { metal: 0.25, rough: 0.4, coat: 0.6, coatRough: 0.2, glow: 0.95, folds: 0.36 }
}

const shine = /* glsl */ `
#include <emissivemap_fragment>
{
  // Dark ink stays dark, so eyes and text can be read.
  float rich=clamp(metalnessFactor*1.4,0.,1.)*mix(.14,1.,smoothstep(.01,.2,dot(diffuseColor.rgb,vec3(.3,.59,.11))));
  vec3 seen=normalize(vViewPosition);
  float swing=dot(normal.xy,vec2(1.5,1.1))+dot(seen.xy,vec2(1.6,1.1));
  float across=dot(vMapUv,vec2(1.1,.8));
  vec3 bow=.5+.5*cos(6.28318*(across*1.2+swing*.8+vec3(0.,.33,.67)));
  float band=pow(.5+.5*cos(6.28318*(across*.8+swing*.55)),2.);
  totalEmissiveRadiance+=uHolo*rich*bow*(.1+.5*band)*uLevel;
  vec2 cell=floor(vMapUv*vec2(170.,255.));
  vec2 q=fract(cell*vec2(.1234,.4562)); q+=dot(q,q+45.32); float h=fract(q.x*q.y*91.7);
  float twinkle=pow(.5+.5*cos(h*97.+swing*(9.+h*16.)),14.)*step(.5,fract(h*7.3));
  totalEmissiveRadiance+=uGlitter*rich*twinkle*mix(vec3(1.),bow,.5)*1.7*uLevel;
}`

/** @internal */
export interface Surface {
  readonly material: THREE.MeshPhysicalMaterial
  /** `metalness` scales how metallic the kind is, for the card's back, which is printed board. */
  readonly set: (look: Look, options?: { readonly metalness?: number; readonly mask?: THREE.Texture | null }) => void
  /** Light through the ink: 1 in the studio, 0 in the dark. */
  readonly setLight: (level: number) => void
}

/** @internal */
export const createSurface = (map: THREE.Texture, normalMap: THREE.Texture | null): Surface => {
  const uniforms = { uHolo: { value: 0 }, uGlitter: { value: 0 }, uLevel: { value: 1 } }
  let glow = 0.3
  const material = new THREE.MeshPhysicalMaterial({
    map,
    normalMap,
    emissive: 0xffffff,
    emissiveMap: map,
    side: THREE.FrontSide,
    transparent: true
  })
  material.onBeforeCompile = (shader) => {
    Object.assign(shader.uniforms, uniforms)
    shader.fragmentShader = `uniform float uHolo,uGlitter,uLevel;\n${
      shader.fragmentShader.replace("#include <emissivemap_fragment>", shine)
    }`
  }

  return {
    material,
    set: ({ appearance: { material: { shine: polish, type } }, palette }, { mask = null, metalness = 1 } = {}) => {
      const kind = kinds[type] ?? kinds.foil
      glow = kind.glow
      const rough = polish === null ? kind.rough : 0.95 - 0.92 * polish
      // With a mask, both are in it.
      material.metalness = mask === null ? kind.metal * metalness : 1
      material.roughness = mask === null ? rough : 1
      material.metalnessMap = mask
      material.roughnessMap = mask
      material.clearcoat = kind.coat
      material.clearcoatMap = mask
      material.clearcoatRoughness = polish === null ? kind.coatRough : Math.min(kind.coatRough, rough)
      material.emissiveIntensity = glow
      material.normalScale.setScalar(kind.folds)
      material.iridescence = kind.iridescence ?? 0
      material.iridescenceIOR = 1.5
      material.iridescenceThicknessMaximum = 390
      material.anisotropy = kind.anisotropy ?? 0
      material.anisotropyRotation = 0
      material.sheen = kind.sheen ?? 0
      material.sheenRoughness = 0.34
      material.sheenColor.set(hexOf({ ...lchOf(palette.foil), l: 0.86 }))
      uniforms.uHolo.value = kind.holo ?? 0
      uniforms.uGlitter.value = kind.glitter ?? 0
      material.needsUpdate = true
    },
    setLight: (level) => {
      material.emissiveIntensity = glow * level
      uniforms.uLevel.value = level
    }
  }
}

/** The mask of a look, as three.js reads it: coat in red, roughness in green, metal in blue. @internal */
export const maskPixels = (mask: CanvasRenderingContext2D, { appearance: { material } }: Look): void => {
  const { height, width } = mask.canvas
  const kind = kinds[material.type] ?? kinds.foil
  const rough = material.shine === null ? kind.rough : 0.95 - 0.92 * material.shine
  const image = mask.getImageData(0, 0, width, height)
  for (let i = 0; i < image.data.length; i += 4) {
    const on = (image.data[i] ?? 0) / 255
    image.data[i] = on * 255
    image.data[i + 1] = (0.88 + (rough - 0.88) * on) * 255
    image.data[i + 2] = kind.metal * on * 255
    image.data[i + 3] = 255
  }
  mask.putImageData(image, 0, 0)
}
