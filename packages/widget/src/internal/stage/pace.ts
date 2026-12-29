/**
 * Keeps a scene moving on a slow graphics card, by drawing fewer pixels. Movement shows more than sharpness. Pure numbers, so it can be
 * tested without a screen.
 */

/** Slower than this is seen, in seconds. */
const slow = 0.022
/** Enough frames to know, whatever one of them had to wait for. */
const enough = 30
const step = 0.8
const least = 0.5

/** @internal */
export interface Pace {
  /** The share of the full sharpness to draw with. */
  readonly sharpness: number
  /** Counts a frame that took `dt` seconds. */
  readonly count: (dt: number) => void
}

/** @internal */
export const createPace = (): Pace => {
  let sharpness = 1
  // What the last step down has to beat.
  let before = Number.POSITIVE_INFINITY
  let isSettled = false
  let times: Array<number> = []
  return {
    get sharpness() {
      return sharpness
    },
    count(dt) {
      if (isSettled) return
      times.push(dt)
      if (times.length < enough) return
      const usual = times.sort((a, b) => a - b)[enough / 2] ?? 0
      times = []
      // A phone that saves its battery draws 30 times a second whatever the size, so what did not help is taken back.
      if (usual > before * 0.92) {
        sharpness /= step
        isSettled = true
        return
      }
      before = Number.POSITIVE_INFINITY
      if (usual <= slow) return
      if (sharpness * step < least) {
        isSettled = true
        return
      }
      before = usual
      sharpness *= step
    }
  }
}
