/** A shape and the shader that paints it. */
import { type Gpu, keep } from "./device.ts"
import { Node } from "./node.ts"
import { type Shape, stride } from "./shape.ts"
import type { Texture } from "./texture.ts"
import { Block, type Uniforms } from "./uniforms.ts"
import * as usage from "./usage.ts"

/** How many are painted on top of each other for soft edges. @internal */
export const samples = 4
/** @internal */
export const depthFormat = "depth24plus"

/** Every shader starts with this. `frame` is the same for all of them. */
const head = /* wgsl */ `
diagnostic(off, derivative_uniformity);
struct Frame { view: mat4x4f, distance: f32, light: f32 }
@group(0) @binding(0) var<uniform> frame: Frame;
@group(0) @binding(1) var sheet: sampler;
@group(0) @binding(2) var inRoom: sampler;
@group(0) @binding(3) var room: texture_cube<f32>;
@group(0) @binding(4) var table: texture_2d<f32>;
struct Point { @location(0) position: vec3f, @location(1) normal: vec3f, @location(2) uv: vec2f }
struct Seen { @builtin(position) place: vec4f, @location(0) uv: vec2f, @location(1) at: vec3f, @location(2) normal: vec3f }
`

/** Puts a sheet where it is, and says where that was on it. @internal */
export const flat = /* wgsl */ `
@vertex fn place(p: Point) -> Seen {
  let at = u.world * vec4f(p.position, 1.);
  return Seen(frame.view * at, p.uv, at.xyz, u.turned * p.normal);
}
`

/** How a colour goes over what is there. */
const blends = {
  /** Its alpha says how much of it. */
  over: {
    color: { srcFactor: "src-alpha", dstFactor: "one-minus-src-alpha" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  },
  /** The colour has its alpha in it already. */
  premultiplied: {
    color: { srcFactor: "one", dstFactor: "one-minus-src-alpha" },
    alpha: { srcFactor: "one", dstFactor: "one-minus-src-alpha" }
  },
  /** Only adds light, also over the page. */
  light: {
    color: { srcFactor: "one", dstFactor: "one" },
    alpha: { srcFactor: "zero", dstFactor: "one" }
  }
} as const satisfies Record<string, GPUBlendState>

/** What a mesh is painted with. @internal */
export interface Paint {
  /** Two with the same name have the same code. */
  readonly name: string
  /** A vertex shader called `place`, and a fragment shader called `paint`. */
  readonly code: string
  readonly uniforms: Uniforms
  /** By the name the shader has for them. */
  readonly textures?: Readonly<Record<string, Texture>>
  readonly blend: keyof typeof blends
  /** What stands before it hides it. Without this it is always seen. */
  readonly hasDepth?: boolean
  /** The other side of it is not painted. */
  readonly side?: "front" | "back" | "both"
  /** Light that is off is not painted at all. */
  readonly isLit?: () => boolean
  /** Numbers for each of many: `vec4f` after `vec4f`, from location 3 on. */
  readonly many?: number
}

/** @internal */
export const frameLayout = (gpu: Gpu): GPUBindGroupLayout =>
  keep(gpu, "frame", () => {
    const visibility = usage.shader.vertex | usage.shader.fragment

    return gpu.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility, buffer: {} },
        { binding: 1, visibility, sampler: {} },
        { binding: 2, visibility, sampler: {} },
        { binding: 3, visibility, texture: { viewDimension: "cube" } },
        { binding: 4, visibility, texture: {} }
      ]
    })
  })

const ownLayout = (gpu: Gpu, textures: number): GPUBindGroupLayout =>
  keep(gpu, `own ${textures}`, () => {
    const visibility = usage.shader.vertex | usage.shader.fragment

    return gpu.device.createBindGroupLayout({
      entries: [
        { binding: 0, visibility, buffer: { hasDynamicOffset: true } },
        ...Array.from({ length: textures }, (_, i) => ({ binding: i + 1, visibility, texture: {} }))
      ]
    })
  })

/** Many of one shape, each with numbers of its own. @internal */
export interface Crowd {
  readonly numbers: Float32Array<ArrayBuffer>
  count: number
}

// The matrix of the mesh, and the one that turns what it faces.
const ownFrom = 16 + 12

/** @internal */
export class Mesh extends Node {
  shape: Shape
  readonly uniforms: Uniforms
  crowd: Crowd | null = null
  /** What is higher is painted later. */
  readonly order: number
  private readonly paint: Paint
  private readonly block: Block
  private readonly textures: Record<string, Texture>
  private group: { readonly reads: ReadonlyArray<GPUBuffer | GPUTexture>; readonly group: GPUBindGroup } | null = null
  private many: { readonly gpu: Gpu; readonly buffer: GPUBuffer } | null = null

  constructor(shape: Shape, paint: Paint, order: number) {
    super()
    this.shape = shape
    this.paint = paint
    this.order = order
    this.uniforms = paint.uniforms
    this.textures = { ...paint.textures }
    this.block = new Block(paint.uniforms, ownFrom)
  }

  /** How much it needs of the memory all meshes share, in numbers of four bytes. */
  get length(): number {
    return this.block.length
  }

  /** Has the shader read another texture. */
  show(name: string, texture: Texture): void {
    this.textures[name] = texture
  }

  /** Has its textures on the card, and its shader compiled where nobody waits for it. */
  async prepare(gpu: Gpu): Promise<void> {
    for (const texture of Object.values(this.textures)) texture.on(gpu)
    const { name } = this.paint
    const id = this.id(gpu)
    if (gpu.pipelines.has(id)) return
    const pending = keep(gpu, `compile ${name} ${id}`, () => gpu.device.createRenderPipelineAsync(this.describe(gpu)))
    gpu.pipelines.set(id, await pending)
  }

  write(into: Float32Array, offset: number): void {
    const { world } = this
    into.set(world, offset)
    // The sides of a box that is not stretched evenly face another way than its corners go.
    for (let column = 0; column < 3; column++) {
      const [x = 0, y = 0, z = 0] = world.subarray(column * 4, column * 4 + 3)
      const long = x * x + y * y + z * z || 1
      into.set([x / long, y / long, z / long], offset + 16 + column * 4)
    }
    this.block.write(into, offset)
  }

  draw(gpu: Gpu, pass: GPURenderPassEncoder, buffer: GPUBuffer, offset: number): void {
    const { crowd } = this
    if (crowd?.count === 0 || this.paint.isLit?.() === false) return
    pass.setPipeline(this.pipelineOn(gpu))
    pass.setBindGroup(1, this.groupOn(gpu, buffer), [offset])
    const { corners, points } = this.shape.on(gpu)
    pass.setVertexBuffer(0, points)
    pass.setIndexBuffer(corners, "uint16")
    if (crowd !== null) {
      if (this.many?.gpu !== gpu) {
        const buffer = gpu.device.createBuffer({
          size: crowd.numbers.byteLength,
          usage: usage.buffer.vertex | usage.buffer.copyDst
        })
        this.many = { gpu, buffer }
      }
      const each = (this.paint.many ?? 0) * 4
      gpu.device.queue.writeBuffer(this.many.buffer, 0, crowd.numbers, 0, crowd.count * each)
      pass.setVertexBuffer(1, this.many.buffer)
    }
    pass.drawIndexed(this.shape.corners.length, crowd?.count ?? 1)
  }

  dispose(): void {
    this.shape.dispose()
    this.many?.buffer.destroy()
    this.many = null
    this.group = null
  }

  private id({ format }: Gpu): string {
    const { blend, hasDepth = true, name, side = "front" } = this.paint

    return [name, blend, hasDepth, side, format].join()
  }

  private pipelineOn(gpu: Gpu): GPURenderPipeline {
    const id = this.id(gpu)
    const known = gpu.pipelines.get(id)
    if (known !== undefined) return known
    const made = gpu.device.createRenderPipeline(this.describe(gpu))
    gpu.pipelines.set(id, made)

    return made
  }

  private describe(gpu: Gpu): GPURenderPipelineDescriptor {
    const { blend, code, hasDepth = true, many = 0, name, side = "front" } = this.paint
    const { device, format } = gpu
    const names = Object.keys(this.textures)
    const module = keep(gpu, `module ${name}`, () =>
      device.createShaderModule({
        label: name,
        code: `${head}
struct Own { world: mat4x4f, turned: mat3x3f,
${this.block.members} }
@group(1) @binding(0) var<uniform> u: Own;
${names.map((texture, i) => `@group(1) @binding(${i + 1}) var ${texture}: texture_2d<f32>;`).join("\n")}
${code}`
      }))

    return {
      label: name,
      layout: device.createPipelineLayout({ bindGroupLayouts: [frameLayout(gpu), ownLayout(gpu, names.length)] }),
      vertex: {
        module,
        buffers: [
          {
            arrayStride: stride * 4,
            attributes: [
              { shaderLocation: 0, offset: 0, format: "float32x3" },
              { shaderLocation: 1, offset: 12, format: "float32x3" },
              { shaderLocation: 2, offset: 24, format: "float32x2" }
            ]
          },
          ...(many === 0 ? [] : [{
            arrayStride: many * 16,
            stepMode: "instance" as const,
            attributes: Array.from({ length: many }, (_, i) => ({
              shaderLocation: i + 3,
              offset: i * 16,
              format: "float32x4" as const
            }))
          }])
        ]
      },
      fragment: { module, targets: [{ format, blend: blends[blend] }] },
      primitive: { cullMode: side === "both" ? "none" : side === "front" ? "back" : "front" },
      depthStencil: {
        format: depthFormat,
        depthCompare: hasDepth ? "less-equal" : "always",
        depthWriteEnabled: hasDepth && blend === "over"
      },
      multisample: { count: samples }
    }
  }

  private groupOn(gpu: Gpu, buffer: GPUBuffer): GPUBindGroup {
    const textures = Object.values(this.textures).map((texture) => texture.on(gpu))
    const reads = [buffer, ...textures]
    if (this.group !== null && this.group.reads.every((one, i) => one === reads[i])) return this.group.group
    const group = gpu.device.createBindGroup({
      layout: ownLayout(gpu, textures.length),
      entries: [
        { binding: 0, resource: { buffer, size: this.length * 4 } },
        ...textures.map((texture, i) => ({ binding: i + 1, resource: texture.createView() }))
      ]
    })
    this.group = { reads, group }

    return group
  }
}
