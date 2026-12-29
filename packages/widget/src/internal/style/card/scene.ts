/** The pack, the card inside it, and where they are. What happens to them is in stage.ts. */
import type { Gpu } from "../../gpu/device.ts"
import { clamp, toRgb } from "../../look/colour.ts"
import type { Look } from "../../look/look.ts"
import type { Face } from "../../print/card.ts"
import { card, pack } from "../../print/measures.ts"
import type { Act, Places } from "../../stage/layout.ts"
import { type Held, Scene, type Shadow } from "../../stage/scene.ts"
import { smooth, Spring } from "../../stage/spring.ts"
import type { Offset } from "../../stage/theatre.ts"
import { createCard } from "./card.ts"
import { packUnitOf, packY, placesIn, poses } from "./layout.ts"
import { createPack, tearY } from "./pack.ts"
import { createSeam, seamSize } from "./seam.ts"

/** How the tear is shown to somebody who does nothing: seconds until it starts, and for one round. */
const hint = { rest: 0.7, length: 3.3 } as const

/** @internal */
export abstract class CardScene extends Scene {
  protected readonly pack = createPack()
  protected readonly card = createCard()
  protected readonly seam = createSeam(5)
  protected readonly p = {
    x: new Spring(0, 0.5, 0.8),
    y: new Spring(0, 0.5, 0.8),
    // Coming from the button and going back to it: 1 is full size.
    size: new Spring(1, 0.62, 0.72),
    tear: new Spring(0, 0.09, 1),
    seam: new Spring(0, 0.16, 1)
  }
  private hintTime = 0
  protected stripFlight: { vx: number; vy: number; spin: number; age: number } | null = null
  /** Which end the tear began at: 1 from the left, -1 from the right. */
  protected side: 1 | -1 = 1

  constructor(gpu: Gpu, canvas: HTMLCanvasElement, isCalm: boolean, onBroken: (error: unknown) => void) {
    super(gpu, canvas, isCalm, onBroken)
    this.seam.mesh.scale.set(pack.w * seamSize.w, seamSize.h, 1)
    this.seam.mesh.position.set(0, tearY, 22)
    this.pack.group.add(this.seam.mesh)
    this.add(this.pack.group, this.card.group)
    this.pack.group.isVisible = false
    this.card.group.isVisible = false
  }

  get places(): Places {
    return placesIn(this.root)
  }

  protected override seeAll(): () => void {
    const groups = [this.pack.group, this.card.group]
    const seen = groups.map(({ isVisible }) => isVisible)
    for (const group of groups) group.isVisible = true

    return () => {
      for (const [i, group] of groups.entries()) group.isVisible = seen[i] ?? false
    }
  }

  protected override disposeOwn(): void {
    this.pack.dispose()
    this.card.dispose()
    this.seam.mesh.dispose()
  }

  override setLook(look: Look): void {
    if (look === this.look) return
    super.setLook(look)
    this.seam.uniforms.uTint.value.set(...toRgb(look.palette.light))
    this.card.setLook(look)
    this.pack.setLook(look)
  }

  override show(act: Act, face: Face): void {
    super.show(act, face)
    this.stripFlight = null
    this.side = 1
    const { strip } = this.pack
    strip.position.set(0, 0, 0)
    strip.rotation.set(0, 0, 0)
    this.p.tear.jump(0)
    this.card.uniforms.uHeat.value = 0
    this.card.rim.uFull.value = 0
    this.card.rim.uPower.value = 0
    this.card.shine.uFlare.value = 0
    this.card.print(face)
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
    settle(s.z, isAwake ? 40 : 20)
    settle(p.x, 0)
    if (this.stripFlight === null) settle(p.y, packY * unit)
    settle(s.pop, isAwake ? 1 : 0)
    settle(p.size, 1)
    settle(s.lids, isAwake ? 1 : 0)
    for (const spring of [s.roll, s.dim, p.seam, s.push, s.glow]) settle(spring, 0)
    if (!isInstant) return
    s.turn.jump(isAwake ? 0 : Math.PI)
    this.pack.group.isVisible = act === "sealed"
    this.card.group.isVisible = act !== "sealed"
    this.card.setAwake(isAwake)
  }

  protected override get springs(): ReadonlyArray<Spring> {
    return [...Object.values(this.s), ...Object.values(this.p)]
  }

  /** The card is still in its pack. */
  protected get isPacked(): boolean {
    return this.pack.group.isVisible && this.stripFlight === null
  }

  protected override get held(): Held {
    return this.act === "sealed" && this.stripFlight === null
      ? { ...this.p, full: pack.h * this.packUnit }
      : { x: this.s.x, y: this.s.y, size: this.s.size, full: 1 }
  }

  /** Face up once it has been woken, and never showing its face before. */
  protected override get facing(): number {
    return this.isAwake ? 0 : Math.PI
  }

  protected override get shadow(): Shadow {
    const { p, s } = this
    if (this.isPacked) {
      const half = (this.packUnit * p.size.value) / 2

      return { at: { x: p.x.value, y: p.y.value }, half: { w: pack.w * half, h: pack.h * half }, turn: 1, round: 20 }
    }
    const h = s.size.value / 2

    return {
      at: { x: s.x.value, y: s.y.value },
      half: { w: (h * card.w) / card.h, h },
      turn: Math.abs(Math.cos(s.turn.value)),
      round: 20
    }
  }

  protected get packUnit(): number {
    return packUnitOf(this.root)
  }

  protected tearPoint(p: number): Offset {
    return {
      x: this.p.x.value + (p - 0.5) * this.side * pack.w * this.packUnit,
      y: this.p.y.target + tearY * this.packUnit
    }
  }

  protected override move(dt: number, shake: Offset): void {
    const { s } = this
    // Seen from behind, the figure lies back down in its picture.
    if (this.isAwake && !this.isLeaving) s.pop.target = Math.cos(s.turn.value) > 0.25 ? 1 : 0
    this.poseCard(shake)
    if (this.pack.group.isVisible) this.posePack(dt, shake)
  }

  private poseCard(shake: Offset): void {
    const { breath, s, time, unit } = this
    const { eyes, figure, group, shine, uniforms } = this.card
    const thump = s.thump.value
    group.position.set(s.x.value + shake.x, s.y.value + shake.y + breath * 2.6 * unit, s.z.value)
    group.rotation.set(s.tiltX.value, s.tiltY.value + s.turn.value, s.roll.value + shake.x * 0.004 + breath * 0.004)
    const size = s.size.value
    group.scale.set(size * (1 - thump * 0.03), size * (1 + thump * 0.13 + breath * 0.004), size)

    const spin = Math.atan2(Math.sin(s.turn.value), Math.cos(s.turn.value))
    uniforms.uTilt.value.set(s.tiltY.value + spin * 0.7, s.tiltX.value)
    uniforms.uPop.value = s.pop.value
    figure.uPop.value = s.pop.value
    figure.uTilt.value.set(uniforms.uTilt.value.x, uniforms.uTilt.value.y)
    figure.uHeat.value = uniforms.uHeat.value

    const light = this.lamp * (1 - s.dim.value * 0.4)
    this.card.setLight(light)
    this.setLight(light)
    const glow = Math.max(0, s.glow.value)
    eyes.uOpen.value = clamp(s.lids.value)
    eyes.uLit.value = clamp(light * 1.3 + s.glow.value * 2)
    eyes.uGlow.value = glow
    shine.uOpen.value = clamp(s.lids.value)
    shine.uGlow.value = glow
    shine.uTime.value = time
  }

  private posePack(dt: number, shake: Offset): void {
    const { breath, p, pack: { group, strip }, s, stripFlight: flight, unit } = this
    const scale = this.packUnit * p.size.value * (1 + s.push.value * 0.045)
    // The front sheet steps forward so the card can slide out behind it.
    group.position.set(
      p.x.value + shake.x,
      p.y.value + shake.y + breath * 2 * unit,
      Math.min(26, (flight?.age ?? 0) * 170)
    )
    group.rotation.set(
      s.tiltX.value,
      s.tiltY.value * 1.2,
      s.roll.value + (flight === null ? s.push.value * p.x.value * 0.0025 : 0)
    )
    group.scale.set(scale * (1 + breath * 0.012), scale * (1 + breath * 0.004), scale * (1 + breath * 0.16))
    this.pack.setLight(1 - s.dim.value * 0.35)
    if (flight === null) this.pack.bend(p.tear.value, this.side)
    else {
      // The body is falling away, so the strip is moved against it.
      flight.age += dt
      flight.vy -= 1500 * dt
      strip.position.x += ((flight.vx * unit) / scale) * dt
      strip.position.y += ((flight.vy * unit - p.y.velocity) / scale) * dt
      strip.position.z += 210 * dt
      strip.rotation.z += flight.spin * dt * 0.35
      if (flight.age > 1.5) group.isVisible = false
    }
    this.seam.mesh.scale.x = pack.w * seamSize.w * this.side
    this.seam.uniforms.uTorn.value = clamp(p.tear.value)
    this.seam.uniforms.uGlow.value = Math.max(0, p.seam.value)
    if (flight === null && this.act === "sealed") this.showTear(dt)
  }

  /** Pulls the tab a little, under a fingertip. It lifts off before the strip springs back. */
  private showTear(dt: number): void {
    this.hintTime = this.isOffering ? (this.hintTime + dt) % hint.length : 0
    const t = this.hintTime - hint.rest
    const shown = this.isOffering ? smooth(0.3, 1.45, t) * (1 - smooth(1.6, 1.95, t)) : 0
    if (this.isOffering) this.p.tear.target = shown * 0.3
    if (this.mark === null) return
    const from = this.tearPoint(0)
    const { h, w } = this.root
    const x = w / 2 + from.x + (shown * 0.3 * pack.w - 13) * this.packUnit
    const y = h / 2 - this.lift - from.y - (pack.band / 2) * this.packUnit
    const seen = this.isOffering ? clamp(t / 0.25) * (1 - clamp((t - 1.5) / 0.2)) : 0
    const press = smooth(0.12, 0.34, t) * (1 - smooth(1.42, 1.6, t))
    this.mark.style.opacity = seen.toFixed(3)
    this.mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${
      (1.3 - press * 0.4).toFixed(3)
    })`
  }
}
