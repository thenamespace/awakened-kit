/** The ice as a few flat sides: which way each looks, and how far from the middle it is. A ray through that is quick to follow, for the graphics card and for the flat picture. A unit is half of the block's height. */

/** @internal */
export type Vec = readonly [x: number, y: number, z: number]
/** @internal */
export type Side = readonly [x: number, y: number, z: number, far: number]
/** @internal */
export type Hull = ReadonlyArray<Side>

/** Half of the block, across, up and deep. @internal */
export const block = { w: 0.86, h: 1, d: 0.56 } as const
/** Half of the picture in the block, and in the crystal. @internal */
export const half = { block: 0.65, gem: 0.8 } as const
/** The table of the crystal, which the picture is seen through, and the smaller one behind it. @internal */
export const table = { front: 0.4, back: 0.34, half: 0.68 } as const
/** Half of the crystal. @internal */
export const gemHalf = 0.97

const sideOf = ([x, y, z, far]: Side): Side => {
  const long = Math.hypot(x, y, z)

  return [x / long, y / long, z / long, far]
}

/** A piece of a glacier: a block with its corners worn off. */
const worn = ([
  [0.05, 0.03, 1, 0.56],
  [-0.04, -0.02, -1, 0.56],
  [1, 0.05, 0.06, 0.86],
  [-1, 0.08, 0.04, 0.84],
  [0.12, 1, 0.05, 1],
  [-0.28, 1, -0.05, 1.02],
  [0.02, -1, 0, 1.02],
  [0.7, 0.72, 0.22, 1.17],
  [-0.75, 0.62, 0.3, 1.2],
  [0.72, -0.5, 0.42, 1.13],
  [-0.66, -0.6, 0.45, 1.17],
  [0.62, 0.15, 0.78, 0.93],
  [-0.55, 0.12, 0.84, 0.9],
  [0.1, 0.62, 0.78, 1.05],
  [-0.12, -0.55, 0.83, 1],
  [0.6, 0.2, -0.78, 0.92],
  [-0.6, -0.1, -0.78, 0.9],
  [0.4, 0.55, 0.72, 1.12],
  [-0.45, 0.5, 0.74, 1.1]
] as const).map(sideOf)

/** The same, broken off somewhere: a slant at the top and hard sides. */
const broken = ([
  [0.05, 0.03, 1, 0.56],
  [-0.04, -0.02, -1, 0.56],
  [1, -0.1, 0.1, 0.86],
  [-1, 0.16, 0.08, 0.86],
  [0.34, 1, 0.1, 1.03],
  [-0.55, 1, -0.1, 1.02],
  [0.02, -1, 0, 1.02],
  [0.86, 0.5, 0.2, 1.08],
  [-0.9, 0.42, 0.34, 1.05],
  [0.78, -0.62, 0.3, 1.12],
  [-0.62, -0.74, 0.38, 1.13],
  [0.7, 0.34, 0.66, 0.96],
  [-0.62, -0.2, 0.78, 0.9],
  [-0.24, 0.72, 0.66, 1.04],
  [0.3, -0.62, 0.74, 1.01],
  [0.7, -0.2, -0.7, 0.9],
  [-0.66, 0.25, -0.72, 0.92]
] as const).map(sideOf)

/** The steps of an emerald cut from the table down: how far out each edge is, and how deep. */
const steps = [[0.71, table.front], [0.84, 0.28], [gemHalf, 0.07], [gemHalf, -0.05], [table.half, -table.back]] as const
/** How much of each corner is cut off. */
const cut = 0.34
const slant = Math.SQRT1_2

const gem: Hull = [
  [0, 0, 1, table.front],
  [0, 0, -1, table.back],
  ...([[1, 0], [-1, 0], [0, 1], [0, -1], [slant, slant], [-slant, slant], [slant, -slant], [-slant, -slant]] as const)
    .flatMap(([x, y]) =>
      steps.slice(1).map(([nextOut, nextDeep], i): Side => {
        const [out, deep] = steps[i] ?? steps[0]
        const long = Math.hypot(deep - nextDeep, nextOut - out)
        const [across, along] = [(deep - nextDeep) / long, (nextOut - out) / long]
        const far = Math.abs(x) === slant ? (2 * out - cut) * slant : out

        return [x * across, y * across, along, far * across + deep * along]
      })
    )
]

/** @internal */
export const hulls = { block: worn, chunk: broken, gem } as const

/** Room for the sides of any of them in a shader. @internal */
export const mostSides = 40

/** @internal */
export const dot = (a: Vec, b: Vec): number => a[0] * b[0] + a[1] * b[1] + a[2] * b[2]

/** Where a ray goes into the ice and where it comes out, or `null` when it goes past. @internal */
export const crossing = (hull: Hull, from: Vec, way: Vec): { readonly near: number; readonly far: number } | null => {
  let [near, far] = [-Infinity, Infinity]
  for (const [x, y, z, out] of hull) {
    const steep = x * way[0] + y * way[1] + z * way[2]
    const gap = out - x * from[0] - y * from[1] - z * from[2]
    if (Math.abs(steep) < 1e-6) {
      if (gap < 0) return null
    } else if (steep < 0) near = Math.max(near, gap / steep)
    else far = Math.min(far, gap / steep)
  }

  return near < far && far > 0 ? { near, far } : null
}
