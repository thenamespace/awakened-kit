/** What a shader reads that is the same for every point: numbers on this side, one block of memory on the other. */

/** @internal */
export class Vector {
  x: number
  y: number
  z: number

  constructor(x = 0, y = 0, z = 0) {
    this.x = x
    this.y = y
    this.z = z
  }

  set(x: number, y: number, z = 0): void {
    this.x = x
    this.y = y
    this.z = z
  }
}

type Kind = "f32" | "vec2f" | "vec3f"

/** A value a shader reads, which can change every frame. @internal */
export interface Uniform<A> {
  readonly kind: Kind
  /** How many there are, for a list. */
  readonly count: number
  value: A
}

/** @internal */
export const number = (value = 0): Uniform<number> => ({ kind: "f32", count: 0, value })

/** @internal */
export const pair = (x = 0, y = 0): Uniform<Vector> => ({ kind: "vec2f", count: 0, value: new Vector(x, y) })

/** @internal */
export const triple = (x = 0, y = 0, z = 0): Uniform<Vector> => ({
  kind: "vec3f",
  count: 0,
  value: new Vector(x, y, z)
})

/** @internal */
export const numbers = (count: number, value: number): Uniform<ReadonlyArray<number>> => ({
  kind: "f32",
  count,
  value: Array.from({ length: count }, () => value)
})

/** @internal */
export type Uniforms = Readonly<Record<string, Uniform<number> | Uniform<Vector> | Uniform<ReadonlyArray<number>>>>

const width: Readonly<Record<Kind, number>> = { f32: 1, vec2f: 2, vec3f: 3 }

interface Field {
  readonly uniform: Uniforms[string]
  /** In numbers of four bytes. */
  readonly at: number
}

/** Where each value is in memory, and how the shader writes it down. @internal */
export class Block {
  /** The members of the shader's struct. A list has four numbers to a member, as a block has to. */
  readonly members: string
  /** In numbers of four bytes. */
  readonly length: number
  private readonly fields: ReadonlyArray<Field>

  constructor(uniforms: Uniforms, from: number) {
    let at = from
    const members: Array<string> = []
    this.fields = Object.entries(uniforms).map(([name, uniform]) => {
      const { count, kind } = uniform
      const step = count > 0 || kind === "vec3f" ? 4 : width[kind]
      at = Math.ceil(at / step) * step
      const field = { uniform, at }
      members.push(`${name}: ${count > 0 ? `array<vec4f, ${Math.ceil(count / 4)}>` : kind},`)
      at += count > 0 ? Math.ceil(count / 4) * 4 : width[kind]

      return field
    })
    this.members = members.join("\n")
    this.length = Math.ceil(at / 4) * 4
  }

  write(into: Float32Array, offset: number): void {
    for (const { at, uniform: { kind, value } } of this.fields) {
      const to = offset + at
      if (typeof value === "number") into[to] = value
      else if (value instanceof Vector) {
        into[to] = value.x
        into[to + 1] = value.y
        if (kind === "vec3f") into[to + 2] = value.z
      } else into.set(value, to)
    }
  }
}
