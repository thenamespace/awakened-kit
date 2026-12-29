/** The ice on the water: how it floats and turns, how the light in it moves, and what the water does. What happens to it is in stage.ts. */
import type { Gpu } from "../../gpu/device.ts"
import { clamp } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import type { Act, Places, Spot as Seat } from "../../stage/layout.ts"
import { type Held, Scene, type Shadow } from "../../stage/scene.ts"
import { mix, smooth, Spring } from "../../stage/spring.ts"
import type { Offset } from "../../stage/theatre.ts"
import { wait } from "../../stage/timeline.ts"
import { block, crossing, dot, half, hulls, type Vec } from "./hull.ts"
import { createIce } from "./ice.ts"
import { letters, level, placesIn, poses, scale } from "./layout.ts"
import type { Place } from "./shards.ts"
import type { Spot } from "./wipe.ts"

/** How the rub is shown to somebody who does nothing: where the finger goes, and when, in seconds. */
const hint = {
  rest: 1,
  length: 3.8,
  way: [[-0.36, 0.32], [0.34, 0.2], [-0.24, -0.04], [0.3, -0.12]],
  from: 0.25,
  to: 1.5
} as const
/** It creaks by itself after this many seconds, and at most this much later. */
const dream = { least: 3, more: 3 } as const
/** How many pictures there are across the texture of one. */
const points = 720

/** @internal */
export abstract class IceScene extends Scene {
  protected readonly ice = createIce()
  protected readonly p = {
    // It gives way under a finger, on the side where that is.
    leanX: new Spring(0, 0.3, 0.7),
    leanY: new Spring(0, 0.3, 0.7),
    // It is heavy: once it rocks or bobs it takes a while.
    swing: new Spring(0, 1.5, 0.16),
    bob: new Spring(0, 1.15, 0.2),
    /** Light that shows for a moment in the ice. */
    flicker: new Spring(0, 0.7, 1),
    aurora: new Spring(0, 1.6, 1),
    named: new Spring(0, 0.9, 1)
  }
  private hintTime = 0
  private nextDream: number = dream.least
  /** The light of the wake in the ice. */
  protected heat = 0
  /** How far the eye has gone around the ice, in radians. */
  protected orbit = 0
  /** For how long it has been raining. */
  protected rain = 0

  constructor(gpu: Gpu, canvas: HTMLCanvasElement, isCalm: boolean, onBroken: (error: unknown) => void) {
    super(gpu, canvas, isCalm, onBroken)
    this.add(this.ice.group)
    this.ice.group.isVisible = false
    // It has a night of its own.
    this.wall.mesh.isVisible = false
  }

  protected override resized(): void {
    super.resized()
    const { h, w } = this.root
    this.ice.lake.scale.set(w, h + this.lift * 2, 1)
  }

  get places(): Places {
    return placesIn(this.root)
  }

  protected override seeAll(): () => void {
    const { group } = this.ice
    const { isVisible } = group
    group.isVisible = true

    return () => {
      group.isVisible = isVisible
    }
  }

  protected override disposeOwn(): void {
    this.ice.dispose()
  }

  override setLook(look: Look): void {
    if (look === this.look) return
    super.setLook(look)
    this.ice.setLook(look)
    // Another NFT is in another block, and this one is as far as the last one was.
    this.dress()
  }

  /** The state of the ice that belongs to the act. */
  protected dress(): void {
    const { act, ice, isAwake } = this
    ice.reset(isAwake)
    if (act !== "asleep") return
    ice.uniforms.uMelt.value = 1
    ice.uniforms.uWet.value = 0.4
  }

  override show(act: Act, face: Face): void {
    super.show(act, face)
    this.act = act
    this.hintTime = 0
    this.nextDream = dream.least
    this.heat = 0
    this.orbit = 0
    this.rain = 0
    for (const spring of Object.values(this.p)) spring.jump(0)
    this.ice.group.isVisible = true
    this.ice.calm()
    this.dress()
    this.ice.print(face)
    this.pose(act, true)
  }

  override async enter(from: Seat | null): Promise<void> {
    const { showing } = this
    if (from !== null && !this.isCalm) {
      // It comes down on the water.
      void wait(0.3).then(() => {
        if (showing !== this.showing || this.isLeaving) return
        this.ice.ring({ x: 0, z: 0 }, 1)
        this.p.bob.velocity -= 0.5
      })
    }
    await super.enter(from)
  }

  override leave(to: Seat): Promise<void> {
    this.ice.calm()

    return super.leave(to)
  }

  protected override pose(act: Act, isInstant = false): void {
    this.act = act
    const { isAwake, p, s } = this
    const { size, y } = poses[act]
    const settle = (spring: Spring, value: number) => {
      if (isInstant) spring.jump(value)
      else spring.target = value
    }
    settle(s.x, 0)
    settle(s.y, y * this.scale)
    settle(s.size, size * 2 * this.scale)
    settle(p.aurora, isAwake ? 1 : 0)
    settle(p.named, isAwake ? 1 : 0)
    for (const spring of [s.roll, s.dim, s.push, s.z, p.leanX, p.leanY]) settle(spring, 0)
    if (isInstant) s.turn.jump(0)
  }

  /** Each key is felt through the water the letters stand on. */
  override tapKey(): void {
    if (!this.isCalm) this.ice.ring({ x: (Math.random() - 0.5) * 0.8, z: letters.z }, 0.22)
  }

  /** Pixels to one unit of the lake. */
  protected get scale(): number {
    return scale * this.unit
  }

  /** The middle of the ice, in units of the lake. */
  protected get middle(): Place {
    const { x, y } = this.ice.uniforms.uAt.value

    return { x, y, z: 0 }
  }

  protected override get springs(): ReadonlyArray<Spring> {
    return [...Object.values(this.s), ...Object.values(this.p)]
  }

  protected override get held(): Held {
    return { x: this.s.x, y: this.s.y, size: this.s.size, full: 1 }
  }

  protected override get shadow(): Shadow {
    return { at: { x: 0, y: 0 }, half: { w: 0, h: 0 }, turn: 0, round: 0 }
  }

  /** The point of its front under a point of the stage. */
  protected spotUnder(at: Offset): Spot {
    const { uAcross, uAt, uOut, uSize, uUp } = this.ice.uniforms
    const { x, y } = this.toWorld(at.x, at.y)
    const eye = this.camera.distance / this.scale
    const turned = (x: number, y: number, z: number): Vec =>
      [uAcross.value, uUp.value, uOut.value].map((axis) =>
        dot([axis.x, axis.y, axis.z], [x, y, z]) / uSize.value
      ) as unknown as Vec
    const from = turned(-uAt.value.x, -uAt.value.y, eye - uAt.value.z)
    const way = turned(x / this.scale, y / this.scale, -eye)
    const hit = crossing(hulls[this.look?.appearance.ice.shape ?? "block"], from, way)
    // Past its side, it is as far as its front would go.
    const t = hit?.near ?? (block.d - from[2]) / way[2]

    return { x: from[0] + way[0] * t, y: from[1] + way[1] * t }
  }

  protected override move(dt: number, shake: Offset): void {
    const { ice, isAwake, isCalm, p, s, time } = this
    const { uniforms } = ice
    this.dreamOn(dt)
    const pixels = this.scale
    const size = (s.size.value / 2 / pixels) * (1 + s.push.value * 0.03)
    // The block floats deep in the water, and the crystal hangs over it.
    const swell = isCalm ? 0 : Math.sin(time * 0.95) * (isAwake ? 0.018 : 0.012) + Math.sin(time * 0.61 + 1) * 0.006
    const at = {
      x: (s.x.value + shake.x) / pixels,
      y: (s.y.value + shake.y) / pixels + swell + p.bob.value + s.thump.value * 0.03,
      z: 0
    }
    ice.place(at, size, [
      s.tiltX.value + p.leanX.value + (isCalm || isAwake ? 0 : Math.sin(time * 0.8 + 2) * 0.012),
      s.turn.value + s.tiltY.value * 1.1 + p.leanY.value + this.orbit,
      s.roll.value + p.swing.value + shake.x * 0.003 + (isCalm || isAwake ? 0 : Math.sin(time * 0.7) * 0.014)
    ], pixels)
    uniforms.uRays.value = !isAwake ? 1 : window.devicePixelRatio < 1.5 ? 4 : 2
    uniforms.uTime.value = isCalm ? 3 : time
    uniforms.uSeen.value = smooth(0.35, 0.95, size / poses[this.act].size)
    uniforms.uLit.value = 1 - s.dim.value * 0.25
    uniforms.uAurora.value = p.aurora.value * Math.min(1.4, this.look?.appearance.light.strength ?? 1)
    uniforms.uNamed.value = p.named.value * smooth(0.7, 1, uniforms.uSeen.value)
    uniforms.uHeat.value = this.heat + Math.max(0, p.flicker.value) +
      (this.act === "asleep" ? 0.035 + 0.035 * this.breath : 0)
    // One point of the picture for each on the screen, seen from the front.
    const wide = half[isAwake ? "gem" : "block"] * 2 * size * pixels * Math.min(window.devicePixelRatio, 2)
    uniforms.uFar.value = Math.max(0, Math.log2(points / wide / Math.max(0.3, Math.abs(Math.cos(s.turn.value)))))
    ice.age(dt)
    ice.wipe.step(dt)
    ice.shards.step(dt, {
      rain: this.rain,
      orbit: this.orbit,
      middle: this.middle,
      level,
      onDrop: ice.drops.fall,
      onSplash: ice.ring
    })
    ice.drops.step(dt, level, (at, power) => {
      // Small ones make no ring that can be seen from here.
      if (power > 0.3 && at.z > -1) ice.ring(at, power * 0.6)
    })
    this.showRub(dt)
  }

  /** Now and then it creaks and rocks, so somebody can see that there is something going on in it. */
  private dreamOn(dt: number): void {
    const { act, ice, isCalm, p } = this
    if (isCalm || this.wakeUp !== null || (act !== "sealed" && act !== "asleep") || this.isHeld) return
    this.nextDream -= dt
    if (this.nextDream > 0) return
    this.nextDream = dream.least + Math.random() * dream.more
    p.swing.velocity += (Math.random() < 0.5 ? -1 : 1) * 0.07
    p.bob.velocity -= 0.05
    ice.ring({ x: 0, z: 0.2 }, 0.45)
    if (act === "asleep") p.flicker.jump(0.16)
    p.flicker.target = 0
  }

  /** It was touched, so it need not show that it can be. */
  protected rest(): void {
    this.hintTime = -2.4
    this.nextDream = dream.least
  }

  /** A fingertip goes over the frost, to and fro. The ice leans under it. */
  private showRub(dt: number): void {
    const { ice: { uniforms: { uAt, uSize } }, mark, p } = this
    this.hintTime = this.isOffering ? this.hintTime + dt : 0
    if (this.hintTime > hint.length) this.hintTime = 0
    if (mark === null) return
    const t = this.hintTime - hint.rest
    const seen = this.isOffering ? smooth(0, 0.25, t) * (1 - smooth(hint.to, hint.to + 0.3, t)) : 0
    const along = clamp((t - hint.from) / (hint.to - hint.from)) * (hint.way.length - 1)
    const leg = Math.min(hint.way.length - 2, Math.floor(along))
    const [[fromX, fromY], [toX, toY]] = [hint.way[leg] ?? hint.way[0], hint.way[leg + 1] ?? hint.way[0]]
    const part = smooth(0, 1, along - leg)
    const at = { x: mix(fromX, toX, part), y: mix(fromY, toY, part) }
    if (this.isOffering && !this.isHeld) {
      p.leanY.target = at.x * 0.1 * seen
      p.leanX.target = -at.y * 0.06 * seen
    }
    const { h, w } = this.root
    const k = this.scale * 1.05
    const x = w / 2 + (uAt.value.x + at.x * uSize.value) * k
    const y = h / 2 - this.lift - (uAt.value.y + at.y * uSize.value) * k
    mark.style.opacity = seen.toFixed(3)
    mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${
      (1.25 - smooth(0.1, hint.from, t) * 0.35).toFixed(3)
    })`
  }
}
