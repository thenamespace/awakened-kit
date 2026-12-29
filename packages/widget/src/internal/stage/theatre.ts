/**
 * What every scene is played on: one transparent canvas over the stage, the light behind everything, and the bits that fly. It draws in CSS
 * pixels, so a finger's position needs only an offset.
 */
import { type Camera, cameraFor } from "../gpu/camera.ts"
import { type Gpu, gpuOf } from "../gpu/device.ts"
import { Node } from "../gpu/node.ts"
import { Painter } from "../gpu/painter.ts"
import type { Look } from "../look/look.ts"
import { createBackdrop } from "./backdrop.ts"
import { liftOf, type Size, unitOf } from "./layout.ts"
import { createPace } from "./pace.ts"
import { createParticles } from "./particles.ts"
import { type Studio, studioOf } from "./studio.ts"

/** @internal */
export interface Offset {
  readonly x: number
  readonly y: number
}

/** @internal */
export abstract class Theatre {
  private painter: Painter
  private studio: Promise<Studio>
  private readonly scene = new Node()
  protected camera: Camera = cameraFor(1, 1)
  protected readonly wall = createBackdrop()
  protected readonly bits = createParticles()
  protected readonly isCalm: boolean
  protected look: Look | null = null
  private size: Size = { w: 0, h: 0 }
  private readonly pace = createPace()
  private sharpness = 1
  private frame = 0
  private last = 0
  private isRunning = false
  private isGone = false
  /** Everything is drawn this much higher, in pixels. */
  protected lift = 0

  constructor(gpu: Gpu, canvas: HTMLCanvasElement, isCalm: boolean, onBroken: (error: unknown) => void) {
    this.isCalm = isCalm
    this.painter = new Painter(gpu, canvas)
    this.studio = studioOf(gpu)
    void this.outlive(gpu).catch(onBroken)
    this.scene.add(this.wall.mesh, this.bits.mesh)
  }

  /** Puts objects on the stage. */
  protected add(...nodes: ReadonlyArray<Node>): void {
    this.scene.add(...nodes)
  }

  /** Has all of its objects seen, or puts them back as they were. */
  protected abstract seeAll(): () => void
  /** What happens in `dt` seconds. */
  protected abstract update(dt: number): void
  protected abstract disposeOwn(): void

  /**
   * Has the graphics card get everything ready, seen or not: the shaders, the textures and one picture. It takes a moment the first time,
   * so it is done before anybody looks.
   */
  async warm(): Promise<void> {
    await Promise.all([this.furnish(), this.painter.prepare(this.scene)])
    if (this.isGone) return
    const restore = this.seeAll()
    this.painter.paint(this.scene, this.camera)
    restore()
    // Safari shows the last picture for a moment when the canvas appears, so that is an empty one.
    this.painter.paint(new Node(), this.camera)
    await this.painter.done()
  }

  /** Puts the room of the look around everything. */
  private async furnish(): Promise<void> {
    const studio = await this.studio
    if (this.look !== null) this.painter.setRoom(studio(this.look))
  }

  /** Goes on where it was when the browser takes the graphics card back. A phone does that while somebody signs in their wallet's app. */
  private async outlive(gpu: Gpu): Promise<void> {
    await gpu.lost
    // Nothing can be drawn until there is another.
    cancelAnimationFrame(this.frame)
    if (this.isGone) return
    const next = await gpuOf()
    if (this.isGone) return
    this.studio = studioOf(next)
    this.painter = new Painter(next, this.painter.canvas)
    await this.furnish()
    if (!this.isRunning) return this.outlive(next)
    cancelAnimationFrame(this.frame)
    this.frame = requestAnimationFrame(this.tick)

    return this.outlive(next)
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
    this.disposeOwn()
    this.bits.dispose()
    this.wall.mesh.dispose()
    this.painter.dispose()
  }

  layout(size: Size): void {
    const { h, w } = size
    if (w === 0 || h === 0 || (w === this.size.w && h === this.size.h && size.foot === this.size.foot)) return
    this.size = size
    this.sharpen()
    this.lift = liftOf(size)
    this.camera = cameraFor(w, h, this.lift)
    this.wall.mesh.scale.set(w, h + this.lift * 2, 1)
    this.wall.uniforms.uReach.value = Math.hypot(w, h) * 0.6
    this.wall.uniforms.uUnit.value = this.unit
    this.resized()
  }

  /** Sharp enough at 2x, no more than about five million pixels a frame, and no more than the graphics card keeps up with. */
  private sharpen(): void {
    const { h, w } = this.size
    this.sharpness = this.pace.sharpness
    const sharp = Math.min(window.devicePixelRatio, 2, Math.sqrt(5_200_000 / (w * h))) * this.sharpness
    this.painter.resize(w * sharp, h * sharp)
  }

  /** The window has another size. */
  protected abstract resized(): void

  /** Dresses everything in another look, unless it has that already. What is happening goes on. */
  setLook(look: Look): void {
    const link = look.appearance.light.particleImage
    this.bits.setPicture(link === null ? undefined : look.pictures.get(link))
    this.look = look
    void this.furnish()
    this.wall.setLook(look)
  }

  protected get root(): Size {
    return this.size
  }

  protected get unit(): number {
    return unitOf(this.size)
  }

  protected toWorld(x: number, y: number): Offset {
    return { x: x - this.size.w / 2, y: this.size.h / 2 - this.lift - y }
  }

  /** The light everything on the stage stands in. */
  protected setLight(light: number): void {
    this.painter.light = light
  }

  private readonly tick = (now: number): void => {
    if (!this.isRunning) return
    this.frame = requestAnimationFrame(this.tick)
    const dt = this.last === 0 ? 0.016 : (now - this.last) / 1000
    this.last = now
    this.update(Math.min(0.05, dt))
    this.pace.count(dt)
    if (this.sharpness !== this.pace.sharpness) this.sharpen()
    this.painter.paint(this.scene, this.camera)
  }
}
