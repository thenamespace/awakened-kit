import * as THREE from "three"

/** @internal */
export const textureOf = (source: HTMLCanvasElement | HTMLImageElement, isColour: boolean): THREE.Texture => {
  const texture = new THREE.CanvasTexture(source as HTMLCanvasElement)
  texture.colorSpace = isColour ? THREE.SRGBColorSpace : THREE.NoColorSpace
  texture.anisotropy = 8

  return texture
}
