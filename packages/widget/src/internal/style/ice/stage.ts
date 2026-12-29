/** What happens to the ice: the rubbing, the waking and the name. Each method is one beat, and says when to make a sound. */
import { gpuOf } from "../../gpu/device.ts"
import { clamp, type Rgb } from "../../look/colour.ts"
import type { Face } from "../../print/card.ts"
import type { Act } from "../../stage/layout.ts"
import { white } from "../../stage/scene.ts"
import { mix, smooth } from "../../stage/spring.ts"
import type { Offset } from "../../stage/theatre.ts"
import { animate, bezier, type Cue, easeOut, Timeline, track, wait } from "../../stage/timeline.ts"
import { beats, rings, score } from "../../stage/wakeScore.ts"
import { poses } from "./layout.ts"
import { IceScene } from "./scene.ts"
import { picture } from "./shape.ts"
import { finger as wide, type Spot } from "./wipe.ts"

const powder: Rgb = [0.93, 0.97, 1]
/** How much of the picture has to be wiped. The rest melts by itself. */
const enough = 0.42
/** The way of a finger for somebody who has none on it, and how long it takes. */
const sweep = {
  seconds: 0.95,
  way: [{ x: -0.56, y: 0.62 }, { x: 0.5, y: 0.5 }, { x: -0.5, y: 0.18 }, { x: 0.52, y: 0.04 }, { x: -0.3, y: -0.3 }]
} as const
/** How far the cracks go for each time it stirs, and how far they get while the wallet waits. */
const strain = { step: 0.11, most: 0.5 } as const

/** What the ice does while the light rises. It follows the same clock as the light: see wakeScore.ts. */
const parts = {
  heat: track([0.1, 0], [1.4, 0.42], [2.15, 0.85], [beats.burst, 1.5]),
  /** The cold leaves the picture before the ice does. */
  thaw: track([0.3, 1], [2.3, 0.35]),
  wide: track([0.4, 1], [2.1, 1.4], [beats.burst, 2]),
  crouch: track([1.75, 1], [2.4, 0.9], [2.56, 1.07], [beats.burst, 1.05], [beats.land + 0.1, 1])
} as const

/** @internal */
export class IceStage extends IceScene {
  readonly style = "ice"
  private finger: Spot | null = null
  private wiped = 0
  private cracked = 0
  private powdered = 0

  override show(act: Act, face: Face): void {
    this.finger = null
    this.wiped = 0
    this.cracked = 0
    super.show(act, face)
  }

  /** A finger is on it. */
  hold(at: Offset): void {
    this.isHeld = true
    this.finger = this.spotUnder(at)
    this.rest()
    this.isOffering = false
  }

  /** Rubs up to where the finger is, `speed` times as fast as a hand does. Answers whether enough of it is clear. */
  rub(at: Offset, speed: number): boolean {
    return this.rubTo(this.spotUnder(at), speed)
  }

  /** The finger is off it, and it was not enough. */
  letBe(): void {
    this.isHeld = false
    this.finger = null
    this.p.leanX.target = 0
    this.p.leanY.target = 0
    this.s.dim.target = 0
    this.isOffering = !this.isCalm
  }

  /** Rubs itself clear, for somebody who taps or presses a key. */
  async sweep(on: { readonly rub: (speed: number) => void }): Promise<void> {
    const { seconds, way } = sweep
    if (this.isCalm) return
    this.isHeld = true
    this.isOffering = false
    this.finger = way[0]
    const legs = way.length - 1
    await animate(0, legs, {
      seconds,
      ease: (t) => t,
      onUpdate: (t) => {
        const leg = Math.min(legs - 1, Math.floor(t))
        const [from, to] = [way[leg] ?? way[0], way[leg + 1] ?? way[0]]
        const part = smooth(0, 1, t - leg)
        this.rubTo({ x: mix(from.x, to.x, part), y: mix(from.y, to.y, part) }, 1)
        on.rub(0.5 + Math.sin(part * Math.PI) * 0.6)
      }
    })
  }

  /** Enough of it is clear: the rest melts away, and there they are. */
  async open(on: { readonly clear: () => void }): Promise<void> {
    const { ice: { eyes, uniforms, wipe }, isCalm, p, s } = this
    this.isOffering = false
    p.leanX.target = 0
    p.leanY.target = 0
    eyes.mesh.isVisible = true
    on.clear()
    const seconds = isCalm ? 0.3 : 0.95
    this.fade(uniforms.uMelt.value, 1, { seconds, ease: easeOut, onUpdate: (v) => (uniforms.uMelt.value = v) })
    this.fade(uniforms.uWet.value, 0.7, { seconds, onUpdate: (v) => (uniforms.uWet.value = v) })
    if (!isCalm) {
      for (let i = 0; i < 5; i++) {
        wipe.drip(
          { x: (i - 2) * 0.27 + (Math.random() - 0.5) * 0.2, y: 0.2 - Math.random() * 0.7 },
          0.026 + Math.random() * 0.016
        )
      }
      s.thump.velocity -= 1.2
    }
    await wait(isCalm ? 0.1 : 0.34)
    this.isHeld = false
    s.dim.target = 0
    this.fade(0, 1, { seconds: 0.55, ease: easeOut, onUpdate: (v) => (eyes.uniforms.uSeen.value = v) })
    await wait(isCalm ? 0.25 : 0.42)
    this.pose("asleep")
  }

  /** Puts what is typed in the frost. */
  print(face: Face): void {
    this.isTyping = face.caret !== undefined
    this.ice.print(face)
  }

  /** Asked to wake: it creaks, and cracks a little further for as long as the wallet takes. */
  override stir(): void {
    if (this.isCalm) return
    const { p, s } = this
    this.jolt(1.8, 0.16)
    p.swing.velocity += (Math.random() < 0.5 ? -1 : 1) * 0.16
    s.thump.velocity -= 2.2
    p.flicker.jump(0.75)
    p.flicker.target = 0
    const from = this.cracked
    this.cracked = Math.min(strain.most, (from || 0.1) + strain.step * (from > 0.3 ? 0.4 : 1))
    this.crackTo(from, this.cracked, 0.09)
    this.chips({ x: (Math.random() - 0.5) * 0.4, y: picture.y + (Math.random() - 0.5) * 0.3 }, 7, 0.7)
  }

  /** The wallet said yes, and all of it runs without a stop. */
  async wake(on: {
    readonly eyes: () => void
    readonly turn: () => void
    /** Another crack runs through it, so many dB louder than the first. */
    readonly split: (trim: number) => void
    readonly burst: () => void
    readonly gaze: () => void
  }): Promise<void> {
    if (this.isCalm) return this.wakeCalmly(on)
    const { ice: { eyes, uniforms }, p, s, unit, wall } = this
    const { uNight } = wall.uniforms
    this.pose("waking")
    p.flicker.target = 0
    const from = s.size.value / unit
    const full = poses.waking.size
    const settled = poses.naming.size
    const start = Math.max(0.1, this.cracked)
    // They wake up looking down, and then they see you.
    p.gazeX.jump(-0.35)
    p.gazeY.jump(-0.8)
    /** The cracks jump with each ring of light, and creep in between. */
    const far = [0.12, 0.34, 0.62, 1]
    const cues: ReadonlyArray<Cue> = [
      ...rings.map((at, i): Cue => [at, () => {
        wall.pulse()
        on.split(1 + i * 2)
        s.thump.velocity -= 1.4
        this.jolt(1.6 + i * 0.7, 0.16)
        p.swing.velocity += (i % 2 === 0 ? 1 : -1) * 0.12
        const to = mix(start, 1.35, far[i] ?? 1)
        this.crackTo(this.cracked, to, 0.12)
        this.cracked = to
        this.chips(
          { x: (Math.random() - 0.5) * 0.9, y: picture.y + (Math.random() - 0.5) * 0.9 },
          6 + i * 4,
          0.7 + i * 0.2
        )
      }]),
      [beats.eyes, on.eyes],
      [beats.crouch - 0.12, () => {
        p.gazeX.target = 0
        p.gazeY.target = 0.08
      }],
      [beats.burst - 0.38, on.turn],
      [beats.burst, () => {
        on.burst()
        this.burst()
      }],
      [beats.land, () => {
        s.thump.velocity -= 6
        this.jolt(2.2, 0.16)
      }],
      [beats.gaze, on.gaze]
    ]
    this.wakeUp = new Timeline(cues, beats.end, this.speed, (t) => {
      if (t < beats.burst) {
        this.charge = score.charge(t)
        this.gather = score.gather(t)
        this.tremble = score.tremble(t)
        this.lamp = mix(1, 0.3 + this.charge * 0.12, score.night(t))
        uNight.value = score.night(t)
        s.lids.jump(score.lids(t))
        s.glow.jump(score.glow(t))
        this.heat = parts.heat(t)
        eyes.shineUniforms.uFlare.value = score.flare(t)
        uniforms.uCold.value = parts.thaw(t)
        uniforms.uWide.value = parts.wide(t)
      }
      this.crouch = parts.crouch(t)
      const drawn = mix(from, full * 1.05, score.swell(t))
      if (t < beats.land + 0.45) {
        s.size.jump(mix(drawn, settled, smooth(beats.burst, beats.land + 0.4, t)) * unit)
      }
    })
    const isDone = await this.wakeUp.run()
    if (!isDone) return
    this.wakeUp = null
    this.pose("naming")
  }

  /** The name lands: a beat of stillness, then light runs through it and it is there for good. */
  async stamp(hit: () => void): Promise<void> {
    const { ice: { uniforms, wipe } } = this
    this.isTyping = false
    if (this.isCalm) {
      hit()
      this.pose("awake")
      return
    }
    this.s.dim.target = 0.35
    this.s.push.target = 0.8
    await wait(0.3)
    hit()
    this.pose("awake")
    this.s.dim.jump(0)
    this.s.push.velocity -= 6
    this.s.thump.velocity -= 5
    this.jolt(3, 0.2)
    this.wall.pulse()
    this.fade(2, 0, { seconds: 0.75, ease: easeOut, onUpdate: (v) => (uniforms.uWritten.value = v) })
    this.confetti(54, 760)
    for (const x of [-0.31, 0.12, 0.4]) {
      wipe.drip({ x: x + (Math.random() - 0.5) * 0.1, y: -0.74 }, 0.02 + Math.random() * 0.008)
    }
    await wait(0.25)
  }

  protected override pose(act: Act, isInstant = false): void {
    super.pose(act, isInstant)
    if (act === "awake") void this.peek()
  }

  private rubTo(to: Spot, speed: number): boolean {
    const { ice: { uniforms, wipe }, finger: last, isCalm, p, unit } = this
    const from = last ?? to
    this.finger = to
    this.wiped = wipe.rub(from, to)
    uniforms.uWet.value = Math.max(uniforms.uWet.value, Math.min(0.5, this.wiped * 1.4))
    p.leanY.target = clamp(to.x, -1, 1) * 0.12
    p.leanX.target = -clamp(to.y, -1, 1) * 0.09
    if (isCalm) return this.wiped > enough
    // Frost comes off as powder, more of it the faster it goes.
    this.powdered += Math.hypot(to.x - from.x, to.y - from.y) * 26
    for (; this.powdered > 1; this.powdered--) {
      const a = Math.random() * Math.PI * 2
      const at = this.onStage({ x: to.x + Math.cos(a) * wide * 0.8, y: to.y + Math.sin(a) * wide * 0.8 })
      this.bits.emit("dot", {
        ...at,
        vx: (Math.random() - 0.5) * 70 * unit + (to.x - from.x) * 900 * unit,
        vy: Math.random() * 60 * unit + (to.y - from.y) * 700 * unit,
        size: (2.5 + Math.random() * 5) * unit,
        life: 0.5 + Math.random() * 0.8,
        drag: 2.2,
        gravity: 520
      }, powder)
    }
    if (Math.random() < 0.05 + speed * 0.06) {
      wipe.drip({ x: to.x + (Math.random() - 0.5) * 0.2, y: to.y - wide * 0.7 }, 0.022 + Math.random() * 0.016)
    }

    return this.wiped > enough
  }

  /** A point of its front, on the stage. */
  private onStage({ x, y }: Spot): { readonly x: number; readonly y: number; readonly z: number } {
    const { position, scale } = this.ice.group

    return { x: position.x + x * scale.x, y: position.y + y * scale.y, z: position.z + 0.3 * scale.z }
  }

  /** Cracks run at once. Ice does not creep. */
  private crackTo(from: number, to: number, seconds: number): void {
    const { uCrack } = this.ice.uniforms
    this.fade(from, to, { seconds, ease: easeOut, onUpdate: (v) => (uCrack.value = Math.max(uCrack.value, v)) })
  }

  /** Without movement: the light goes down, the eyes open, and it comes up on who it is. */
  private async wakeCalmly(on: {
    readonly eyes: () => void
    readonly burst: () => void
    readonly gaze: () => void
  }): Promise<void> {
    const { uDay, uNight } = this.wall.uniforms
    this.act = "waking"
    await animate(0, 1, { seconds: 0.4, onUpdate: (v) => (uNight.value = v) })
    this.s.lids.target = 1
    on.eyes()
    await wait(0.6)
    this.thaw()
    on.burst()
    await animate(0, 1, { seconds: 0.5, onUpdate: (v) => (uDay.value = v) })
    this.pose("naming")
    on.gaze()
    await wait(0.3)
  }

  /** The block is gone, and the clear slab that was in it is there. */
  private thaw(): void {
    const { ice, isCalm } = this
    ice.reset(true)
    this.cracked = 0
    this.heat = 0
    if (isCalm) return
    // It is wet from what melted, and dries.
    this.fade(1, 0, { seconds: 2.4, onUpdate: (v) => (ice.uniforms.uWet.value = v * 0.8) })
    for (let i = 0; i < 6; i++) {
      ice.wipe.drip({ x: (i - 2.5) * 0.28, y: 0.75 - Math.random() * 0.8 }, 0.022 + Math.random() * 0.018)
    }
  }

  /** It cannot hold the light any more, and lets go of all of it. */
  private burst(): void {
    const { ice: { eyes, shards, uniforms }, p } = this
    this.thaw()
    shards.release(Math.random)
    eyes.shineUniforms.uFlare.value = 0
    p.mist.jump(1)
    this.letGo()
    this.chips({ x: 0, y: picture.y }, 60, 2.6)
    this.fade(1, 0, {
      seconds: 0.5,
      ease: bezier(0.1, 0.7, 0.3, 1),
      onUpdate: (v) => (uniforms.uFlash.value = v)
    })
  }

  /** Splinters that jump off where it cracked. */
  private chips(from: Spot, count: number, power: number): void {
    const { unit } = this
    if (this.isCalm) return
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = (80 + Math.random() * 300) * power * unit
      const at = this.onStage(from)
      this.bits.emit(i % 3 === 0 ? "glint" : "fleck", {
        x: at.x + Math.cos(a) * 24 * unit * power,
        y: at.y + Math.sin(a) * 24 * unit * power,
        z: at.z,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + 110 * unit,
        size: (i % 3 === 0 ? 7 + Math.random() * 7 : 2 + Math.random() * 5) * unit,
        life: 0.45 + Math.random() * 0.6,
        drag: 1.7,
        gravity: 1100
      }, i % 2 === 0 ? white : powder)
    }
  }
}

/** Fails in a browser without WebGPU. `onBroken` hears of it when that happens later. @internal */
export const stageOn = async (
  canvas: HTMLCanvasElement,
  isCalm: boolean,
  onBroken: (error: unknown) => void
): Promise<IceStage> => new IceStage(await gpuOf(), canvas, isCalm, onBroken)
