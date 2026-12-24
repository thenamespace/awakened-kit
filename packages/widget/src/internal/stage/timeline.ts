/** @internal */
export type Cue = readonly [at: number, run: () => void]

/** @internal */
export type Ease = (t: number) => number

/** A cubic-bezier easing, solved by halving. @internal */
export const bezier = (x1: number, y1: number, x2: number, y2: number): Ease => (x) => {
  const at = (a: number, b: number, t: number) => 3 * a * t * (1 - t) ** 2 + 3 * b * t * t * (1 - t) + t ** 3
  if (x <= 0) return 0
  if (x >= 1) return 1
  let low = 0
  let high = 1
  for (let i = 0; i < 18; i++) {
    const middle = (low + high) / 2
    if (at(x1, x2, middle) < x) low = middle
    else high = middle
  }

  return at(y1, y2, (low + high) / 2)
}

/** @internal */
export const easeOut: Ease = bezier(0, 0, 0.58, 1)

/** @internal */
export const easeInOut: Ease = bezier(0.42, 0, 0.58, 1)

/** A value that eases from key to key: seconds and value, in order. @internal */
export const track = (...keys: ReadonlyArray<readonly [number, number]>) => (t: number): number => {
  const next = keys.findIndex(([at]) => at > t)
  const [to, from] = [keys[next], keys[next - 1]]
  if (to === undefined) return keys.at(-1)?.[1] ?? 0
  if (from === undefined) return to[1]
  const x = (t - from[0]) / (to[0] - from[0])

  return from[1] + (to[1] - from[1]) * x * x * x * (x * (x * 6 - 15) + 10)
}

/**
 * Runs cues against the wall clock, so the picture keeps its place under the sound even when frames drop. `speed` is how many of its
 * seconds go by in one.
 *
 * @internal
 */
export class Timeline {
  private start = 0
  private next = 0
  private frame = 0
  private finish: () => void = () => undefined
  private readonly cues: ReadonlyArray<Cue>
  private readonly length: number
  private readonly speed: number
  private readonly onFrame: (t: number) => void

  constructor(cues: ReadonlyArray<Cue>, length: number, speed: number, onFrame: (t: number) => void) {
    this.cues = [...cues].sort((a, b) => a[0] - b[0])
    this.length = length
    this.speed = speed
    this.onFrame = onFrame
  }

  /** Answers whether it came to its end. */
  run(): Promise<boolean> {
    this.start = performance.now()

    return new Promise((resolve) => {
      this.finish = () => resolve(false)
      this.tick(resolve)
    })
  }

  stop(): void {
    cancelAnimationFrame(this.frame)
    this.finish()
  }

  private tick(resolve: (isDone: boolean) => void): void {
    const t = (performance.now() - this.start) / 1000 * this.speed
    for (; (this.cues[this.next]?.[0] ?? Infinity) <= t; this.next++) this.cues[this.next]?.[1]()
    this.onFrame(Math.min(t, this.length))
    if (t < this.length) this.frame = requestAnimationFrame(() => this.tick(resolve))
    else resolve(true)
  }
}

/** Moves a value from one number to another. @internal */
export const animate = (
  from: number,
  to: number,
  { ease = easeInOut, onUpdate, seconds }: {
    readonly seconds: number
    readonly ease?: Ease
    readonly onUpdate: (value: number) => void
  }
): Promise<boolean> =>
  new Timeline(
    [],
    Math.max(0.001, seconds),
    1,
    (t) => onUpdate(from + (to - from) * ease(t / Math.max(0.001, seconds)))
  ).run()

/** @internal */
export const wait = (seconds: number): Promise<void> =>
  new Promise((resolve) => {
    setTimeout(resolve, seconds * 1000)
  })
