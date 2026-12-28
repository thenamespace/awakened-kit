/** What something on the graphics card is for. WebGPU fixes the numbers, and TypeScript's own types do not name them yet. */

/** @internal */
export const buffer = { copyDst: 8, index: 16, vertex: 32, uniform: 64 } as const
/** @internal */
export const texture = { copySrc: 1, copyDst: 2, read: 4, storage: 8, target: 16 } as const
/** The shaders that see it. @internal */
export const shader = { vertex: 1, fragment: 2, compute: 4 } as const

/**
 * Added to a texture that is thrown away with the picture it was for: a phone then never has to find room for it. Chrome 146 is the first
 * that knows it, and it means nothing elsewhere.
 *
 * @internal
 */
export const passing = (): number =>
  (globalThis as { readonly GPUTextureUsage?: { readonly TRANSIENT_ATTACHMENT?: number } }).GPUTextureUsage
    ?.TRANSIENT_ATTACHMENT ?? 0
