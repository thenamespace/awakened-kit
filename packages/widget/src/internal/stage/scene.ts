/** What every style can do: come in and go out, breathe, turn over and let its light go. A style puts its own objects in and says how they move. */
import { clamp, type Rgb, toRgb } from "../look/colour.ts"
import type { Face } from "../print/card.ts"
import type { Act, Spot } from "./layout.ts"
import { flights } from "./particles.ts"
import { mix, Spring } from "./spring.ts"
import { type Offset, Theatre } from "./theatre.ts"
import { animate, bezier, easeOut, type Timeline, wait } from "./timeline.ts"

/** The colours shaders read are written as they are, so they match the page around them. @internal */
export const white: Rgb = [1, 1, 1]

const leaving = bezier(0.5, 0, 0.2, 1)

/** What the light behind it falls on. @internal */
export interface Shadow {
  readonly at: Offset
  readonly half: { readonly w: number; readonly h: number }
  /** 1 seen from the front, 0 from its edge. */
  readonly turn: number
  /** How round its corners are. */
  readonly round: number
}

/** What comes out of the button and goes back in: where it is, and how large. `full` is how tall it is at a size of 1. @internal */
export interface Held {
  readonly x: Spring
  readonly y: Spring
  readonly size: Spring
  readonly full: number
}

/** @internal */
export abstract class Scene extends Theatre {
  protected act: Act = "sealed"
  protected time = 0

  // Everything a hand or a step can push goes through a spring.
  protected readonly s = {
    x: new Spring(0, 0.5, 0.85),
    y: new Spring(0, 0.55, 0.8),
    z: new Spring(0, 0.5, 1),
    size: new Spring(1, 0.5, 0.74),
    tiltX: new Spring(0, 0.4, 0.8),
    tiltY: new Spring(0, 0.4, 0.8),
    turn: new Spring(0, 0.7, 0.72),
    lids: new Spring(0, 0.3, 0.8),
    glow: new Spring(0, 0.3, 1),
    thump: new Spring(0, 0.28, 0.42),
    // How far the figure stands out.
    pop: new Spring(0, 0.5, 0.72),
    roll: new Spring(0, 0.7, 0.62),
    // Room light.
    dim: new Spring(0, 1.1, 1),
    push: new Spring(0, 0.5, 0.86)
  }
  /** Counts what was put on the stage, so a light left over from the last act does not reach into this one. */
  protected showing = 0
  /** Which showing had its peek. */
  private peeked = -1
  /** The move is shown only while nobody is making it. */
  protected isOffering = false
  /** The fingertip that shows the move. */
  mark: HTMLElement | null = null
  protected charge = 0
  /** 1: the light is drawn in. 0: it streams out. -1: it is let go. */
  protected gather = 0
  private flow = 0
  protected lamp = 1
  protected tremble = 0
  private quake = { x: 0, y: 0, left: 0, length: 1, power: 0, next: 0 }
  /** A finger is down, and the room dims under it. */
  protected isHeld = false
  protected isTyping = false
  /** 0 to 1: how much of the burst of colour is left as it closes. */
  private halo = 1
  protected isLeaving = false
  protected wakeUp: Timeline | null = null
  protected pointer = { x: 0, y: 0, isOver: false }

  /** Where things are after `dt` seconds. */
  protected abstract move(dt: number, shake: Offset): void
  protected abstract get springs(): ReadonlyArray<Spring>
  protected abstract get shadow(): Shadow
  protected abstract get held(): Held
  /** Settles the scene for an act. `isInstant` skips the springs. */
  protected abstract pose(act: Act, isInstant?: boolean): void

  protected override resized(): void {
    if (this.wakeUp === null) this.pose(this.act, true)
  }

  override destroy(): void {
    this.wakeUp?.stop()
    super.destroy()
  }

  /** Puts an act on the stage, with nothing left over from the last. */
  show(act: Act, _face: Face): void {
    this.showing++
    this.wakeUp?.stop()
    this.wakeUp = null
    this.charge = 0
    this.gather = 0
    this.lamp = 1
    this.tremble = 0
    this.quake.left = 0
    this.isHeld = false
    this.isTyping = false
    this.halo = 1
    this.isLeaving = false
    this.isOffering = false
    this.bits.clear()
    const wall = this.wall.uniforms
    wall.uNight.value = 0
    wall.uDay.value = act === "naming" || act === "awake" ? 1 : 0
    wall.uCharge.value = 0
    wall.uFlash.value = 0
  }

  /** Comes up out of the button that called it, or out of the picture that was picked. With `null` it stands there already. */
  async enter(from: Spot | null): Promise<void> {
    if (this.isCalm || from === null) {
      this.isOffering = !this.isCalm && this.act === "sealed"
      return
    }
    const { held: { full, size, x, y }, s } = this
    this.isOffering = false
    const at = this.toWorld(from.x, from.y)
    const [toY, toSize] = [y.target, size.target]
    x.jump(at.x)
    y.jump(at.y)
    size.jump(from.h / full)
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
    const { held: { full, size, x, y }, s, wall: { uniforms: { uDay, uNight } } } = this
    const at = this.toWorld(to.x, to.y)
    const from = {
      x: x.value,
      y: y.value,
      size: size.value,
      night: uNight.value,
      day: uDay.value,
      turn: s.turn.value
    }
    const turn = this.facing + Math.round((from.turn - this.facing) / (Math.PI * 2)) * Math.PI * 2
    this.isOffering = false
    this.lamp = 1
    this.isHeld = false
    s.dim.target = 0
    this.isLeaving = true
    await animate(0, 1, {
      seconds: this.isCalm ? 0.01 : 0.44,
      ease: leaving,
      onUpdate: (t) => {
        x.jump(mix(from.x, at.x, t))
        // It hops over the edge of the button instead of sliding under it.
        y.jump(mix(from.y, at.y, t) + Math.sin(t * Math.PI) * 34 * this.unit)
        size.jump(mix(from.size, to.h / full, t))
        s.turn.jump(mix(from.turn, turn, t))
        uNight.value = from.night * (1 - t)
        if (from.day > 0) this.halo = 1 - t
      }
    })
  }

  /** How it is turned when it goes back into the button. */
  protected get facing(): number {
    return 0
  }

  /** Reached with the keyboard: it comes forward a little, in place of an outline. */
  attend(isOn: boolean): void {
    if (this.act === "sealed") this.s.push.target = isOn ? 0.7 : 0
  }

  /** Each key: a tap felt through what is written on. */
  tapKey(): void {
    if (!this.isCalm) this.s.thump.velocity += 0.4
  }

  /** It stays as it is, without a name. */
  settle(): void {
    this.isTyping = false
    this.pose("awake")
  }

  /** Where the pointer is, in the stage's pixels, or `null` when it leaves. */
  setPointer(at: Offset | null): void {
    this.pointer.isOver = at !== null
    if (at === null) return
    this.pointer.x = clamp(at.x / this.root.w) * 2 - 1
    this.pointer.y = clamp(at.y / this.root.h) * 2 - 1
  }

  /** Asked to wake: it stirs, and sleeps on until the wallet answers. */
  stir(): void {
    if (!this.isCalm) this.s.thump.velocity -= 3
  }

  /** Turns with the finger, one to one. */
  drag(dx: number, dy: number): void {
    this.s.turn.jump(this.s.turn.value + dx * 0.0115)
    this.s.tiltX.jump(clamp(this.s.tiltX.value + dy * 0.006, -0.7, 0.7))
  }

  /** Lets go. A flick carries it to the next side. */
  release(vx: number): void {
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

  /** Turns a little and back, so somebody sees that there is another side. Once for each showing: another size of the window poses it again. */
  protected async peek(): Promise<void> {
    const { showing, s: { turn } } = this
    if (this.peeked === showing) return
    this.peeked = showing
    await wait(1.7)
    if (this.isCalm || showing !== this.showing || turn.target !== 0 || Math.abs(turn.value) > 0.05) return
    turn.target = -0.75
    await wait(0.42)
    // Somebody may have taken over.
    if (turn.target === -0.75) turn.target = 0
  }

  protected jolt(power: number, length: number): void {
    if (!this.isCalm) this.quake = { x: 0, y: 0, left: length, length, power, next: 0 }
  }

  /** Moves a light by itself, unless another act has begun. */
  protected fade(from: number, to: number, options: Parameters<typeof animate>[2]): void {
    const { showing } = this
    void animate(from, to, {
      ...options,
      onUpdate: (value) => {
        if (showing === this.showing) options.onUpdate(value)
      }
    })
  }

  /** Everything that was drawn in goes out at once: the flash, the ring, the bits, and the day behind them. */
  protected letGo(): void {
    const { s, wall } = this
    const { uDay, uFlash } = wall.uniforms
    const strength = Math.min(1, this.look?.appearance.light.strength ?? 1)
    this.lamp = 1
    s.glow.jump(0)
    this.jolt(5, 0.3)
    this.confetti(26, 1500)
    this.sparks(s.x.value, s.y.value, 64, 1700)
    wall.pulse()
    // It thins as it goes.
    this.fade(this.charge, 0, { seconds: 0.6, ease: easeOut, onUpdate: (v) => (this.charge = v) })
    this.fade(this.gather, -1, { seconds: 0.12, ease: easeOut, onUpdate: (v) => (this.gather = v) })
    this.fade(0.9 * strength, 0, {
      seconds: 0.5,
      ease: bezier(0.1, 0.7, 0.3, 1),
      onUpdate: (v) => (uFlash.value = v)
    })
    this.fade(0, 1, { seconds: 0.7, ease: bezier(0.16, 0.8, 0.3, 1), onUpdate: (v) => (uDay.value = v) })
  }

  /** Streaks of light, all the way round. */
  private sparks(x: number, y: number, count: number, power: number): void {
    const { unit } = this
    for (let i = 0; i < count; i++) {
      const a = (i / count) * Math.PI * 2 + Math.random() * 0.4
      const v = power * (0.35 + 0.65 * Math.random()) * unit
      this.bits.emit("streak", {
        x: x + Math.cos(a) * 60 * unit,
        y: y + Math.sin(a) * 60 * unit,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        size: (4 + Math.random() * 6) * unit,
        life: 0.28 + Math.random() * 0.26,
        drag: 3.4
      }, i % 3 === 0 ? this.foil : white)
    }
  }

  /** What the site chose to fly out. */
  protected confetti(count: number, power: number): void {
    const { look, s, unit } = this
    if (this.isCalm || look === null) return
    const { amount, particleImage, particles } = look.appearance.light
    if (particles === "none" && particleImage === null) return
    const flight = particleImage !== null && look.pictures.has(particleImage)
      ? flights.picture
      : particles === "none"
      ? flights.foil
      : flights[particles]
    const light = toRgb(look.palette.light)
    const colours = particles === "confetti" || particles === "hearts" || particles === "pixels"
      ? [this.foil, ...look.palette.accents.map(toRgb), light]
      : particles === "petals" || particles === "embers"
      ? [light, this.foil, light]
      : particles === "bubbles"
      ? [white, light]
      : [this.foil, white, this.foil, light, this.foil]
    for (let i = 0; i < count * amount; i++) {
      const a = Math.random() * Math.PI * 2
      const v = power * (0.18 + 0.82 * Math.random() ** 1.5) * unit
      this.bits.emit(flight.shape, {
        x: s.x.value + Math.cos(a) * 90 * unit,
        y: s.y.value + Math.sin(a) * 120 * unit,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v + 170,
        size: (flight.size[0] + Math.random() * flight.size[1]) * unit,
        life: flight.life[0] + Math.random() * flight.life[1],
        drag: flight.drag,
        gravity: flight.gravity
      }, colours[i % colours.length] ?? white)
    }
  }

  protected get foil(): Rgb {
    return toRgb(this.look?.palette.foil ?? "#c6cad3")
  }

  protected get speed(): number {
    return this.look?.appearance.light.speed ?? 1
  }

  protected get isAwake(): boolean {
    return this.act === "naming" || this.act === "awake"
  }

  /** It breathes while it sleeps, slowly. Awake it keeps still. */
  protected get breath(): number {
    return this.isCalm || this.isAwake ? 0 : Math.sin(this.time * 1.35)
  }

  protected override update(dt: number): void {
    const { s, time } = this
    this.time += dt
    // It holds still to be written on.
    const ease = this.isTyping ? 0.25 : 1
    const lean = this.pointer.isOver && !this.isCalm ? ease : 0
    const sway = this.isCalm || lean > 0 ? 0 : ease
    s.tiltY.target = lean * this.pointer.x * 0.3 + sway * Math.sin(time * 0.72) * 0.09
    s.tiltX.target = lean * this.pointer.y * 0.2 + sway * Math.cos(time * 0.58) * 0.03
    // The dim follows the clock while a finger is down, and lifts twice as fast.
    if (this.isHeld && !this.isCalm) s.dim.target = 0.55
    if (!this.isHeld) s.dim.step(dt * 1.4)
    for (const spring of this.springs) spring.step(dt)
    this.move(dt, this.shakeBy(dt))
    this.lightWall(dt)
    this.wall.age(dt)
    this.bits.step(dt)
  }

  /** A new offset thirty times a second: slower reads as a wobble, faster as a blur. */
  private shakeBy(dt: number): Offset {
    const { quake, unit } = this
    quake.left = Math.max(0, quake.left - dt)
    quake.next -= dt
    if (quake.next <= 0) {
      quake.next = 0.033
      quake.x = Math.random() * 2 - 1
      quake.y = Math.random() * 2 - 1
    }
    const power = ((quake.power * quake.left) / quake.length + this.tremble) * unit

    return { x: quake.x * power * 0.7, y: quake.y * power }
  }

  private lightWall(dt: number): void {
    const { s, shadow: { at, half, round, turn }, time } = this
    const wall = this.wall.uniforms
    wall.uShadowAt.value.set(at.x, at.y)
    wall.uShadowHalf.value.set(half.w, half.h)
    wall.uShadowTurn.value = turn
    wall.uShadowRound.value = round
    wall.uFocus.value.set(s.x.value, s.y.value)
    wall.uTime.value = this.isCalm ? 4 : time
    wall.uHalo.value = this.halo
    wall.uCharge.value = this.charge
    wall.uGather.value = this.gather
    // Added up frame by frame, so the light can change speed and turn round without a jump.
    this.flow += dt * (0.6 + this.charge * 1.8) * (1 - this.gather * 2.4)
    wall.uFlow.value = this.flow
    wall.uDim.value = s.dim.value
  }
}
