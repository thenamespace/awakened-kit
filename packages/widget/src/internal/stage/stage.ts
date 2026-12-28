/** What happens on the stage: the tear, the waking and the name. Each method is one beat, and says when to make a sound. */
import { gpuOf } from "../gpu/device.ts"
import { clamp, type Rgb } from "../look/colour.ts"
import type { Face } from "../print/card.ts"
import { pack } from "../print/measures.ts"
import { type Act, poses } from "./layout.ts"
import { Scene } from "./scene.ts"
import { mix, smooth } from "./spring.ts"
import { animate, bezier, type Cue, easeOut, Timeline, wait } from "./timeline.ts"
import { beats, rings, score } from "./wakeScore.ts"

/** A place on the stage, and how tall a thing is there. @internal */
export interface Spot {
  readonly x: number
  readonly y: number
  readonly h: number
}

const white: Rgb = [1, 1, 1]
const leaving = bezier(0.5, 0, 0.2, 1)
/** How far it turns back before it turns round. */
const windUp = 0.24

/** @internal */
export class Stage extends Scene {
  /** Which showing had its peek. */
  private peeked = -1

  /** Comes up out of the button that called it, or out of the pack that was picked. With `null` it stands there already. */
  async enter(from: Spot | null): Promise<void> {
    if (this.isCalm || from === null) {
      this.isOffering = !this.isCalm && this.act === "sealed"
      return
    }
    const { s } = this
    this.isOffering = false
    const at = this.toWorld(from.x, from.y)
    const isPack = this.act === "sealed"
    const [x, y, size] = isPack ? [s.packX, s.packY, s.packSize] : [s.x, s.y, s.size]
    const [toY, toSize] = [y.target, size.target]
    x.jump(at.x)
    y.jump(at.y)
    size.jump(isPack ? from.h / (pack.h * this.packUnit) : from.h)
    x.target = 0
    y.target = toY
    size.target = toSize
    s.roll.jump(0.14)
    s.roll.target = 0
    s.tiltX.jump(-0.9)
    await wait(0.45)
    this.isOffering = this.act === "sealed"
  }

  /** Goes back into the button, whatever there is to put away. */
  async leave(to: Spot): Promise<void> {
    this.wakeUp?.stop()
    this.wakeUp = null
    this.tremble = 0
    this.charge = 0
    const { s, wall: { uniforms: { uDay, uNight } } } = this
    const at = this.toWorld(to.x, to.y)
    const isPack = this.act === "sealed" && this.stripFlight === null
    const [x, y, size] = isPack ? [s.packX, s.packY, s.packSize] : [s.x, s.y, s.size]
    const from = {
      x: x.value,
      y: y.value,
      size: size.value,
      night: uNight.value,
      day: uDay.value,
      turn: s.turn.value
    }
    const full = isPack ? to.h / (pack.h * this.packUnit) : to.h
    // Face up once it has been woken, and never showing its face before.
    const side = this.act === "naming" || this.act === "awake" ? 0 : Math.PI
    const turn = side + Math.round((from.turn - side) / (Math.PI * 2)) * Math.PI * 2
    this.isOffering = false
    this.lamp = 1
    this.isTearing = false
    s.tear.target = 0
    s.seam.target = 0
    s.dim.target = 0
    this.isLeaving = true
    await animate(0, 1, {
      seconds: this.isCalm ? 0.01 : 0.44,
      ease: leaving,
      onUpdate: (t) => {
        x.jump(mix(from.x, at.x, t))
        // It hops over the edge of the button instead of sliding under it.
        y.jump(mix(from.y, at.y, t) + Math.sin(t * Math.PI) * 34 * this.unit)
        size.jump(mix(from.size, full, t))
        if (!isPack) s.turn.jump(mix(from.turn, turn, t))
        uNight.value = from.night * (1 - t)
        if (from.day > 0) this.halo = 1 - t
      }
    })
  }

  /** Reached with the keyboard: it comes forward a little, in place of an outline. */
  attend(isOn: boolean): void {
    if (this.act === "sealed") this.s.push.target = isOn ? 0.7 : 0
  }

  /** A finger is on the seam: the pack leans in and the room starts to dim. */
  holdTear(): void {
    this.isOffering = false
    this.isTearing = true
    this.s.push.target = 1
    this.s.seam.target = 1
  }

  /** Let go too early: the light goes back up and the strip lies down again. */
  dropTear(): void {
    this.isOffering = !this.isCalm
    this.isTearing = false
    this.s.push.target = 0
    this.s.seam.target = 0
    this.s.dim.target = 0
    this.s.tear.target = 0
  }

  /** Follows a finger along the seam. `p` runs from 0 to 1. */
  tear(p: number, speed: number, side: 1 | -1 = 1): void {
    this.side = side
    this.s.tear.target = p
    this.s.packX.velocity += speed * 13 * side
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
  async open(on: { readonly snap: () => void; readonly slide: () => void; readonly land: () => void }): Promise<void> {
    const { s, seam: { uniforms: { uFlash, uLine } }, unit } = this
    this.isTearing = false
    this.isOffering = false
    s.tear.target = 1.02
    await wait(this.isCalm ? 0.05 : 0.07)
    on.snap()
    s.dim.jump(0)
    s.seam.target = 0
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
    s.x.jump(s.packX.value)
    s.y.jump(s.packY.value - 12 * unit)
    s.z.jump(-16)
    on.slide()
    s.push.target = 0
    s.y.target = 96 * unit
    s.packY.target = -(this.root.h / 2 + pack.h * 0.62 * this.packUnit)
    await wait(0.46)
    this.pose("asleep")
    on.land()
  }

  /** Puts what is typed on the card. */
  print(face: Face): void {
    this.isTyping = face.caret !== undefined
    this.card.print(face)
  }

  /** Each key: a tap felt through the card. */
  tapKey(): void {
    if (!this.isCalm) this.s.thump.velocity += 0.4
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

  /** It stays as it is, without a name. */
  settle(): void {
    this.isTyping = false
    this.pose("awake")
  }

  /** Asked to wake: it stirs, and sleeps on until the wallet answers. */
  stir(): void {
    if (!this.isCalm) this.s.thump.velocity -= 3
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
    const { card: { shine, uniforms: { uHeat } }, s, wall } = this
    const { uDay, uFlash } = wall.uniforms
    const strength = Math.min(1, this.look?.appearance.light.strength ?? 1)
    this.lamp = 1
    s.glow.jump(0)
    shine.uFlare.value = 0
    s.pop.target = 1
    s.pop.velocity = 5
    this.jolt(5, 0.3)
    this.confetti(26, 1500)
    this.sparks(s.x.value, s.y.value, 64, 1700)
    wall.pulse()
    // All it had drawn in goes back out, and thins as it goes.
    this.fade(this.charge, 0, { seconds: 0.6, ease: easeOut, onUpdate: (v) => (this.charge = v) })
    this.fade(this.gather, -1, { seconds: 0.12, ease: easeOut, onUpdate: (v) => (this.gather = v) })
    this.fade(1, 0, { seconds: 0.6, ease: bezier(0.1, 0.6, 0.3, 1), onUpdate: (v) => (uHeat.value = v) })
    this.fade(0.9 * strength, 0, {
      seconds: 0.5,
      ease: bezier(0.1, 0.7, 0.3, 1),
      onUpdate: (v) => (uFlash.value = v)
    })
    this.fade(0, 1, { seconds: 0.7, ease: bezier(0.16, 0.8, 0.3, 1), onUpdate: (v) => (uDay.value = v) })
  }

  /** Moves a light by itself, unless another act has begun. */
  private fade(from: number, to: number, options: Parameters<typeof animate>[2]): void {
    const { showing } = this
    void animate(from, to, {
      ...options,
      onUpdate: (value) => {
        if (showing === this.showing) options.onUpdate(value)
      }
    })
  }

  private fleck(i: number, bit: Parameters<Stage["bits"]["emit"]>[1]): void {
    this.bits.emit(i % 3 === 0 ? "glint" : "fleck", bit, Math.floor(i) % 2 === 0 ? this.foil : white)
  }

  /** Where the pointer is, in the stage's pixels, or `null` when it leaves. */
  setPointer(at: { readonly x: number; readonly y: number } | null): void {
    this.pointer.isOver = at !== null
    if (at === null) return
    this.pointer.x = clamp(at.x / this.root.w) * 2 - 1
    this.pointer.y = clamp(at.y / this.root.h) * 2 - 1
  }

  /** Turns the card with the finger, one to one. */
  dragCard(dx: number, dy: number): void {
    this.s.turn.jump(this.s.turn.value + dx * 0.0115)
    this.s.tiltX.jump(clamp(this.s.tiltX.value + dy * 0.006, -0.7, 0.7))
  }

  /** Lets go. A flick carries it to the next face. */
  releaseCard(vx: number): void {
    const { turn } = this.s
    const landing = turn.value + vx * 0.0115 * 0.22
    turn.velocity = vx * 0.0115
    turn.target = Math.round(landing / Math.PI) * Math.PI
  }

  turnOver(): void {
    this.s.turn.target = Math.round(this.s.turn.target / Math.PI) * Math.PI + Math.PI
  }

  /** The back shows, or is on its way. */
  get isTurned(): boolean {
    return Math.cos(this.s.turn.target) < 0
  }

  protected override pose(act: Act, isInstant = false): void {
    super.pose(act, isInstant)
    // Another size of the window poses it again, and once is enough.
    if (act !== "awake" || this.peeked === this.showing) return
    this.peeked = this.showing
    void this.peek()
  }

  /** Turns a little and back, so somebody sees that there is another side. */
  private async peek(): Promise<void> {
    const { showing, s: { turn } } = this
    await wait(1.7)
    if (this.isCalm || showing !== this.showing || turn.target !== 0 || Math.abs(turn.value) > 0.05) return
    turn.target = -0.75
    await wait(0.42)
    // Somebody may have taken over.
    if (turn.target === -0.75) turn.target = 0
  }
}

/** Fails in a browser without WebGPU. `onBroken` hears of it when that happens later. @internal */
export const stageOn = async (
  canvas: HTMLCanvasElement,
  isCalm: boolean,
  onBroken: (error: unknown) => void
): Promise<Stage> => new Stage(await gpuOf(), canvas, isCalm, onBroken)
