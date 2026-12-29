/** What happens to the ice: the rubbing, the thaw and the name. Each method is one beat, and says when to make a sound. */
import { gpuOf } from "../../gpu/device.ts"
import { clamp, type Rgb } from "../../look/colour.ts"
import type { Face } from "../../print/card.ts"
import type { Act } from "../../stage/layout.ts"
import { mix, smooth } from "../../stage/spring.ts"
import type { Offset } from "../../stage/theatre.ts"
import { animate, bezier, type Cue, easeOut, Timeline, track, wait } from "../../stage/timeline.ts"
import { beats as light, rings as pulses, score } from "../../stage/wakeScore.ts"
import { letters, level, poses } from "./layout.ts"
import { IceScene } from "./scene.ts"
import { finger as wide, type Spot } from "./wipe.ts"

const powder: Rgb = [0.93, 0.97, 1]
/** How much of the picture has to be wiped. The rest melts by itself. */
const enough = 0.42
/** The way of a finger for somebody who has none on it, and how long it takes. */
const sweep = {
  seconds: 0.95,
  way: [{ x: -0.5, y: 0.5 }, { x: 0.5, y: 0.38 }, { x: -0.48, y: 0.06 }, { x: 0.5, y: -0.08 }, { x: -0.3, y: -0.42 }]
} as const
/** How far the splits go for each time it creaks, and how far they get while the wallet waits. */
const strain = { step: 0.1, most: 0.42 } as const

/**
 * The thaw, in seconds from the wallet's yes. It breaks when the light does in every style, because the sound that rises is as long as that.
 * Then time nearly stops, and goes on again when it starts to rain.
 */
const beats = {
  burst: light.burst,
  still: light.burst + 0.3,
  rain: light.burst + 1.25,
  name: light.burst + 1.7,
  gaze: light.burst + 1.9,
  end: light.burst + 2.5
} as const
/** How far the eye goes round while everything hangs in the air, in radians. */
const round = 0.85

/** How each part moves. Nothing goes down before the burst. */
const parts = {
  heat: track([0, 0.06], [1.4, 0.3], [2.2, 0.62], [beats.burst, 1.25]),
  /** The colours come back from the middle of the picture. */
  thaw: track([0.15, 0.05], [2.3, 1.25]),
  aurora: track([0.3, 0], [beats.burst, 0.34], [beats.burst + 0.9, 1.15], [beats.end, 1]),
  size: track([0, 0], [2.2, 1]),
  /** It goes on turning slowly, and comes to rest with its front to the eye. */
  orbit: bezier(0.2, 0.34, 0.5, 1),
  rise: bezier(0.2, 0.9, 0.3, 1)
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
    const { ice: { ring, uniforms, wipe }, isCalm, p, s } = this
    this.isOffering = false
    p.leanX.target = 0
    p.leanY.target = 0
    on.clear()
    const seconds = isCalm ? 0.3 : 1.15
    this.fade(uniforms.uMelt.value, 1, { seconds, ease: easeOut, onUpdate: (v) => (uniforms.uMelt.value = v) })
    this.fade(uniforms.uWet.value, 0.9, { seconds: 0.5, onUpdate: (v) => (uniforms.uWet.value = v) })
    if (!isCalm) {
      for (let i = 0; i < 6; i++) {
        wipe.drip(
          { x: (i - 2.5) * 0.24 + (Math.random() - 0.5) * 0.2, y: 0.4 - Math.random() * 0.8 },
          0.026 + Math.random() * 0.016
        )
      }
      p.bob.velocity -= 0.22
      ring({ x: 0, z: 0.1 }, 0.8)
      // It lights up from inside as the last of the frost goes.
      p.flicker.jump(0)
      p.flicker.velocity = 1.6
    }
    await wait(isCalm ? 0.3 : 0.7)
    this.isHeld = false
    s.dim.target = 0
    this.fade(0.9, 0.4, { seconds: 2.2, onUpdate: (v) => (uniforms.uWet.value = v) })
    this.pose("asleep")
  }

  /** Puts what is typed on the water. */
  print(face: Face): void {
    this.isTyping = face.caret !== undefined
    this.ice.print(face)
  }

  /** Asked to wake: it creaks, and splits a little further for as long as the wallet takes. */
  override stir(): void {
    if (this.isCalm) return
    const { ice, p } = this
    this.jolt(1.6, 0.14)
    p.swing.velocity += (Math.random() < 0.5 ? -1 : 1) * 0.12
    p.bob.velocity -= 0.1
    p.flicker.jump(0.34)
    p.flicker.target = 0
    const from = this.cracked
    this.cracked = Math.min(strain.most, (from || 0.12) + strain.step * (from > 0.3 ? 0.4 : 1))
    this.crackTo(from, this.cracked, 0.12)
    ice.ring({ x: 0, z: 0.1 }, 0.7)
    this.chips(5, 0.8)
  }

  /** The wallet said yes, and all of it runs without a stop. */
  async wake(on: {
    /** Another crack runs through it, so many dB louder than the first. */
    readonly split: (trim: number) => void
    readonly burst: () => void
    /** Everything that hung in the air comes down. */
    readonly rain: () => void
    readonly gaze: () => void
  }): Promise<void> {
    if (this.isCalm) return this.wakeCalmly(on)
    const { ice, p, s, scale } = this
    const { uniforms } = ice
    this.pose("waking")
    p.flicker.target = 0
    const start = Math.max(0.12, this.cracked)
    /** The splits jump with each pulse of light, and creep in between. */
    const far = [0.16, 0.4, 0.7, 1]
    const cues: ReadonlyArray<Cue> = [
      ...pulses.map((at, i): Cue => [at, () => {
        on.split(1 + i * 2)
        ice.ring({ x: 0, z: 0.1 }, 0.8 + i * 0.15)
        this.jolt(1.4 + i * 0.7, 0.16)
        p.swing.velocity += (i % 2 === 0 ? 1 : -1) * 0.09
        const to = mix(start, 1.1, far[i] ?? 1)
        this.crackTo(this.cracked, to, 0.16)
        this.cracked = to
        this.chips(5 + i * 4, 0.8 + i * 0.2)
      }]),
      [beats.burst, () => {
        on.burst()
        this.burst()
      }],
      [beats.rain, on.rain],
      [beats.name, () => {
        p.named.target = 1
        ice.ring({ x: 0, z: letters.z }, 0.7)
      }],
      [beats.gaze, on.gaze]
    ]
    this.wakeUp = new Timeline(cues, beats.end, this.speed, (t) => {
      p.aurora.jump(parts.aurora(t))
      if (t < beats.burst) {
        this.tremble = score.tremble(t) * 0.8
        this.heat = parts.heat(t)
        uniforms.uThaw.value = parts.thaw(t)
        s.size.jump(mix(poses.asleep.size, poses.waking.size, parts.size(t)) * 2 * scale)
        return
      }
      const done = clamp((t - beats.burst) / (beats.end - beats.burst))
      this.orbit = round * (parts.orbit(done) - 1)
      this.rain = Math.max(0, t - beats.rain)
      const up = parts.rise(clamp((t - beats.burst) / 1.5))
      s.y.jump(mix(poses.waking.y, poses.naming.y, up) * scale)
      // It comes out of the light small, and grows to what it is.
      s.size.jump(poses.naming.size * mix(0.8, 1, up) * 2 * scale)
    })
    const isDone = await this.wakeUp.run()
    if (!isDone) return
    this.wakeUp = null
    this.orbit = 0
    this.pose("naming")
  }

  /** The name lands: a beat of stillness, then light runs through it and it is there for good. */
  async stamp(hit: () => void): Promise<void> {
    const { ice: { drops, ring, uniforms }, p, s } = this
    this.isTyping = false
    if (this.isCalm) {
      hit()
      this.pose("awake")
      return
    }
    s.push.target = 0.6
    await wait(0.3)
    hit()
    this.pose("awake")
    s.push.velocity -= 5
    p.bob.velocity += 0.16
    p.aurora.jump(1.5)
    p.aurora.target = 1
    ring({ x: 0, z: letters.z }, 1)
    ring({ x: 0, z: letters.z - 0.3 }, 0.6)
    this.fade(1, 0, { seconds: 1, ease: easeOut, onUpdate: (v) => (uniforms.uWritten.value = v) })
    // Water jumps up along the letters.
    for (let i = 0; i < 26; i++) {
      drops.jump(
        { x: ((i + Math.random()) / 26 - 0.5) * 1.5, y: level + 0.02, z: letters.z + 0.05 },
        0.007 + Math.random() * 0.011
      )
    }
    await wait(0.25)
  }

  protected override pose(act: Act, isInstant = false): void {
    super.pose(act, isInstant)
    if (act === "awake") void this.peek()
  }

  private rubTo(to: Spot, speed: number): boolean {
    const { finger: last, ice: { uniforms, wipe }, isCalm, p, unit } = this
    const from = last ?? to
    this.finger = to
    this.wiped = wipe.rub(from, to)
    uniforms.uWet.value = Math.max(uniforms.uWet.value, Math.min(0.8, this.wiped * 2))
    p.leanY.target = clamp(to.x, -1, 1) * 0.12
    p.leanX.target = -clamp(to.y, -1, 1) * 0.09
    if (isCalm) return this.wiped > enough
    // Frost comes off as powder, more of it the faster it goes.
    this.powdered += Math.hypot(to.x - from.x, to.y - from.y) * 26
    for (; this.powdered > 1; this.powdered--) {
      const a = Math.random() * Math.PI * 2
      this.bits.emit("dot", {
        ...this.onStage({ x: to.x + Math.cos(a) * wide * 0.8, y: to.y + Math.sin(a) * wide * 0.8 }),
        vx: (Math.random() - 0.5) * 70 * unit + (to.x - from.x) * 900 * unit,
        vy: Math.random() * 60 * unit + (to.y - from.y) * 700 * unit,
        size: (2 + Math.random() * 4) * unit,
        life: 0.5 + Math.random() * 0.6,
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
    const { ice: { uniforms: { uAt, uSize } }, scale } = this

    return { x: (uAt.value.x + x * uSize.value) * scale, y: (uAt.value.y + y * uSize.value) * scale, z: 0.5 * scale }
  }

  /** A split runs at once. Ice does not creep. */
  private crackTo(from: number, to: number, seconds: number): void {
    const { uCrack } = this.ice.uniforms
    this.fade(from, to, { seconds, ease: easeOut, onUpdate: (v) => (uCrack.value = Math.max(uCrack.value, v)) })
  }

  /** Splinters jump off one of its sides, and fall in the water. */
  private chips(count: number, power: number): void {
    const { ice: { shards, uniforms: { uAt } } } = this
    const side = Math.random() < 0.5 ? -1 : 1
    shards.chip({ x: uAt.value.x + side * 0.7, y: uAt.value.y + (Math.random() - 0.2) * 0.8, z: 0.4 }, count, power)
  }

  /** Without movement: a light comes up in it, and when that is gone there is the crystal. */
  private async wakeCalmly(on: { readonly burst: () => void; readonly gaze: () => void }): Promise<void> {
    const { uGlow } = this.ice.uniforms
    this.act = "waking"
    await animate(0, 1.4, { seconds: 0.6, onUpdate: (v) => (uGlow.value = v) })
    on.burst()
    this.ice.reset(true)
    this.pose("naming", true)
    await animate(1.4, 0, { seconds: 0.7, onUpdate: (v) => (uGlow.value = v) })
    on.gaze()
    await wait(0.3)
  }

  /** It cannot hold the light any more. The block is in pieces, and the crystal that was in it is there. */
  private burst(): void {
    const { ice, p, s } = this
    const { uniforms } = ice
    const { x, y } = uniforms.uAt.value
    ice.reset(true)
    ice.shards.burst({ x, y, z: 0 }, ice.colours(), Math.random)
    this.act = "naming"
    this.cracked = 0
    this.heat = 0
    this.tremble = 0
    this.rain = 0
    s.roll.jump(0)
    p.swing.jump(0)
    p.flicker.jump(0)
    this.jolt(4, 0.26)
    for (const [power, z] of [[1.6, 0], [1.1, 0.4], [0.9, -0.5]] as const) ice.ring({ x: 0, z }, power)
    this.fade(3.4, 0, { seconds: 0.8, ease: bezier(0.1, 0.7, 0.3, 1), onUpdate: (v) => (uniforms.uGlow.value = v) })
    // It is wet, and dries.
    this.fade(0.9, 0, { seconds: 3.2, onUpdate: (v) => (uniforms.uWet.value = v) })
  }
}

/** Fails in a browser without WebGPU. `onBroken` hears of it when that happens later. @internal */
export const stageOn = async (
  canvas: HTMLCanvasElement,
  isCalm: boolean,
  onBroken: (error: unknown) => void
): Promise<IceStage> => new IceStage(await gpuOf(), canvas, isCalm, onBroken)
