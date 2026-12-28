/** Pictures on the graphics card, with smaller copies of themselves for when they are seen from further away. */
import { type Gpu, keep } from "./device.ts"
import * as usage from "./usage.ts"

const levelsOf = (width: number, height: number): number => 1 + Math.floor(Math.log2(Math.max(width, height)))

/** Draws one triangle over all of a target. `at` runs from 0 to 1, from the top left. @internal */
export const overAll = /* wgsl */ `
struct Over { @builtin(position) place: vec4f, @location(0) at: vec2f }
@vertex fn over(@builtin(vertex_index) i: u32) -> Over {
  let p = vec2f(f32((i << 1u) & 2u), f32(i & 2u));
  return Over(vec4f(p * vec2f(2., -2.) + vec2f(-1., 1.), 0., 1.), p);
}
`

const halve = /* wgsl */ `${overAll}
@group(0) @binding(0) var larger: texture_2d<f32>;
@group(0) @binding(1) var softly: sampler;
@fragment fn halve(in: Over) -> @location(0) vec4f { return textureSampleLevel(larger, softly, in.at, 0.); }
`

const halver = (gpu: Gpu, format: GPUTextureFormat): GPURenderPipeline =>
  keep(gpu, `halve ${format}`, () => {
    const module = gpu.device.createShaderModule({ code: halve })

    return gpu.device.createRenderPipeline({
      layout: "auto",
      vertex: { module },
      fragment: { module, targets: [{ format }] }
    })
  })

/** Fills in the smaller copies. @internal */
export const shrink = (gpu: Gpu, encoder: GPUCommandEncoder, texture: GPUTexture): void => {
  const pipeline = halver(gpu, texture.format)
  for (let level = 1; level < texture.mipLevelCount; level++) {
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: texture.createView({ baseMipLevel: level, mipLevelCount: 1 }),
        loadOp: "clear",
        storeOp: "store"
      }]
    })
    pass.setPipeline(pipeline)
    pass.setBindGroup(
      0,
      gpu.device.createBindGroup({
        layout: pipeline.getBindGroupLayout(0),
        entries: [
          { binding: 0, resource: texture.createView({ baseMipLevel: level - 1, mipLevelCount: 1 }) },
          { binding: 1, resource: gpu.samplers.room }
        ]
      })
    )
    pass.draw(3)
    pass.end()
  }
}

/** @internal */
export interface TextureOptions {
  /** Its colours are worked with as light, not as they are written. */
  readonly isColour?: boolean
  /** Its colours have their alpha in them. */
  readonly isPremultiplied?: boolean
}

/** @internal */
export const emptyTexture = (
  { device }: Gpu,
  format: GPUTextureFormat,
  width: number,
  height: number
): GPUTexture =>
  device.createTexture({
    format,
    size: [width, height],
    mipLevelCount: levelsOf(width, height),
    usage: usage.texture.read | usage.texture.copyDst | usage.texture.target
  })

const sizeOf = (source: HTMLCanvasElement | HTMLImageElement): readonly [number, number] =>
  source instanceof HTMLImageElement
    ? [source.naturalWidth || 1, source.naturalHeight || 1]
    : [source.width, source.height]

/** Something a shader can read. It gets on the graphics card when it is first needed there, and on the next one if that card is lost. @internal */
export interface Texture {
  readonly on: (gpu: Gpu) => GPUTexture
  readonly dispose: () => void
}

/** What is on a canvas, or a picture. The bottom of it is where v is 0. @internal */
export const textureOf = (
  source: HTMLCanvasElement | HTMLImageElement,
  { isColour = false, isPremultiplied = false }: TextureOptions = {}
): Texture & { readonly touch: () => void } => {
  let made: { readonly gpu: Gpu; readonly texture: GPUTexture } | null = null
  let isStale = true

  return {
    /** What is on the canvas has changed. */
    touch: () => {
      isStale = true
    },
    on: (gpu) => {
      if (made?.gpu === gpu && !isStale) return made.texture
      const { device } = gpu
      if (made?.gpu !== gpu) {
        made = { gpu, texture: emptyTexture(gpu, isColour ? "rgba8unorm-srgb" : "rgba8unorm", ...sizeOf(source)) }
      }
      const { texture } = made
      isStale = false
      device.queue.copyExternalImageToTexture(
        { source, flipY: true },
        { texture, premultipliedAlpha: isPremultiplied },
        [texture.width, texture.height]
      )
      const encoder = device.createCommandEncoder()
      shrink(gpu, encoder, texture)
      device.queue.submit([encoder.finish()])

      return texture
    },
    dispose: () => {
      made?.texture.destroy()
      made = null
    }
  }
}

/** One point of one colour, for a shader that has nothing to read there. @internal */
export const plainTexture = (...colour: readonly [number, number, number, number]): Texture => ({
  on: (gpu) =>
    keep(gpu, `plain ${colour.join()}`, () => {
      const texture = emptyTexture(gpu, "rgba8unorm", 1, 1)
      gpu.device.queue.writeTexture({ texture }, new Uint8Array(colour), {}, [1, 1])

      return texture
    }),
  dispose: () => undefined
})

/** Nothing at all. @internal */
export const none = plainTexture(0, 0, 0, 0)
