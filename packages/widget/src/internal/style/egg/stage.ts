/** What happens to the egg: the taps, the waking and the name. Each method is one beat, and says when to make a sound. */
import { gpuOf } from "../../gpu/device.ts"
import { clamp } from "../../look/colour.ts"
import type { Face } from "../../print/card.ts"
import type { Act } from "../../stage/layout.ts"
import { white } from "../../stage/scene.ts"
import { mix, smooth } from "../../stage/spring.ts"
import type { Offset } from "../../stage/theatre.ts"
import { animate, bezier, type Cue, easeOut, Timeline, track, wait } from "../../stage/timeline.ts"
import { beats, rings, score } from "../../stage/wakeScore.ts"
import { poses } from "./layout.ts"
import { hole } from "./plates.ts"
import { EggScene } from "./scene.ts"
import type { Point3 } from "./shape.ts"

/** Where it is hit by somebody without a pointer. */
const spots: ReadonlyArray<Point3> = [
  { x: 0.27, y: 0.38, z: 0.56 },
  { x: -0.3, y: 0.05, z: 0.7 },
  { x: 0.05, y: 0.14, z: 0.74 }
]
/** How far the cracks of each tap go, and how hard the egg takes it. */
const blows = [{ reach: 0.62, power: 0.8 }, { reach: 0.84, power: 1 }, { reach: 0.7, power: 1.3 }] as const
const middle: Point3 = { x: 0, y: hole.y, z: 0.74 }

/** What the shell and the jump do while the light rises. They follow the same clock as the light: see wakeScore.ts. */
const parts = {
  /** How far the cracks have come from the hole. */
  cracks: track([0, 0.7], [1.5, 1.7], [2.35, 3]),
  /** The one that runs all the way round. */
  ring: track([1.05, 0], [2.2, 1]),
  gap: track([0.3, 0], [1.6, 0.3], [beats.burst, 1]),
  /** It gets small, then it is all up. */
  crouch: track([1.75, 1], [2.36, 0.85], [2.53, 1.1], [beats.burst, 1.06], [beats.land, 1])
} as const
const leap = { from: 2.42, high: 44 } as const

/** @internal */
export class EggStage extends EggScene {
  readonly style = "egg"
  private count = 0
  /** Which way the cracks of each hit are growing. The last word counts. */
  private readonly growing = new Map<number, number>()

  /** How often it was hit. */
  get taps(): number {
    return this.count
  }

  override show(act: Act, face: Face): void {
    this.count = 0
    super.show(act, face)
  }

  /**
   * Hits it where a finger is, or somewhere good. Answers how often it was hit.
   */
  crack(at: Offset | null): number {
    const { isCalm, p, s } = this
    const blow = blows[Math.min(this.count, blows.length - 1)] ?? blows[0]
    const point = (at === null ? spots[this.count] : this.pointUnder(at)) ?? middle
    this.count += 1
    this.rest()
    const index = this.egg.shell.hit(point)
    void this.grow(index, this.egg.shell.reachOf(index) + blow.reach)
    this.egg.shell.loosen(point, 0.5, 0.3 + 0.35 * blow.power)
    if (isCalm) return this.count
    // It gives under the finger and stays there for a moment. Then it takes the blow.
    p.press.jump(0.9 * blow.power)
    void wait(0.055).then(() => {
      p.press.target = 0
      p.rock.velocity -= (point.x * 2.3 + Math.sign(point.x || 1) * 0.35) * blow.power
      p.tip.velocity -= (0.35 + point.y * 0.6) * 1.5 * blow.power
      s.thump.velocity += 1.6 * blow.power
    })
    this.jolt(2 * blow.power, 0.12)
    this.chips(point, 9 + this.count * 5, blow.power)
    // The second time, somebody is seen to be in there.
    if (this.count === 2) p.flicker.jump(0.62)
    p.flicker.target = 0

    return this.count
  }

  /** The last tap: a hole breaks out of it, and there they are. */
  async open(on: { readonly fall: () => void }): Promise<void> {
    const { egg: { eyes, shell }, isCalm, p } = this
    this.isOffering = false
    await wait(isCalm ? 0.05 : 0.07)
    on.fall()
    shell.uniforms.uHole.value = 1
    eyes.mesh.isVisible = true
    this.found = 0
    shell.loosen(middle, 0.9, 0.5)
    if (isCalm) shell.spread(0.7)
    else {
      shell.release("hole", 0.9, Math.random)
      this.fade(0, 0.7, { seconds: 0.25, ease: easeOut, onUpdate: (v) => shell.spread(v) })
      this.jolt(3.5, 0.2)
      this.chips(middle, 26, 1.5)
      p.flicker.jump(0.8)
      p.flicker.target = 0
      p.rock.velocity += 0.7
      this.s.thump.velocity -= 2.6
    }
    // Nothing for a moment, and then two eyes in the dark.
    await wait(isCalm ? 0.1 : 0.26)
    this.fade(0, 1, { seconds: 0.45, ease: easeOut, onUpdate: (v) => (this.found = v) })
    await wait(0.34)
    this.pose("asleep")
  }

  /** Puts what is typed on the shell. */
  print(face: Face): void {
    this.isTyping = face.caret !== undefined
    this.egg.print(face)
  }

  /** Asked to wake: it stirs, and knocks from the inside for as long as the wallet takes. */
  override stir(): void {
    if (this.isCalm) return
    const side = Math.random() < 0.5 ? -1 : 1
    this.p.rock.velocity += side * 0.75
    this.p.tip.velocity += 0.4
    this.s.thump.velocity += 1.7
    this.p.flicker.jump(0.5)
    this.p.flicker.target = 0
  }

  /** The wallet said yes, and all of it runs without a stop. */
  async wake(on: {
    readonly eyes: () => void
    readonly turn: () => void
    readonly burst: () => void
    readonly gaze: () => void
  }): Promise<void> {
    if (this.isCalm) return this.wakeCalmly(on)
    const { egg: { eyes, shell }, p, s, unit, wall } = this
    const { uNight } = wall.uniforms
    this.pose("waking")
    p.flicker.jump(0)
    const from = s.size.value / unit
    const full = poses.waking.size
    const settled = poses.naming.size
    // They wake up looking down, and then they see you.
    p.gazeX.jump(-0.35)
    p.gazeY.jump(-0.8)
    const cues: ReadonlyArray<Cue> = [
      ...rings.map((at, i): Cue => [at, () => {
        wall.pulse()
        s.thump.velocity += 1.6
        p.rock.velocity += (i % 2 === 0 ? 1 : -1) * (0.3 + i * 0.12)
        shell.loosen(middle, 1 + i * 0.4, 0.5 + i * 0.16)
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
        s.thump.velocity -= 9
        this.jolt(2.6, 0.16)
      }],
      [beats.gaze, on.gaze]
    ]
    this.wakeUp = new Timeline(cues, beats.end, this.speed, (t) => {
      if (t < beats.burst) {
        this.charge = score.charge(t)
        this.gather = score.gather(t)
        this.tremble = score.tremble(t)
        this.lamp = mix(1, 0.24 + this.charge * 0.12, score.night(t))
        uNight.value = score.night(t)
        s.lids.jump(score.lids(t))
        s.glow.jump(score.glow(t))
        eyes.shineUniforms.uFlare.value = score.flare(t)
        shell.spread(parts.cracks(t))
        shell.uniforms.uRing.value = parts.ring(t)
        shell.uniforms.uGap.value = parts.gap(t)
      }
      this.crouch = parts.crouch(t)
      const up = clamp((t - leap.from) / (beats.land - leap.from))
      this.leap = 4 * up * (1 - up) * leap.high
      const drawn = mix(from, full * 1.06, score.swell(t))
      if (t < beats.land + 0.45) {
        s.size.jump(mix(drawn, settled, smooth(beats.burst, beats.land + 0.4, t)) * unit)
      }
    })
    const isDone = await this.wakeUp.run()
    if (!isDone) return
    this.wakeUp = null
    this.pose("naming")
  }

  /** The name lands: a beat of stillness, then it is pressed on for good. */
  async stamp(hit: () => void): Promise<void> {
    const { uPressed, uSheen } = this.egg.shell.uniforms
    this.isTyping = false
    if (this.isCalm) {
      hit()
      this.pose("awake")
      return
    }
    this.s.dim.target = 0.35
    this.p.label.target = 1.07
    await wait(0.3)
    hit()
    this.pose("awake")
    this.s.dim.jump(0)
    this.p.label.velocity -= 4
    this.s.thump.velocity -= 5
    this.p.tip.velocity += 0.8
    this.jolt(3, 0.2)
    this.wall.pulse()
    this.fade(1, 0, { seconds: 0.45, onUpdate: (v) => (uPressed.value = v) })
    this.fade(0, 1, { seconds: 1, onUpdate: (v) => (uSheen.value = v) })
    this.confetti(54, 760)
    await wait(0.25)
  }

  protected override pose(act: Act, isInstant = false): void {
    super.pose(act, isInstant)
    if (act === "awake") void this.peek()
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
    this.hatch()
    this.s.pop.jump(1)
    on.burst()
    await animate(0, 1, { seconds: 0.5, onUpdate: (v) => (uDay.value = v) })
    this.pose("naming")
    on.gaze()
    await wait(0.3)
  }

  /** All that is over the rim is gone, and somebody stands there. */
  private hatch(): void {
    const { eyes, figure, shell: { uniforms } } = this.egg
    uniforms.uIsOpen.value = 1
    uniforms.uHole.value = 0
    uniforms.uRing.value = 0
    uniforms.uGap.value = 0
    // What is left settles, and its cracks close.
    uniforms.uWide.value = 0.5
    eyes.mesh.isVisible = false
    figure.mesh.isVisible = true
  }

  /** It is at the top of its jump, and the light goes off here. */
  private burst(): void {
    const { egg: { eyes, figure, shell }, p, s } = this
    shell.release("top", 1, Math.random)
    this.hatch()
    eyes.shineUniforms.uFlare.value = 0
    s.pop.jump(0.18)
    s.pop.target = 1
    s.pop.velocity = 7.5
    p.open.target = 1
    this.letGo()
    this.fade(1, 0, {
      seconds: 0.55,
      ease: bezier(0.1, 0.6, 0.3, 1),
      onUpdate: (v) => {
        shell.uniforms.uHeat.value = v
        figure.uniforms.uHeat.value = v
      }
    })
  }

  /** Cracks run most of the way at once, and creep on from there. */
  private async grow(index: number, to: number): Promise<void> {
    const { shell } = this.egg
    const turn = (this.growing.get(index) ?? 0) + 1
    this.growing.set(index, turn)
    const from = shell.reachOf(index)
    const most = mix(from, to, 0.72)
    const move = (a: number, b: number, seconds: number) =>
      this.fade(a, b, {
        seconds,
        ease: easeOut,
        onUpdate: (v) => {
          if (this.growing.get(index) === turn) shell.reach(index, v)
        }
      })
    if (this.isCalm) return move(from, to, 0.01)
    move(from, most, 0.075)
    await wait(0.2)
    move(most, to, 0.5)
  }

  /** Bits of shell that jump off where it was hit. */
  private chips({ x, y, z }: Point3, count: number, power: number): void {
    const { egg: { group: { position, scale } }, unit } = this
    if (this.isCalm) return
    const at = { x: position.x + x * scale.x, y: position.y + y * scale.y }
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = (90 + Math.random() * 330) * power * unit
      this.bits.emit("fleck", {
        x: at.x + Math.cos(a) * 9 * unit,
        y: at.y + Math.sin(a) * 9 * unit,
        z: position.z + z * scale.z,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + 130 * unit,
        size: (2.4 + Math.random() * (i % 5 === 0 ? 8 : 4)) * unit,
        life: 0.5 + Math.random() * 0.55,
        drag: 1.6,
        gravity: 1250
      }, i % 3 === 0 ? white : this.foil)
    }
  }
}

/** Fails in a browser without WebGPU. `onBroken` hears of it when that happens later. @internal */
export const stageOn = async (
  canvas: HTMLCanvasElement,
  isCalm: boolean,
  onBroken: (error: unknown) => void
): Promise<EggStage> => new EggStage(await gpuOf(), canvas, isCalm, onBroken)
