/** The egg on the stage: how it sits, rocks and leans, and how the light in it moves. What happens to it is in stage.ts. */
import type { Gpu } from "../../gpu/device.ts"
import { clamp } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import type { Act, Places } from "../../stage/layout.ts"
import { type Held, Scene, type Shadow } from "../../stage/scene.ts"
import { mix, smooth, Spring } from "../../stage/spring.ts"
import type { Offset } from "../../stage/theatre.ts"
import { createEgg } from "./egg.ts"
import { front, lean, near, placesIn, poses } from "./layout.ts"
import { meet, type Point3 } from "./shape.ts"

/** How the taps are shown to somebody who does nothing: where the finger goes, and when it touches, in seconds. */
const hint = { rest: 0.9, length: 3.6, taps: [0.5, 1.15], at: [{ x: 0.2, y: 0.3 }, { x: -0.12, y: 0.02 }] } as const
/** It moves by itself after this many seconds, and at most this much later. */
const dream = { least: 3.4, more: 3.2 } as const

/** @internal */
export abstract class EggScene extends Scene {
  protected readonly egg = createEgg()
  protected readonly p = {
    // An egg rocks on its round end, a few times.
    rock: new Spring(0, 0.62, 0.13),
    tip: new Spring(0, 0.5, 0.16),
    // It gives under a finger, and stands up again.
    press: new Spring(0, 0.16, 0.7),
    label: new Spring(0, 0.34, 0.52),
    stretch: new Spring(0, 0.34, 0.3),
    near: new Spring(0, 0.6, 0.86),
    // How far it is leant to the front, to be looked into.
    open: new Spring(0, 0.5, 0.8),
    gazeX: new Spring(0, 0.24, 0.9),
    gazeY: new Spring(0, 0.24, 0.9),
    /** Light that shows for a moment through the cracks. */
    flicker: new Spring(0, 0.7, 1)
  }
  private hintTime = 0
  private hinted = -1
  private nextDream: number = dream.least
  /** How much of its height it has while it gets ready to jump. */
  protected crouch = 1
  /** How far it is off the ground, in the units of the stage. */
  protected leap = 0
  /** How much of the eyes can be seen in the dark. */
  protected found = 1

  constructor(gpu: Gpu, canvas: HTMLCanvasElement, isCalm: boolean, onBroken: (error: unknown) => void) {
    super(gpu, canvas, isCalm, onBroken)
    this.add(this.egg.group)
    this.egg.group.isVisible = false
  }

  get places(): Places {
    return placesIn(this.root)
  }

  protected override seeAll(): () => void {
    const { eyes, figure, group } = this.egg
    const nodes = [group, eyes.mesh, figure.mesh]
    const seen = nodes.map(({ isVisible }) => isVisible)
    for (const node of nodes) node.isVisible = true

    return () => {
      for (const [i, node] of nodes.entries()) node.isVisible = seen[i] ?? false
    }
  }

  protected override disposeOwn(): void {
    this.egg.dispose()
  }

  override setLook(look: Look): void {
    if (look === this.look) return
    super.setLook(look)
    this.egg.setLook(look)
    // Another NFT has another shell, and this one is as far as the last one was.
    this.dress()
  }

  /** The state of the egg that belongs to the act. */
  protected dress(): void {
    const { act, egg, isAwake } = this
    egg.reset(isAwake)
    if (act === "asleep") {
      egg.shell.uniforms.uHole.value = 1
      egg.eyes.mesh.isVisible = true
    }
  }

  override show(act: Act, face: Face): void {
    super.show(act, face)
    this.act = act
    this.hintTime = 0
    this.nextDream = dream.least
    this.crouch = 1
    this.leap = 0
    this.found = 1
    for (const spring of Object.values(this.p)) spring.jump(0)
    this.egg.group.isVisible = true
    this.dress()
    this.egg.print(face)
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
    settle(s.pop, isAwake ? 1 : 0)
    settle(s.lids, isAwake ? 1 : 0)
    settle(p.label, isAwake ? 1 : 0)
    settle(p.open, isAwake ? 1 : 0)
    for (const spring of [s.roll, s.dim, s.push, s.glow]) settle(spring, 0)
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
    const k = (s.size.value / 2) * (1 + this.p.near.value * (near.size - 1))
    const half = { w: mix(0.72, 0.62, this.p.open.value) * k, h: mix(0.94, 0.86, this.p.open.value) * k }

    return {
      at: { x: s.x.value, y: s.y.value + this.leap * this.unit },
      half,
      turn: 1,
      round: half.w * 0.92
    }
  }

  /** The point of the shell under a point of the stage, or the one closest to it. */
  protected pointUnder(at: Offset): Point3 {
    const { x, y } = this.toWorld(at.x, at.y)
    const { position, rotation, scale } = this.egg.group
    const [a, b] = [Math.cos(rotation.x), Math.sin(rotation.x)]
    const [c, d] = [Math.cos(rotation.y), Math.sin(rotation.y)]
    const [e, f] = [Math.cos(rotation.z), Math.sin(rotation.z)]
    /** The other way round: out of the stage and into the egg. */
    const into = (px: number, py: number, pz: number): Point3 => {
      const q = { x: px - position.x, y: py - position.y, z: pz - position.z }
      const tipped = { x: q.x, y: q.y * a + q.z * b, z: q.z * a - q.y * b }
      const over = { x: tipped.x * c - tipped.z * d, y: tipped.y, z: tipped.x * d + tipped.z * c }

      return {
        x: (over.x * e + over.y * f) / scale.x,
        y: (over.y * e - over.x * f) / scale.y,
        z: over.z / scale.z
      }
    }
    // Somebody can press just beside it. That is a hit on its edge.
    for (let inward = 0; inward < 1; inward += 0.08) {
      const [toX, toY] = [mix(x, position.x, inward), mix(y, position.y, inward)]
      const eye = this.camera.distance
      // From a little in front of it to a little behind it.
      const along = (z: number) => into(toX * (1 - z / eye), toY * (1 - z / eye), z)
      const point = meet(along(position.z + scale.z * 1.1), along(position.z - scale.z * 1.1))
      if (point !== null) return point
    }

    return { x: 0, y: 0.13, z: 0.74 }
  }

  protected override move(dt: number, shake: Offset): void {
    const { breath, crouch, egg, isAwake, p, s, time, unit } = this
    this.dreamOn(dt)
    p.near.target = isAwake && !this.isLeaving && Math.cos(s.turn.target) < 0 ? 1 : 0
    const close = p.near.value
    // Whoever is in it ducks while the shell turns, and looks over the rim at what it says.
    if (isAwake && !this.isLeaving) s.pop.target = mix(1, 1.06, clamp(close)) - 0.3 * Math.abs(Math.sin(s.turn.value))

    const squash = (1 + s.thump.value * 0.13 + p.stretch.value + breath * 0.007 - p.press.value * 0.035) * crouch
    const k = (s.size.value / 2) * mix(1, near.size, close) * (1 + s.push.value * 0.03)
    const wide = 1 / Math.sqrt(Math.max(0.4, squash))
    const rock = p.rock.value
    // It stands on its foot, whatever it does.
    const foot = s.y.value + close * near.y * unit + this.leap * unit - k
    const { group } = egg
    group.position.set(
      s.x.value + shake.x - Math.sin(rock) * k * squash - rock * k * 0.3,
      foot + Math.cos(rock) * k * squash + shake.y,
      s.z.value
    )
    group.rotation.set(
      s.tiltX.value * mix(1, 0.35, close) + p.tip.value +
        mix(mix(lean.closed, lean.open, p.open.value), near.lean, close),
      s.tiltY.value * mix(1.1, 0.25, close),
      rock + s.roll.value + shake.x * 0.004
    )
    group.scale.set(k * wide, k * squash, k * wide)
    egg.shell.group.rotation.y = s.turn.value
    this.lightUp()
    egg.shell.step(dt)
    this.showTaps(dt)

    const { eyes, figure } = egg
    figure.uniforms.uPop.value = s.pop.value
    figure.uniforms.uStretch.value = Math.max(-0.08, Math.min(0.2, s.pop.velocity * 0.028))
    figure.uniforms.uTurn.value = s.turn.value
    figure.uniforms.uTilt.value.set(s.tiltY.value, s.tiltX.value)
    eyes.uniforms.uShift.value.set(-s.tiltY.value * 0.12, s.tiltX.value * 0.1)
    eyes.uniforms.uGaze.value.set(p.gazeX.value, p.gazeY.value)
    eyes.shineUniforms.uTime.value = time
  }

  private lightUp(): void {
    const { egg: { eyes, shell }, p, s } = this
    const light = this.lamp * (1 - s.dim.value * 0.4)
    shell.setLight(light)
    this.setLight(light)
    const glow = Math.max(0, s.glow.value)
    shell.uniforms.uGlow_.value = glow + Math.max(0, p.flicker.value)
    shell.uniforms.uNamed.value = Math.max(0, p.label.value)
    shell.uniforms.uTold.value = Math.max(0, p.label.value)
    eyes.uniforms.uOpen.value = clamp(s.lids.value)
    eyes.uniforms.uGlow.value = glow
    eyes.uniforms.uLit.value = clamp(light * 1.3 + glow * 2) * this.found
  }

  /** Now and then it moves in its sleep, so somebody can see that it is not a thing. */
  private dreamOn(dt: number): void {
    const { isCalm, p } = this
    if (isCalm || this.wakeUp !== null || (this.act !== "sealed" && this.act !== "asleep") || this.isHeld) return
    this.nextDream -= dt
    if (this.nextDream > 0) return
    this.nextDream = dream.least + Math.random() * dream.more
    const side = Math.random() < 0.5 ? -1 : 1
    p.rock.velocity += side * 0.42
    this.s.thump.velocity += 0.7
  }

  /** It was touched, so it need not show that it can be. */
  protected rest(): void {
    this.hintTime = -2.2
    this.hinted = -1
    this.nextDream = dream.least
  }

  /** A fingertip taps it twice. The egg gives a little each time. */
  private showTaps(dt: number): void {
    const { egg: { group }, mark, p } = this
    this.hintTime = this.isOffering ? this.hintTime + dt : 0
    if (this.hintTime > hint.length) {
      this.hintTime = 0
      this.hinted = -1
    }
    const t = this.hintTime - hint.rest
    const [first, second] = hint.taps
    const tap = t >= second ? 1 : t >= first ? 0 : -1
    if (tap > this.hinted) {
      this.hinted = tap
      p.press.velocity += 7
      p.rock.velocity += tap === 0 ? -0.22 : 0.16
    }
    if (mark === null) return
    const [from, to] = hint.at
    const way = smooth(first + 0.16, second - 0.06, t)
    const seen = this.isOffering ? smooth(0, 0.3, t) * (1 - smooth(1.55, 1.85, t)) : 0
    const down = Math.max(...hint.taps.map((at) => smooth(at - 0.13, at, t) * (1 - smooth(at + 0.05, at + 0.24, t))))
    const { h, w } = this.root
    const x = w / 2 + group.position.x + mix(from.x, to.x, way) * group.scale.x
    const y = h / 2 - this.lift - group.position.y - mix(from.y, to.y, way) * group.scale.y
    mark.style.opacity = seen.toFixed(3)
    mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${(1.3 - down * 0.45).toFixed(3)})`
  }
}
