/** Paints a scene on a canvas. */
import type { Camera } from "./camera.ts"
import type { Gpu } from "./device.ts"
import { depthFormat, frameLayout, Mesh, samples } from "./mesh.ts"
import type { Node } from "./node.ts"
import { reflectanceTable } from "./reflectance.ts"
import type { Room } from "./room.ts"
import * as usage from "./usage.ts"

/** @internal */
export class Painter {
  readonly canvas: HTMLCanvasElement
  /** How bright the room is that everything shows in itself. */
  light = 1
  private readonly gpu: Gpu
  private readonly context: GPUCanvasContext
  private readonly frame: GPUBuffer
  private room: Room | null = null
  private group: GPUBindGroup | null = null
  private targets: { readonly colour: GPUTexture; readonly depth: GPUTexture } | null = null
  private owns: { readonly buffer: GPUBuffer; readonly numbers: Float32Array<ArrayBuffer> } | null = null

  constructor(gpu: Gpu, canvas: HTMLCanvasElement) {
    // TypeScript does not know this kind of context yet.
    const context = canvas.getContext("webgpu") as GPUCanvasContext | null
    if (context === null) throw new Error("The canvas is used for something else.")
    this.gpu = gpu
    this.canvas = canvas
    this.context = context
    context.configure({ device: gpu.device, format: gpu.format, alphaMode: "premultiplied" })
    this.frame = gpu.device.createBuffer({ size: 80, usage: usage.buffer.uniform | usage.buffer.copyDst })
  }

  setRoom(room: Room): void {
    if (room === this.room) return
    this.room = room
    this.group = null
  }

  resize(width: number, height: number): void {
    this.canvas.width = Math.max(1, Math.round(width))
    this.canvas.height = Math.max(1, Math.round(height))
  }

  /** Has everything a scene needs on the card, seen or not. The page goes on while the shaders compile. */
  async prepare(scene: Node): Promise<void> {
    const all = (node: Node): ReadonlyArray<Mesh> => [
      ...(node instanceof Mesh ? [node] : []),
      ...node.children.flatMap(all)
    ]
    await Promise.all(all(scene).map((mesh) => mesh.prepare(this.gpu)))
  }

  /** Paints nothing until there is a room to stand in. */
  paint(scene: Node, { distance, view }: Camera): void {
    const { gpu: { device } } = this
    scene.place()
    const meshes = [...scene.seen()].filter((node) => node instanceof Mesh).sort((a, b) => a.order - b.order)
    const group = this.groupNow()
    if (group === null) return
    device.queue.writeBuffer(this.frame, 0, new Float32Array([...view, distance, this.light, 0, 0]))
    // Each mesh starts where the card can read from.
    const step = device.limits.minUniformBufferOffsetAlignment / 4
    const starts: Array<number> = []
    let length = 0
    for (const mesh of meshes) {
      starts.push(length)
      length += Math.ceil(mesh.length / step) * step
    }
    const { buffer, numbers } = this.ownsFor(length)
    for (const [i, mesh] of meshes.entries()) mesh.write(numbers, starts[i] ?? 0)
    device.queue.writeBuffer(buffer, 0, numbers, 0, length)

    const { colour, depth } = this.targetsNow()
    const encoder = device.createCommandEncoder()
    const pass = encoder.beginRenderPass({
      colorAttachments: [{
        view: colour.createView(),
        resolveTarget: this.context.getCurrentTexture().createView(),
        clearValue: [0, 0, 0, 0],
        loadOp: "clear",
        storeOp: "discard"
      }],
      depthStencilAttachment: {
        view: depth.createView(),
        depthClearValue: 1,
        depthLoadOp: "clear",
        depthStoreOp: "discard"
      }
    })
    pass.setBindGroup(0, group)
    for (const [i, mesh] of meshes.entries()) mesh.draw(this.gpu, pass, buffer, (starts[i] ?? 0) * 4)
    pass.end()
    device.queue.submit([encoder.finish()])
  }

  /** Answers once the graphics card has done all it was asked to, or is gone and never will. */
  async done(): Promise<void> {
    await Promise.race([this.gpu.device.queue.onSubmittedWorkDone(), this.gpu.lost])
  }

  dispose(): void {
    this.context.unconfigure()
    this.frame.destroy()
    this.owns?.buffer.destroy()
    this.targets?.colour.destroy()
    this.targets?.depth.destroy()
  }

  private ownsFor(length: number): NonNullable<Painter["owns"]> {
    if (this.owns !== null && this.owns.numbers.length >= length) return this.owns
    this.owns?.buffer.destroy()
    const numbers = new Float32Array(length)
    const buffer = this.gpu.device.createBuffer({
      size: numbers.byteLength,
      usage: usage.buffer.uniform | usage.buffer.copyDst
    })
    this.owns = { buffer, numbers }

    return this.owns
  }

  private targetsNow(): NonNullable<Painter["targets"]> {
    const { canvas: { height, width }, gpu: { device, format }, targets } = this
    if (targets !== null && targets.colour.width === width && targets.colour.height === height) return targets
    targets?.colour.destroy()
    targets?.depth.destroy()
    const make = (what: GPUTextureFormat) =>
      device.createTexture({
        format: what,
        size: [width, height],
        sampleCount: samples,
        usage: usage.texture.target | usage.passing()
      })
    this.targets = { colour: make(format), depth: make(depthFormat) }

    return this.targets
  }

  private groupNow(): GPUBindGroup | null {
    const { frame, gpu, room } = this
    if (room === null) return null
    this.group ??= gpu.device.createBindGroup({
      layout: frameLayout(gpu),
      entries: [
        { binding: 0, resource: { buffer: frame } },
        { binding: 1, resource: gpu.samplers.sheet },
        { binding: 2, resource: gpu.samplers.room },
        { binding: 3, resource: room.createView({ dimension: "cube" }) },
        { binding: 4, resource: reflectanceTable(gpu).createView() }
      ]
    })

    return this.group
  }
}
