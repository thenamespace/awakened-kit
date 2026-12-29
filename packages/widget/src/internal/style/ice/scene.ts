/** The ice on the stage: how it hangs and turns, how the light in it moves, and what the cold does around it. What happens to it is in stage.ts. */
import type { Gpu } from "../../gpu/device.ts"
import { clamp } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import type { Act, Places } from "../../stage/layout.ts"
import { type Held, Scene, type Shadow } from "../../stage/scene.ts"
import { mix, smooth, Spring } from "../../stage/spring.ts"
import type { Offset } from "../../stage/theatre.ts"
import { createIce } from "./block.ts"
import { front, placesIn, poses } from "./layout.ts"
import { block, picture, slab } from "./shape.ts"
import type { Spot } from "./wipe.ts"

/** How the rub is shown to somebody who does nothing: where the finger goes, and when, in seconds. */
const hint = {
  rest: 1,
  length: 3.8,
  way: [[-0.36, 0.42], [0.34, 0.3], [-0.24, 0.06], [0.3, -0.02]],
  from: 0.25,
  to: 1.5
} as const
/** It creaks by itself after this many seconds, and at most this much later. */
const dream = { least: 3, more: 3 } as const
/** How much mist falls from it at each step. */
const mists: Readonly<Record<Act, number>> = { sealed: 0.55, asleep: 0.45, waking: 0.2, naming: 0.1, awake: 0.1 }

/** @internal */
export abstract class IceScene extends Scene {
  protected readonly ice = createIce()
  protected readonly p = {
    // It gives way under a finger, on the side where that is.
    leanX: new Spring(0, 0.3, 0.7),
    leanY: new Spring(0, 0.3, 0.7),
    // It is heavy: once it swings it takes a while.
    swing: new Spring(0, 0.9, 0.22),
    gazeX: new Spring(0, 0.24, 0.9),
    gazeY: new Spring(0, 0.24, 0.9),
    mist: new Spring(0, 1.6, 1),
    /** Light that shows for a moment in the cracks. */
    flicker: new Spring(0, 0.7, 1)
  }
  private hintTime = 0
  private nextDream: number = dream.least
  /** How far it has drawn itself in to break. */
  protected crouch = 1
  /** The light of the wake in the ice. */
  protected heat = 0

  constructor(gpu: Gpu, canvas: HTMLCanvasElement, isCalm: boolean, onBroken: (error: unknown) => void) {
    super(gpu, canvas, isCalm, onBroken)
    this.add(this.ice.group, this.ice.mist.mesh)
    this.ice.group.isVisible = false
    this.ice.mist.mesh.isVisible = false
  }

  get places(): Places {
    return placesIn(this.root)
  }

  protected override seeAll(): () => void {
    const { eyes, group, mist, shards } = this.ice
    const nodes = [group, mist.mesh, eyes.mesh, shards.mesh]
    const seen = nodes.map(({ isVisible }) => isVisible)
    for (const node of nodes) node.isVisible = true

    return () => {
      for (const [i, node] of nodes.entries()) node.isVisible = seen[i] ?? false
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
    if (act === "asleep") {
      ice.uniforms.uMelt.value = 1
      ice.uniforms.uWet.value = 0.7
      ice.eyes.mesh.isVisible = true
      ice.eyes.uniforms.uSeen.value = 1
    }
  }

  override show(act: Act, face: Face): void {
    super.show(act, face)
    this.act = act
    this.hintTime = 0
    this.nextDream = dream.least
    this.crouch = 1
    this.heat = 0
    for (const spring of Object.values(this.p)) spring.jump(0)
    this.ice.group.isVisible = true
    this.ice.mist.mesh.isVisible = !this.isCalm
    this.dress()
    this.ice.print(face)
    this.pose(act, true)
  }

  protected override pose(act: Act, isInstant = false): void {
    this.act = act
    const { isAwake, p, s, unit } = this
    const { size, y } = poses[act]
    const settle = (spring: Spring, value: number) => {
      if (isInstant) spring.jump(value)
      else spring.target = value
    }
    settle(s.x, 0)
    settle(s.y, y * unit)
    settle(s.size, size * unit)
    settle(s.z, front)
    settle(s.lids, isAwake ? 1 : 0)
    p.mist.target = mists[act]
    for (const spring of [s.roll, s.dim, s.push, s.glow, p.leanX, p.leanY]) settle(spring, 0)
    if (isInstant) s.turn.jump(0)
  }

  protected override get springs(): ReadonlyArray<Spring> {
    return [...Object.values(this.s), ...Object.values(this.p)]
  }

  protected override get held(): Held {
    return { x: this.s.x, y: this.s.y, size: this.s.size, full: 1 }
  }

  protected override get shadow(): Shadow {
    const { s } = this
    const { h, w } = this.isAwake ? slab : block
    const k = s.size.value / 2

    return {
      at: { x: s.x.value, y: s.y.value },
      half: { w: w * k, h: h * k },
      turn: Math.abs(Math.cos(s.turn.value)),
      round: 0.08 * k
    }
  }

  /** The point of its front under a point of the stage. */
  protected spotUnder(at: Offset): Spot {
    const { x, y } = this.toWorld(at.x, at.y)
    const { position, rotation, scale } = this.ice.group
    const deep = block.d * scale.z
    const closer = 1 - (position.z + deep) / this.camera.distance

    return {
      x: (x * closer - position.x) / scale.x - Math.sin(rotation.y) * block.d,
      y: (y * closer - position.y) / scale.y + Math.sin(rotation.x) * block.d
    }
  }

  protected override move(dt: number, shake: Offset): void {
    const { breath, crouch, ice, p, s, time, unit } = this
    this.dreamOn(dt)
    const squash = 1 + s.thump.value * 0.05 + breath * 0.003
    const k = (s.size.value / 2) * crouch * (1 + s.push.value * 0.03)
    const { group } = ice
    // It floats, as cold things do in a dream.
    const float = this.isCalm || this.isAwake ? 0 : Math.sin(time * 0.9) * 2.4 * unit
    group.position.set(s.x.value + shake.x, s.y.value + shake.y + float, s.z.value)
    group.rotation.set(
      s.tiltX.value + p.leanX.value,
      s.turn.value + s.tiltY.value * 1.15 + p.leanY.value,
      s.roll.value + p.swing.value + shake.x * 0.003
    )
    group.scale.set(k / Math.sqrt(squash), k * squash, k)
    this.lightUp()
    ice.shards.step(dt)
    ice.wipe.step(dt, !this.isAwake)
    this.showRub(dt)

    const { eyes, mist, uniforms } = ice
    // One point of the picture for each on the screen, seen from the front.
    const sharp = (720 / (picture.half * 2 * k * Math.min(window.devicePixelRatio, 2))) /
      Math.max(0.3, Math.abs(Math.cos(s.turn.value)))
    uniforms.uSharp.value = Math.max(0, Math.log2(sharp))
    eyes.uniforms.uGaze.value.set(p.gazeX.value, p.gazeY.value)
    eyes.shineUniforms.uTime.value = time
    mist.uniforms.uTime.value = this.isCalm ? 3 : time
    mist.uniforms.uMist.value = p.mist.value * clamp(1 - s.dim.value) * (this.isLeaving ? 0 : 1)
    mist.mesh.position.set(s.x.value, s.y.value - k * 0.32, s.z.value + 40 * unit)
    mist.mesh.scale.set(k, k, 1)
  }

  private lightUp(): void {
    const { heat, ice: { eyes, uniforms }, p, s } = this
    const light = this.lamp * (1 - s.dim.value * 0.4)
    uniforms.uLevel.value = light
    this.setLight(light)
    const glow = Math.max(0, s.glow.value)
    uniforms.uHeat.value = heat + Math.max(0, p.flicker.value)
    eyes.uniforms.uOpen.value = clamp(s.lids.value)
    // Asleep they glow a little, slowly, like something that is alive.
    eyes.uniforms.uGlow.value = glow + (this.isAwake ? 0 : 0.16 + 0.05 * this.breath)
    eyes.uniforms.uLit.value = clamp(light * 1.3 + glow * 2)
  }

  /** Now and then it creaks, so somebody can see that there is someone in it. */
  private dreamOn(dt: number): void {
    const { isCalm, p } = this
    if (isCalm || this.wakeUp !== null || (this.act !== "sealed" && this.act !== "asleep") || this.isHeld) return
    this.nextDream -= dt
    if (this.nextDream > 0) return
    this.nextDream = dream.least + Math.random() * dream.more
    p.swing.velocity += (Math.random() < 0.5 ? -1 : 1) * 0.09
    this.s.thump.velocity += 0.5
    this.p.flicker.jump(0.12)
    this.p.flicker.target = 0
  }

  /** It was touched, so it need not show that it can be. */
  protected rest(): void {
    this.hintTime = -2.4
    this.nextDream = dream.least
  }

  /** A fingertip goes over the frost, to and fro. The ice leans under it. */
  private showRub(dt: number): void {
    const { ice: { group }, mark, p } = this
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
    const x = w / 2 + group.position.x + at.x * group.scale.x * 1.06
    const y = h / 2 - this.lift - group.position.y - at.y * group.scale.y * 1.06
    mark.style.opacity = seen.toFixed(3)
    mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${
      (1.25 - smooth(0.1, hint.from, t) * 0.35).toFixed(3)
    })`
  }
}
