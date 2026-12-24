/** Random numbers that are the same for the same seed. */
export interface Dice {
  readonly next: () => number
  readonly pick: <A>(from: ReadonlyArray<A>) => A
}

export const dice = (seed: number): Dice => {
  let state = seed + 0x6d2b79f5
  const next = () => {
    state = Math.imul(state ^ (state >>> 15), state | 1)
    state ^= state + Math.imul(state ^ (state >>> 7), state | 61)

    return ((state ^ (state >>> 14)) >>> 0) / 4_294_967_296
  }

  return { next, pick: (from) => from[Math.floor(next() * from.length)] as typeof from[number] }
}
