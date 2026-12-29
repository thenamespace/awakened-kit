/**
 * The shape of the sheet: ribbed seals, soft gathers running out of them, and what is pressed out of it. The graphics card works it out,
 * first how high every point is and then which way it faces.
 */
import { type Gpu, keep } from "../../gpu/device.ts"
import { emptyTexture, overAll, shrink, type Texture, textureOf } from "../../gpu/texture.ts"
import * as usage from "../../gpu/usage.ts"
import { makeCanvas } from "../../look/canvas.ts"
import type { Look } from "../../look/look.ts"
import { printRelief } from "../../print/pack.ts"

const width = 512
const height = 768

const gathers = Array.from({ length: 15 }, (_, i) => {
  const r = Math.abs(Math.sin(i * 91.7) * 43758.5) % 1
  const q = Math.abs(Math.sin(i * 37.1) * 9631.2) % 1

  return {
    x: (Math.floor(i / 2) + 0.2 + r * 0.6) / 8,
    isTop: i % 2 === 0,
    reach: 0.2 + q * 0.2,
    width: 0.026 + r * 0.02,
    depth: 1.1 + q * 1.3
  }
})

const shader = /* wgsl */ `${overAll}
struct Sheet { wrinkles: f32, emboss: f32 }
@group(0) @binding(0) var<uniform> on: Sheet;
@group(0) @binding(1) var before: texture_2d<f32>;
const SEAL = .074;
// Where it begins and which end it comes from, how far it reaches, how wide it is, and how deep.
const GATHERS = array<array<f32, 5>, ${gathers.length}>(
${
  gathers.map((one) =>
    `array<f32, 5>(${
      [one.x, one.isTop ? 1 : 0, one.reach, one.width, one.depth].map((value) => value.toFixed(6)).join(", ")
    })`
  ).join(",\n")
});
// Its places are those of a picture, from the top left. The texture has the bottom first.
fn pressed(at: vec2i) -> f32 {
  let p = clamp(at, vec2i(0), vec2i(${width - 1}, ${height - 1}));
  return textureLoad(before, vec2i(p.x, ${height - 1} - p.y), 0).r;
}
@fragment fn rise(in: Over) -> @location(0) vec4f {
  let at = vec2i(i32(in.place.x), ${height - 1} - i32(in.place.y));
  let u = f32(at.x) / ${width}.;
  let v = f32(at.y) / ${height}.;
  let inSeal = max(1. - smoothstep(SEAL, SEAL + .006, v), smoothstep(1. - SEAL - .006, 1. - SEAL, v));
  let rib = .8 * cos(min(v, 1. - v) / SEAL * 6. * 6.28318);
  var h = 0.;
  for (var i = 0; i < ${gathers.length}; i++) {
    let one = GATHERS[i];
    let along = select(1. - v, v, one[1] > .5) - SEAL;
    if (along < 0. || along > one[2]) { continue; }
    let d = (u - one[0]) / (one[3] * (1. + along * 3.));
    h += exp(-d * d) * one[4] * smoothstep(0., .1, along) * (1. - smoothstep(.04, one[2], along));
  }
  // Softened a little: a sheet cannot bend at a sharp edge.
  let soft = (pressed(at) * 2. + pressed(at - vec2i(1, 0)) + pressed(at + vec2i(1, 0)) + pressed(at - vec2i(0, 1))
    + pressed(at + vec2i(0, 1))) / 6.;
  return vec4f(mix(h * on.wrinkles, rib, inSeal) + soft * on.emboss * 1.7, 0., 0., 1.);
}
@fragment fn face(in: Over) -> @location(0) vec4f {
  let at = vec2i(i32(in.place.x), ${height - 1} - i32(in.place.y));
  let x = pressed(at - vec2i(1, 0)) - pressed(at + vec2i(1, 0));
  let y = pressed(at + vec2i(0, 1)) - pressed(at - vec2i(0, 1));
  return vec4f(normalize(vec3f(x * 2.3, y * 2.3, 1.)) * .5 + .5, 1.);
}`

const kitOf = (gpu: Gpu) =>
  keep(gpu, "relief", () => {
    const { device } = gpu
    const module = device.createShaderModule({ label: "relief", code: shader })
    const layout = device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility: usage.shader.fragment, buffer: {} },
        { binding: 1, visibility: usage.shader.fragment, texture: { sampleType: "unfilterable-float" } }
      ]
    })
    const pipeline = (entryPoint: string, format: GPUTextureFormat) =>
      device.createRenderPipeline({
        layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
        vertex: { module },
        fragment: { module, entryPoint, targets: [{ format }] }
      })

    return {
      layout,
      rise: pipeline("rise", "r32float"),
      face: pipeline("face", "rgba16float"),
      heights: device.createTexture({
        format: "r32float",
        size: [width, height],
        usage: usage.texture.read | usage.texture.target
      })
    }
  })

/** Which way every point of the sheet faces, as a normal map has it. @internal */
export const createRelief = (): Texture & { readonly press: (look: Look) => void } => {
  const { canvas, context } = makeCanvas(width, height)
  const art = textureOf(canvas)
  let made: { readonly gpu: Gpu; readonly texture: GPUTexture } | null = null
  let sheet = [0, 0]
  let isStale = true

  return {
    /** Folds and presses the sheet of a look. */
    press: (look) => {
      const { emboss, wrinkles } = look.appearance.material
      const isPressed = printRelief(context, look)
      if (isPressed) art.touch()
      const next = [wrinkles, isPressed ? emboss : 0]
      isStale ||= isPressed || next.join() !== sheet.join()
      sheet = next
    },
    on: (gpu) => {
      if (made?.gpu === gpu && !isStale) return made.texture
      if (made?.gpu !== gpu) made = { gpu, texture: emptyTexture(gpu, "rgba16float", width, height) }
      isStale = false
      const { texture } = made
      const { device } = gpu
      const { face, heights, layout, rise } = kitOf(gpu)
      const on = device.createBuffer({ size: 16, usage: usage.buffer.uniform | usage.buffer.copyDst })
      device.queue.writeBuffer(on, 0, new Float32Array(sheet))
      const from = art.on(gpu)
      const encoder = device.createCommandEncoder()
      const run = (pipeline: GPURenderPipeline, before: GPUTexture, into: GPUTexture) => {
        const pass = encoder.beginRenderPass({
          colorAttachments: [{ view: into.createView({ mipLevelCount: 1 }), loadOp: "clear", storeOp: "store" }]
        })
        pass.setPipeline(pipeline)
        pass.setBindGroup(
          0,
          device.createBindGroup({
            layout,
            entries: [{ binding: 0, resource: { buffer: on } }, { binding: 1, resource: before.createView() }]
          })
        )
        pass.draw(3)
        pass.end()
      }
      run(rise, from, heights)
      run(face, heights, texture)
      shrink(gpu, encoder, texture)
      device.queue.submit([encoder.finish()])
      on.destroy()

      return texture
    },
    dispose: () => {
      art.dispose()
      made?.texture.destroy()
      made = null
    }
  }
}
