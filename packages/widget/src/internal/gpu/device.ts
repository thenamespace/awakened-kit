/** The graphics card, asked for once and shared by everything the widget draws, so a shader that one picture needed is there for the next. */

/** What every texture is read with. @internal */
export interface Samplers {
  /** Sharp at a slant too, and never past the edge. */
  readonly sheet: GPUSampler
  readonly room: GPUSampler
}

/** @internal */
export interface Gpu {
  readonly device: GPUDevice
  /** The one a canvas takes without a copy. */
  readonly format: GPUTextureFormat
  readonly samplers: Samplers
  /** Compiled once for the whole page. */
  readonly pipelines: Map<string, GPURenderPipeline>
  /** What is made once for this device, such as the table of a shader. */
  readonly kept: Map<string, unknown>
  /** Happens when the browser takes the card back, as a phone can with a page nobody looks at. */
  readonly lost: Promise<unknown>
}

let shared: Promise<Gpu> | null = null

const start = async (): Promise<Gpu> => {
  const adapter = await navigator.gpu?.requestAdapter({ powerPreference: "high-performance" })
  if (adapter == null) throw new Error("This browser has no WebGPU, or it is turned off.")
  const device = await adapter.requestDevice()
  // Whoever draws next asks for a new one.
  const lost = device.lost.then(() => {
    shared = null
  })
  const smooth = { magFilter: "linear", minFilter: "linear", mipmapFilter: "linear" } as const

  return {
    device,
    format: navigator.gpu.getPreferredCanvasFormat(),
    samplers: {
      sheet: device.createSampler({ ...smooth, maxAnisotropy: 8 }),
      room: device.createSampler(smooth)
    },
    pipelines: new Map(),
    kept: new Map(),
    lost
  }
}

/** Fails in a browser that cannot do it. @internal */
export const gpuOf = (): Promise<Gpu> => {
  shared ??= start().catch((error: unknown) => {
    shared = null
    throw error
  })

  return shared
}

/** Makes something the first time it is asked for. @internal */
export const keep = <A>({ kept }: Gpu, id: string, make: () => A): A => {
  if (!kept.has(id)) kept.set(id, make())

  return kept.get(id) as A
}
