/**
 * What the pack reflects: a photo studio. White walls, big soft boxes, and two black flags, because metal only reads as metal with some
 * dark in it. It is worked out for every direction, once sharp and then blurred step by step, for sheets that are rougher and rougher.
 */
import { type Gpu, keep } from "./device.ts"
import { gather, roomShader, rough } from "./roomShader.ts"
import * as usage from "./usage.ts"

/** The room as light from every direction, as a cube. @internal */
export type Room = GPUTexture

/** Along one side of the cube. */
const size = 256
/** The last one is for the roughest sheet. @internal */
export const lastLevel = 5
/** From this level on every direction is looked at, because a rough sheet shows light from all of them. */
const gatherFrom = 3
/** So many are kept. A list has a look for each NFT. */
const most = 8

type Rgb = readonly [number, number, number]

interface Kit {
  readonly layout: GPUBindGroupLayout
  readonly pipelines: Readonly<Record<"draw" | "halve" | "rough" | "gather", GPUComputePipeline>>
  readonly rooms: Map<string, Room>
}

const makeKit = async ({ device }: Gpu): Promise<Kit> => {
  const visibility = usage.shader.compute
  const layout = device.createBindGroupLayout({
    entries: [
      { binding: 0, visibility, texture: { viewDimension: "cube" } },
      { binding: 1, visibility, sampler: {} },
      { binding: 2, visibility, storageTexture: { format: "rgba16float", viewDimension: "2d-array" } },
      { binding: 3, visibility, buffer: {} }
    ]
  })
  const module = device.createShaderModule({ label: "room", code: roomShader })
  const pipeline = (entryPoint: string) =>
    device.createComputePipelineAsync({
      layout: device.createPipelineLayout({ bindGroupLayouts: [layout] }),
      compute: { module, entryPoint }
    })
  const [draw, halve, roughen, gathering] = await Promise.all(["draw", "halve", rough, gather].map(pipeline))
  if (draw === undefined || halve === undefined || roughen === undefined || gathering === undefined) {
    throw new Error("The room has no shaders.")
  }

  return { layout, pipelines: { draw, halve, rough: roughen, gather: gathering }, rooms: new Map() }
}

const cube = ({ device }: Gpu, levels: number): GPUTexture =>
  device.createTexture({
    format: "rgba16float",
    size: [size, size, 6],
    mipLevelCount: levels,
    usage: usage.texture.storage | usage.texture.read | usage.texture.copySrc |
      usage.texture.copyDst
  })

const build = (gpu: Gpu, { layout, pipelines }: Kit, wall: Rgb, vivid: Rgb): Room => {
  const { device, samplers } = gpu
  const levels = Math.log2(size) + 1
  // Sharp, and smaller and smaller. It is only read to make a room, so one is enough for all of them.
  const sharp = keep(gpu, "sharp room", () => cube(gpu, levels))
  const room = cube(gpu, lastLevel + 1)
  const encoder = device.createCommandEncoder()
  const buffers: Array<GPUBuffer> = []
  const run = (
    pipeline: GPUComputePipeline,
    from: GPUTextureView,
    into: GPUTexture,
    level: number,
    roughness: number
  ) => {
    const buffer = device.createBuffer({ size: 32, usage: usage.buffer.uniform, mappedAtCreation: true })
    new Float32Array(buffer.getMappedRange()).set([...wall, roughness, ...vivid, size])
    buffer.unmap()
    buffers.push(buffer)
    const pass = encoder.beginComputePass()
    pass.setPipeline(pipeline)
    pass.setBindGroup(
      0,
      device.createBindGroup({
        layout,
        entries: [
          { binding: 0, resource: from },
          { binding: 1, resource: samplers.room },
          {
            binding: 2,
            resource: into.createView({ dimension: "2d-array", baseMipLevel: level, mipLevelCount: 1 })
          },
          { binding: 3, resource: { buffer } }
        ]
      })
    )
    const groups = Math.ceil((size >> level) / 8)
    pass.dispatchWorkgroups(groups, groups, 6)
    pass.end()
  }
  const all = sharp.createView({ dimension: "cube" })
  run(pipelines.draw, room.createView({ dimension: "cube" }), sharp, 0, 0)
  for (let level = 1; level < levels; level++) {
    run(
      pipelines.halve,
      sharp.createView({ dimension: "cube", baseMipLevel: level - 1, mipLevelCount: 1 }),
      sharp,
      level,
      0
    )
  }
  encoder.copyTextureToTexture({ texture: sharp }, { texture: room }, [size, size, 6])
  for (let level = 1; level <= lastLevel; level++) {
    run(
      level < gatherFrom ? pipelines.rough : pipelines.gather,
      all,
      room,
      level,
      1 - Math.sqrt(1 - level / lastLevel)
    )
  }
  device.queue.submit([encoder.finish()])
  for (const buffer of buffers) buffer.destroy()

  return room
}

/** Makes rooms. `wall` is their colour and `vivid` that of one of the lamps, both as light. @internal */
export type Rooms = (id: string, wall: Rgb, vivid: Rgb) => Room

/** @internal */
export const roomsOf = async (gpu: Gpu): Promise<Rooms> => {
  const kit = await keep(gpu, "rooms", () => makeKit(gpu))

  return (id, wall, vivid) => {
    const known = kit.rooms.get(id)
    if (known !== undefined) return known
    const room = build(gpu, kit, wall, vivid)
    kit.rooms.set(id, room)
    const [oldest] = kit.rooms.keys()
    // Whoever stands in it still can: it goes when nobody does.
    if (kit.rooms.size > most && oldest !== undefined) kit.rooms.delete(oldest)

    return room
  }
}
