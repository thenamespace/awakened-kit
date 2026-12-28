/** The room a look stands in: walls in the shade of its ground, and one lamp in the colour of its light. */
import type { Gpu } from "../gpu/device.ts"
import { type Room, roomsOf } from "../gpu/room.ts"
import { toLight } from "../look/colour.ts"
import type { Look } from "../look/look.ts"

/** @internal */
export type Studio = (look: Look) => Room

/** @internal */
export const studioOf = async (gpu: Gpu): Promise<Studio> => {
  const roomOf = await roomsOf(gpu)

  return ({ palette: { ground, light } }) => {
    const [r, g, b] = toLight(ground)
    const [x, y, z] = toLight(light)
    const pale = (value: number) => value + (1 - value) * 0.3

    return roomOf(`${light} ${ground}`, [r * 0.5, g * 0.5, b * 0.5], [pale(x), pale(y), pale(z)])
  }
}
