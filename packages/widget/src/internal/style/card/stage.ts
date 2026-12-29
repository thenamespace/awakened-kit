/** What happens on the stage: the tear, the waking and the name. Each method is one beat, and says when to make a sound. */
import { gpuOf } from "../../gpu/device.ts"
import { clamp } from "../../look/colour.ts"
import type { Face } from "../../print/card.ts"
import { pack } from "../../print/measures.ts"
import type { Act, Spot } from "../../stage/layout.ts"
import { white } from "../../stage/scene.ts"
import { mix, smooth } from "../../stage/spring.ts"
import { animate, bezier, type Cue, easeOut, Timeline, wait } from "../../stage/timeline.ts"
import { beats, rings, score } from "../../stage/wakeScore.ts"
import { poses } from "./layout.ts"
import { CardScene } from "./scene.ts"

/** How far it turns back before it turns round. */
const windUp = 0.24

/** @internal */
export class CardStage extends CardScene {
  readonly style = "card"
  override leave(to: Spot): Promise<void> {
    this.p.tear.target = 0
    this.p.seam.target = 0

    return super.leave(to)
  }

  /** A finger is on the seam: the pack leans in and the room starts to dim. */
  holdTear(): void {
    this.isOffering = false
    this.isHeld = true
    this.s.push.target = 1
    this.p.seam.target = 1
  }

  /** Let go too early: the light goes back up and the strip lies down again. */
  dropTear(): void {
    this.isOffering = !this.isCalm
    this.isHeld = false
    this.s.push.target = 0
    this.p.seam.target = 0
    this.s.dim.target = 0
    this.p.tear.target = 0
  }

  /** Follows a finger along the seam. `p` runs from 0 to 1. */
  tear(p: number, speed: number, side: 1 | -1 = 1): void {
    this.side = side
    this.p.tear.target = p
    this.p.x.velocity += speed * 13 * side
    if (this.isCalm) return
    const at = this.tearPoint(p)
    for (let i = 0; i < Math.min(3, Math.floor(speed * 2.4 + Math.random() * 0.8)); i++) {
      this.fleck(i, {
        ...at,
        vx: (Math.random() - 0.35) * 220 * side,
        vy: 60 + Math.random() * 230,
        size: (i % 3 === 0 ? 9 : 3) + Math.random() * 4,
        life: 0.45 + Math.random() * 0.45,
        gravity: 760
      })
    }
  }

  /** The strip gives: a flare, it flies, the pack sinks and the card rises, face down. */
  async open(on: { readonly snap: () => void; readonly slide: () => void }): Promise<void> {
    const { p, s, seam: { uniforms: { uFlash, uLine } }, unit } = this
    this.isHeld = false
    this.isOffering = false
    p.tear.target = 1.02
    await wait(this.isCalm ? 0.05 : 0.07)
    on.snap()
    s.dim.jump(0)
    p.seam.target = 0
    this.stripFlight = { vx: 105 * this.side, vy: 400, spin: -3.8 * this.side, age: 0 }
    if (!this.isCalm) {
      this.fade(1, 0, { seconds: 0.11, ease: easeOut, onUpdate: (v) => (uFlash.value = v) })
      this.fade(1, 0, { seconds: 0.34, ease: bezier(0.3, 0, 0.7, 1), onUpdate: (v) => (uLine.value = v) })
      this.jolt(3.5, 0.2)
      const at = this.tearPoint(0.5)
      for (let i = 0; i < 26; i++) {
        this.fleck(i * 3 / 4, {
          x: at.x + (Math.random() - 0.5) * 250 * unit,
          y: at.y,
          vx: (Math.random() - 0.5) * 420 * unit,
          vy: (120 + Math.random() * 520) * unit,
          size: (i % 4 === 0 ? 14 : 4 + Math.random() * 5) * unit,
          life: 0.6 + Math.random() * 0.7,
          drag: 2,
          gravity: 620
        })
      }
    }
    // Nothing for a moment. The mouth is open and you can almost see in.
    await wait(this.isCalm ? 0.1 : 0.3)
    this.card.group.isVisible = true
    s.turn.jump(Math.PI)
    s.size.jump(pack.h * 0.86 * this.packUnit)
    s.x.jump(p.x.value)
    s.y.jump(p.y.value - 12 * unit)
    s.z.jump(-16)
    on.slide()
    s.push.target = 0
    s.y.target = 96 * unit
    p.y.target = -(this.root.h / 2 + pack.h * 0.62 * this.packUnit)
    await wait(0.46)
    this.pose("asleep")
  }

  /** Puts what is typed on the card. */
  print(face: Face): void {
    this.isTyping = face.caret !== undefined
    this.card.print(face)
  }

  /** The name lands: a beat of stillness, then it is pressed in for good. */
  async stamp(hit: () => void): Promise<void> {
    const { uSheen, uStamp } = this.card.uniforms
    this.isTyping = false
    if (this.isCalm) {
      hit()
      this.pose("awake")
      return
    }
    this.s.dim.target = 0.35
    this.s.size.target *= 1.05
    await wait(0.3)
    hit()
    this.pose("awake")
    this.s.dim.jump(0)
    this.s.size.velocity -= 1500 * this.unit
    this.jolt(3, 0.2)
    this.wall.pulse()
    this.fade(0, 1, { seconds: 0.5, onUpdate: (v) => (uStamp.value = v) })
    this.fade(0, 1, { seconds: 1, onUpdate: (v) => (uSheen.value = v) })
    this.confetti(54, 760)
    await wait(0.25)
  }

  /** The wallet said yes, and all of it runs without a stop. */
  async wake(on: {
    readonly eyes: () => void
    readonly turn: () => void
    readonly burst: () => void
    readonly gaze: () => void
  }): Promise<void> {
    if (this.isCalm) return this.wakeCalmly(on)
    const { card: { rim, shine, uniforms: { uSheen } }, s, unit, wall } = this
    const { uNight } = wall.uniforms
    this.pose("waking")
    const from = s.size.value / unit
    const full = poses.waking.size
    const settled = poses.naming.size
    const cues: ReadonlyArray<Cue> = [
      ...rings.map((at): Cue => [at, () => {
        wall.pulse()
        s.thump.velocity += 1.6
      }]),
      [beats.eyes, on.eyes],
      [beats.burst - 0.38, on.turn],
      [beats.burst, () => {
        on.burst()
        this.burst()
      }],
      [beats.gaze, () => {
        on.gaze()
        this.fade(0, 1, { seconds: 1, onUpdate: (v) => (uSheen.value = v) })
      }]
    ]
    this.wakeUp = new Timeline(cues, beats.end, this.speed, (t) => {
      if (t < beats.burst) {
        this.charge = score.charge(t)
        this.gather = score.gather(t)
        this.tremble = score.tremble(t)
        this.lamp = mix(1, 0.2 + this.charge * 0.12, score.night(t))
        uNight.value = score.night(t)
        rim.uFull.value = score.rim(t) * 1.04
        rim.uPower.value = smooth(0, 0.05, score.rim(t)) * (0.6 + 0.4 * this.charge)
        s.lids.jump(score.lids(t))
        s.glow.jump(score.glow(t))
        shine.uFlare.value = score.flare(t)
      }
      const turned = score.turn(clamp((t - beats.flip) / (beats.land + 0.05 - beats.flip)))
      s.turn.jump(mix(Math.PI + windUp * smooth(beats.crouch, beats.flip, t), 0, turned))
      s.z.jump(mix(20, 40, turned) + 80 * Math.sin(turned * Math.PI))
      // It comes out of the turn a little large, and eases down to where it stays.
      const drawn = mix(mix(from, full * 1.1, score.swell(t)), full * 0.9, score.drawIn(t))
      const large = mix(settled * 1.12, settled, smooth(beats.land - 0.08, beats.land + 0.42, t))
      if (t < beats.land + 0.45) s.size.jump(mix(drawn, large, turned) * unit)
    })
    const isDone = await this.wakeUp.run()
    if (!isDone) return
    this.wakeUp = null
    this.pose("naming")
    this.card.setAwake(true)
  }

  /** Without movement: the light goes down, the eyes open, and it comes up on the face. */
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
    this.s.turn.jump(0)
    on.burst()
    await animate(0, 1, { seconds: 0.5, onUpdate: (v) => (uDay.value = v) })
    this.pose("naming")
    this.card.setAwake(true)
    on.gaze()
    await wait(0.3)
  }

  /** The card is edge-on, so its face changes here, and the light goes off here. */
  private burst(): void {
    const { card: { shine, uniforms: { uHeat } }, s } = this
    shine.uFlare.value = 0
    s.pop.target = 1
    s.pop.velocity = 5
    this.letGo()
    this.fade(1, 0, { seconds: 0.6, ease: bezier(0.1, 0.6, 0.3, 1), onUpdate: (v) => (uHeat.value = v) })
  }

  private fleck(i: number, bit: Parameters<CardStage["bits"]["emit"]>[1]): void {
    this.bits.emit(i % 3 === 0 ? "glint" : "fleck", bit, Math.floor(i) % 2 === 0 ? this.foil : white)
  }

  protected override pose(act: Act, isInstant = false): void {
    super.pose(act, isInstant)
    if (act === "awake") void this.peek()
  }
}

/** Fails in a browser without WebGPU. `onBroken` hears of it when that happens later. @internal */
export const stageOn = async (
  canvas: HTMLCanvasElement,
  isCalm: boolean,
  onBroken: (error: unknown) => void
): Promise<CardStage> => new CardStage(await gpuOf(), canvas, isCalm, onBroken)
