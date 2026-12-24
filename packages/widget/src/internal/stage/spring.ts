import { clamp } from "../look/colour.ts"

/** A value pulled toward its target. A new target keeps its velocity. @internal */
export class Spring {
  value: number
  target: number
  velocity = 0
  private readonly stiffness: number
  private readonly damping: number

  /** `response` is the seconds it takes to get there. A `damping` of 1 settles without going past it. */
  constructor(value: number, response = 0.4, damping = 1) {
    this.value = value
    this.target = value
    this.stiffness = (2 * Math.PI / response) ** 2
    this.damping = (4 * Math.PI * damping) / response
  }

  jump(value: number): void {
    this.value = value
    this.target = value
    this.velocity = 0
  }

  step(dt: number): void {
    const steps = Math.max(1, Math.ceil(dt / 0.004))
    const h = dt / steps
    for (let i = 0; i < steps; i++) {
      this.velocity += ((this.target - this.value) * this.stiffness - this.velocity * this.damping) * h
      this.value += this.velocity * h
    }
  }
}

/** @internal */
export const mix = (a: number, b: number, t: number): number => a + (b - a) * t

/** @internal */
export const smooth = (low: number, high: number, value: number): number => {
  const t = clamp((value - low) / (high - low))

  return t * t * (3 - 2 * t)
}
