/** A seed from a text: the same text always gives the same one (FNV-1a). @internal */
export const seedOf = (text: string): number => {
  let seed = 2_166_136_261
  for (let i = 0; i < text.length; i++) seed = Math.imul(seed ^ text.charCodeAt(i), 16_777_619) >>> 0

  return seed
}

/** Numbers from 0 to 1 that follow from a text (mulberry32). @internal */
export const randomFrom = (text: string): () => number => {
  let state = seedOf(text)

  return () => {
    state = (state + 0x6d_2b_79_f5) >>> 0
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state)
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed

    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4_294_967_296
  }
}

/** Smooth noise from 0 to 1 over a plane. @internal */
export const noiseFrom = (random: () => number): (x: number, y: number) => number => {
  const size = 256
  const lattice = Float32Array.from({ length: size * size }, random)
  const at = (x: number, y: number) => lattice[(y & (size - 1)) * size + (x & (size - 1))] ?? 0

  return (x, y) => {
    const [i, j] = [Math.floor(x), Math.floor(y)]
    const [u, v] = [x - i, y - j].map((t) => t * t * (3 - 2 * t)) as [number, number]
    const top = at(i, j) + (at(i + 1, j) - at(i, j)) * u
    const bottom = at(i, j + 1) + (at(i + 1, j + 1) - at(i, j + 1)) * u

    return top + (bottom - top) * v
  }
}

/** Several sizes of the same noise on top of each other. @internal */
export const layered = (noise: (x: number, y: number) => number, x: number, y: number, octaves = 4): number => {
  let sum = 0
  let weight = 0
  for (let i = 0; i < octaves; i++) {
    const part = 0.5 ** i
    sum += noise(x * 2 ** i + i * 17.3, y * 2 ** i + i * 9.1) * part
    weight += part
  }

  return sum / weight
}
