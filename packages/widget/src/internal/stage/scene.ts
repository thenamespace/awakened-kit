/** The scene over the page. One transparent canvas covers the stage, in CSS pixels, so a finger's position needs only an offset. */
import * as THREE from "three"

import { clamp, type Rgb, toRgb } from "../look/colour.ts"
import type { Look } from "../look/look.ts"
import type { Face } from "../print/card.ts"
import { card, pack } from "../print/measures.ts"
import { createBackdrop } from "./backdrop.ts"
import { createCard } from "./card.ts"
import { buildEnvironment, disposeAll } from "./environment.ts"
import { type Act, liftOf, packUnitOf, packY, poses, type Size, unitOf } from "./layout.ts"
import { createPack, tearY } from "./pack.ts"
import { createParticles, flights } from "./particles.ts"
import { createSeam, seamSize } from "./seam.ts"
import { smooth, Spring } from "./spring.ts"
import { textureOf } from "./textures.ts"
import { type Timeline, wait } from "./timeline.ts"

/** The colours shaders read are written as they are, so they match the page around them. */
const white: Rgb = [1, 1, 1]

/** How the tear is shown to somebody who does nothing: seconds until it starts, and for one round. */
const hint = { rest: 0.7, length: 3.3 } as const

/** Everything on the stage and how it is drawn. What happens to it is in stage.ts. @internal */
export class Scene {
  protected readonly renderer: THREE.WebGLRenderer
  protected readonly scene = new THREE.Scene()
  protected readonly camera = new THREE.PerspectiveCamera(24, 1, 100, 6000)
  protected readonly wall = createBackdrop()
  protected readonly pack = createPack()
  protected readonly card = createCard()
  protected readonly bits = createParticles()
  protected readonly seam = createSeam()
  protected readonly isCalm: boolean
  protected look: Look | null = null
  protected act: Act = "sealed"
  private size: Size = { w: 0, h: 0 }
  private frame = 0
  private last = 0
  private time = 0
  private isRunning = false
  private environment: THREE.Texture | null = null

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
    tear: new Spring(0, 0.09, 1),
    packX: new Spring(0, 0.5, 0.8),
    packY: new Spring(0, 0.5, 0.8),
    // How far the figure stands out of the card.
    pop: new Spring(0, 0.5, 0.72),
    // Coming from the button and going back to it: 1 is full size.
    packSize: new Spring(1, 0.62, 0.72),
    roll: new Spring(0, 0.7, 0.62),
    // Room light, and the light in the seam.
    dim: new Spring(0, 1.1, 1),
    seam: new Spring(0, 0.16, 1),
    push: new Spring(0, 0.5, 0.86)
  }
  /** Counts what was put on the stage, so a light left over from the last act does not reach into this one. */
  protected showing = 0
  /** The move is shown only while nobody is making it. */
  protected isOffering = false
  private hintTime = 0
  /** Everything is drawn this much higher, in pixels. */
  private lift = 0
  /** The fingertip that shows the move. */
  mark: HTMLElement | null = null
  private isGone = false
  protected charge = 0
  /** 1: the light is drawn into the card. 0: it streams out. -1: it is let go. */
  protected gather = 0
  private flow = 0
  protected lamp = 1
  protected tremble = 0
  protected quake = { x: 0, y: 0, left: 0, length: 1, power: 0, next: 0 }
  protected isTearing = false
  protected isTyping = false
  /** 0 to 1: how much of the burst of colour is left as it closes. */
  protected halo = 1
  protected isLeaving = false
  protected wakeUp: Timeline | null = null
  protected stripFlight: { vx: number; vy: number; spin: number; age: number } | null = null
  /** Which end the tear began at: 1 from the left, -1 from the right. */
  protected side: 1 | -1 = 1
  protected pointer = { x: 0, y: 0, isOver: false }

  constructor(canvas: HTMLCanvasElement, isCalm: boolean) {
    this.isCalm = isCalm
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      alpha: true,
      antialias: true,
      premultipliedAlpha: true,
      powerPreference: "high-performance"
    })
    this.renderer.setClearColor(0, 0)
    // The foil has to match the exact colours on the page around it.
    this.renderer.toneMapping = THREE.NeutralToneMapping
    this.seam.mesh.scale.set(pack.w * seamSize.w, seamSize.h, 1)
    this.seam.mesh.position.set(0, tearY, 22)
    this.pack.group.add(this.seam.mesh)
    this.scene.add(this.wall.mesh, this.pack.group, this.card.group, this.bits.mesh)
    this.pack.group.visible = false
    this.card.group.visible = false
  }

  /**
   * Has the graphics card get everything ready, seen or not: the shaders, the textures and one picture. It takes a moment the first time,
   * so it is done before anybody looks.
   */
  async warm(): Promise<void> {
    await this.renderer.compileAsync(this.scene, this.camera)
    if (this.isGone) return
    const groups = [this.pack.group, this.card.group]
    const seen = groups.map(({ visible }) => visible)
    for (const group of groups) group.visible = true
    this.renderer.render(this.scene, this.camera)
    for (const [i, group] of groups.entries()) group.visible = seen[i] ?? false
    await this.drawn()
  }

  /** Answers once the graphics card has done all it was asked to. The first picture takes a slow one seconds, and shows nothing until then. */
  private async drawn(): Promise<void> {
    const gl = this.renderer.getContext() as WebGL2RenderingContext
    const fence = gl.fenceSync(gl.SYNC_GPU_COMMANDS_COMPLETE, 0)
    if (fence === null) return
    gl.flush()
    while (!this.isGone && gl.clientWaitSync(fence, 0, 0) === gl.TIMEOUT_EXPIRED) await wait(0.008)
    gl.deleteSync(fence)
  }

  /** Draws from now on. */
  start(): void {
    if (this.isRunning) return
    this.isRunning = true
    this.last = 0
    this.frame = requestAnimationFrame(this.tick)
  }

  /** Stops drawing, and keeps the last picture. */
  pause(): void {
    this.isRunning = false
    cancelAnimationFrame(this.frame)
  }

  /** Frees everything it holds on the graphics card. It cannot be used after this. */
  destroy(): void {
    this.isGone = true
    this.pause()
    this.wakeUp?.stop()
    this.environment?.dispose()
    this.pack.dispose()
    this.card.dispose()
    disposeAll(this.scene)
    this.renderer.dispose()
    this.renderer.forceContextLoss()
  }

  layout(size: Size): void {
    const { h, w } = size
    if (w === 0 || h === 0 || (w === this.size.w && h === this.size.h && size.foot === this.size.foot)) return
    this.size = size
    // Sharp enough at 2x, and no more than about five million pixels a frame.
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2, Math.sqrt(5_200_000 / (w * h))))
    this.renderer.setSize(w, h, false)
    const distance = h / 2 / Math.tan((this.camera.fov * Math.PI) / 360)
    this.camera.aspect = w / h
    this.camera.position.set(0, 0, distance)
    this.camera.near = distance / 6
    this.camera.far = distance * 3
    this.lift = liftOf(size)
    this.camera.setViewOffset(w, h, 0, this.lift, w, h)
    this.wall.mesh.scale.set(w, h + this.lift * 2, 1)
    this.wall.uniforms.uReach.value = Math.hypot(w, h) * 0.6
    this.wall.uniforms.uUnit.value = this.unit
    if (this.wakeUp === null) this.pose(this.act, true)
  }

  /** Dresses everything in another look. What is happening goes on. */
  setLook(look: Look): void {
    if (look === this.look) return
    const { palette } = look
    if (this.look?.palette.light !== palette.light || this.look.palette.ground !== palette.ground) {
      this.environment?.dispose()
      this.environment = buildEnvironment(this.renderer, palette)
      this.scene.environment = this.environment
    }
    const link = look.appearance.light.particleImage
    const picture = link === null ? undefined : look.pictures.get(link)
    this.bits.setPicture(picture === undefined ? new THREE.Texture() : textureOf(picture, false))
    this.look = look
    this.wall.setLook(look)
    this.seam.uniforms.uTint.value.set(...toRgb(palette.light))
    this.card.setLook(look)
    this.pack.setLook(look)
  }

  /** Puts an act on the stage, with nothing left over from the last. */
  show(act: Act, face: Face): void {
    this.showing++
    this.wakeUp?.stop()
    this.wakeUp = null
    this.stripFlight = null
    this.side = 1
    this.charge = 0
    this.gather = 0
    this.lamp = 1
    this.tremble = 0
    this.quake.left = 0
    this.isTearing = false
    this.isTyping = false
    this.halo = 1
    this.isLeaving = false
    this.isOffering = false
    const { strip } = this.pack
    strip.position.set(0, 0, 0)
    strip.rotation.set(0, 0, 0)
    this.s.tear.jump(0)
    this.bits.clear()
    const wall = this.wall.uniforms
    wall.uNight.value = 0
    wall.uDay.value = act === "naming" || act === "awake" ? 1 : 0
    wall.uCharge.value = 0
    wall.uFlash.value = 0
    this.card.uniforms.uHeat.value = 0
    this.card.rim.uFull.value = 0
    this.card.rim.uPower.value = 0
    this.card.shine.uFlare.value = 0
    this.card.print(face)
    this.pose(act, true)
  }

  /** Settles the scene for an act. `isInstant` skips the springs. */
  protected pose(act: Act, isInstant = false): void {
    this.act = act
    const { s, unit } = this
    const { size, y } = poses[act]
    const isAwake = act === "naming" || act === "awake"
    const settle = (spring: Spring, value: number) => {
      if (isInstant) spring.jump(value)
      else spring.target = value
    }
    settle(s.x, 0)
    settle(s.y, y * unit)
    settle(s.size, size * unit)
    settle(s.z, isAwake ? 40 : 20)
    settle(s.packX, 0)
    if (this.stripFlight === null) settle(s.packY, packY * unit)
    settle(s.pop, isAwake ? 1 : 0)
    settle(s.packSize, 1)
    settle(s.lids, isAwake ? 1 : 0)
    for (const spring of [s.roll, s.dim, s.seam, s.push, s.glow]) settle(spring, 0)
    if (!isInstant) return
    s.turn.jump(isAwake ? 0 : Math.PI)
    this.pack.group.visible = act === "sealed"
    this.card.group.visible = act !== "sealed"
    this.card.setAwake(isAwake)
  }

  protected jolt(power: number, length: number): void {
    if (!this.isCalm) this.quake = { x: 0, y: 0, left: length, length, power, next: 0 }
  }

  /** Streaks of light, all the way round. */
  protected sparks(x: number, y: number, count: number, power: number): void {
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

  /** What the site chose to fly out of the card. */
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

  protected get root(): Size {
    return this.size
  }

  protected get unit(): number {
    return unitOf(this.size)
  }

  protected get packUnit(): number {
    return packUnitOf(this.size)
  }

  protected toWorld(x: number, y: number): { readonly x: number; readonly y: number } {
    return { x: x - this.size.w / 2, y: this.size.h / 2 - this.lift - y }
  }

  protected tearPoint(p: number): { readonly x: number; readonly y: number } {
    return {
      x: this.s.packX.value + (p - 0.5) * this.side * pack.w * this.packUnit,
      y: this.s.packY.target + tearY * this.packUnit
    }
  }

  private readonly tick = (now: number): void => {
    if (!this.isRunning) return
    this.frame = requestAnimationFrame(this.tick)
    this.update(this.last === 0 ? 0.016 : Math.min(0.05, (now - this.last) / 1000))
    this.last = now
    this.renderer.render(this.scene, this.camera)
  }

  private update(dt: number): void {
    const { s, time } = this
    this.time += dt
    const isAwake = this.act === "naming" || this.act === "awake"
    // Seen from behind, the figure lies back down in its picture.
    if (isAwake && !this.isLeaving) s.pop.target = Math.cos(s.turn.value) > 0.25 ? 1 : 0
    // It holds still to be written on.
    const ease = this.isTyping ? 0.25 : 1
    const lean = this.pointer.isOver && !this.isCalm ? ease : 0
    const sway = this.isCalm || lean > 0 ? 0 : ease
    s.tiltY.target = lean * this.pointer.x * 0.3 + sway * Math.sin(time * 0.72) * 0.09
    s.tiltX.target = lean * this.pointer.y * 0.2 + sway * Math.cos(time * 0.58) * 0.03
    // The dim follows the clock while a finger is down, and lifts twice as fast.
    if (this.isTearing && !this.isCalm) s.dim.target = 0.55
    if (!this.isTearing) s.dim.step(dt * 1.4)
    for (const spring of Object.values(s)) spring.step(dt)
    const shake = this.shakeBy(dt)
    this.poseCard(shake)
    if (this.pack.group.visible) this.posePack(dt, shake)
    this.lightWall(dt)
    this.wall.age(dt)
    this.bits.step(dt)
  }

  /** A new offset thirty times a second: slower reads as a wobble, faster as a blur. */
  private shakeBy(dt: number): { readonly x: number; readonly y: number } {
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

  private poseCard(shake: { readonly x: number; readonly y: number }): void {
    const { s, time, unit } = this
    const { eyes, figure, group, shine, uniforms } = this.card
    // Asleep it breathes, slowly. Awake it keeps still.
    const breath = this.isCalm || this.act === "naming" || this.act === "awake" ? 0 : Math.sin(time * 1.35)
    const thump = s.thump.value
    group.position.set(s.x.value + shake.x, s.y.value + shake.y + breath * 2.6 * unit, s.z.value)
    group.rotation.set(s.tiltX.value, s.tiltY.value + s.turn.value, s.roll.value + shake.x * 0.004 + breath * 0.004)
    const size = s.size.value
    group.scale.set(size * (1 - thump * 0.03), size * (1 + thump * 0.13 + breath * 0.004), size)

    const spin = Math.atan2(Math.sin(s.turn.value), Math.cos(s.turn.value))
    uniforms.uTilt.value.set(s.tiltY.value + spin * 0.7, s.tiltX.value)
    uniforms.uPop.value = s.pop.value
    figure.uPop.value = s.pop.value
    figure.uTilt.value.copy(uniforms.uTilt.value)
    figure.uHeat.value = uniforms.uHeat.value

    const light = this.lamp * (1 - s.dim.value * 0.4)
    this.card.setLight(light)
    this.scene.environmentIntensity = light
    const glow = Math.max(0, s.glow.value)
    eyes.uOpen.value = clamp(s.lids.value)
    eyes.uLit.value = clamp(light * 1.3 + s.glow.value * 2)
    eyes.uGlow.value = glow
    shine.uOpen.value = clamp(s.lids.value)
    shine.uGlow.value = glow
    shine.uTime.value = time
  }

  private posePack(dt: number, shake: { readonly x: number; readonly y: number }): void {
    const { pack: { group, strip }, s, stripFlight: flight, time, unit } = this
    const breath = this.isCalm ? 0 : Math.sin(time * 1.35)
    const scale = this.packUnit * s.packSize.value * (1 + s.push.value * 0.045)
    // The front sheet steps forward so the card can slide out behind it.
    group.position.set(
      s.packX.value + shake.x,
      s.packY.value + shake.y + breath * 2 * unit,
      Math.min(26, (flight?.age ?? 0) * 170)
    )
    group.rotation.set(
      s.tiltX.value,
      s.tiltY.value * 1.2,
      s.roll.value + (flight === null ? s.push.value * s.packX.value * 0.0025 : 0)
    )
    group.scale.set(scale * (1 + breath * 0.012), scale * (1 + breath * 0.004), scale * (1 + breath * 0.16))
    this.pack.setLight(1 - s.dim.value * 0.35)
    if (flight === null) this.pack.bend(s.tear.value, this.side)
    else {
      // The body is falling away, so the strip is moved against it.
      flight.age += dt
      flight.vy -= 1500 * dt
      strip.position.x += ((flight.vx * unit) / scale) * dt
      strip.position.y += ((flight.vy * unit - s.packY.velocity) / scale) * dt
      strip.position.z += 210 * dt
      strip.rotation.z += flight.spin * dt * 0.35
      if (flight.age > 1.5) group.visible = false
    }
    this.seam.mesh.scale.x = pack.w * seamSize.w * this.side
    this.seam.uniforms.uTorn.value = clamp(s.tear.value)
    this.seam.uniforms.uGlow.value = Math.max(0, s.seam.value)
    if (flight === null && this.act === "sealed") this.showTear(dt)
  }

  /** Pulls the tab a little, under a fingertip. It lifts off before the strip springs back. */
  private showTear(dt: number): void {
    this.hintTime = this.isOffering ? (this.hintTime + dt) % hint.length : 0
    const t = this.hintTime - hint.rest
    const shown = this.isOffering ? smooth(0.3, 1.45, t) * (1 - smooth(1.6, 1.95, t)) : 0
    if (this.isOffering) this.s.tear.target = shown * 0.3
    if (this.mark === null) return
    const from = this.tearPoint(0)
    const x = this.size.w / 2 + from.x + (shown * 0.3 * pack.w - 13) * this.packUnit
    const y = this.size.h / 2 - this.lift - from.y - (pack.band / 2) * this.packUnit
    const seen = this.isOffering ? clamp(t / 0.25) * (1 - clamp((t - 1.5) / 0.2)) : 0
    const press = smooth(0.12, 0.34, t) * (1 - smooth(1.42, 1.6, t))
    this.mark.style.opacity = seen.toFixed(3)
    this.mark.style.transform = `translate(${x.toFixed(1)}px, ${y.toFixed(1)}px) scale(${
      (1.3 - press * 0.4).toFixed(3)
    })`
  }

  private lightWall(dt: number): void {
    const { s, time } = this
    const wall = this.wall.uniforms
    const isPacked = this.pack.group.visible && this.stripFlight === null
    const packHalf = (this.packUnit * s.packSize.value) / 2
    if (isPacked) wall.uShadowHalf.value.set(pack.w * packHalf, pack.h * packHalf)
    else wall.uShadowHalf.value.set((s.size.value * card.w) / card.h / 2, s.size.value / 2)
    wall.uShadowAt.value.set(isPacked ? s.packX.value : s.x.value, isPacked ? s.packY.value : s.y.value)
    wall.uShadowTurn.value = isPacked ? 1 : Math.abs(Math.cos(s.turn.value))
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
