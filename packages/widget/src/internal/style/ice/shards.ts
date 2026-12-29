/** The pieces as they fly. */
import { Mesh } from "../../gpu/mesh.ts"
import { numbers, type Uniforms } from "../../gpu/uniforms.ts"
import { breaks } from "./pieces.ts"
import { block, picture } from "./shape.ts"
import { shardShader } from "./shardShader.ts"

/** Numbers for each of them. */
const each = 8
/** For a block that is 2 high: about seven of them in a second, squared. */
const gravity = 9

interface Flying {
  readonly by: [x: number, y: number, z: number]
  readonly speed: [x: number, y: number, z: number]
  readonly turn: [x: number, y: number, z: number]
  readonly spin: readonly [x: number, y: number, z: number]
  size: number
}

/** @internal */
export const createShards = (shared: Uniforms, order: number) => {
  const { pieces, shape } = breaks()
  const uShards = numbers(pieces.length * each, 0)
  const mesh = new Mesh(shape(), {
    name: "ice shards",
    code: shardShader,
    uniforms: { ...shared, uShards },
    blend: "premultiplied",
    side: "both"
  }, order)
  mesh.isVisible = false
  let flying: ReadonlyArray<Flying> = []

  return {
    mesh,
    reset: (): void => {
      flying = []
      mesh.isVisible = false
    },
    /** All of it comes apart, away from the middle and towards whoever is looking. */
    release: (random: () => number): void => {
      flying = pieces.map(({ reach, x, y }) => {
        const [ox, oy] = [x, y - picture.y]
        const far = Math.hypot(ox, oy) || 1
        // What is small and in the middle goes fastest, and those that come closest make it deep.
        const push = (0.8 + random() * 0.7) * (1.25 - Math.min(0.5, reach * 0.7))
        const spin = () => (random() - 0.5) * 11 * (1.1 - Math.min(0.6, reach))

        return {
          by: [x, y, block.d - 0.05],
          speed: [
            (ox / far) * (1.6 + far * 2.6) * push + (random() - 0.5) * 0.8,
            (oy / far) * (1.5 + far * 2.2) * push + 1.5 * push,
            (1.2 + random() ** 2 * 5.5) * push * (1.15 - far * 0.45)
          ],
          turn: [0, 0, 0],
          spin: [spin(), spin(), spin() * 0.6],
          size: 1
        }
      })
      mesh.isVisible = true
    },
    step: (dt: number): void => {
      if (!mesh.isVisible) return
      let isOver = true
      const values: Array<number> = []
      for (const { by, size, speed, spin, turn } of flying) {
        speed[1] -= gravity * dt
        for (const axis of [0, 1, 2] as const) {
          speed[axis] *= Math.exp(-0.9 * dt)
          by[axis] += speed[axis] * dt
          turn[axis] += spin[axis] * dt
        }
        // So close it would fill the page, it thins into nothing.
        const seen = 1 - Math.min(1, Math.max(0, (by[2] - 1.4) / 1.6))
        if (by[1] > -8) isOver = false
        values.push(...by, seen > 0 ? size : 0, ...turn, seen)
      }
      uShards.value = values
      mesh.isVisible = !isOver
    },
    dispose: (): void => mesh.dispose()
  }
}
