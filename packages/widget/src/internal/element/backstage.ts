/** What opening needs, got ready before somebody opens it: then nothing is blank, and no sound comes late. */
import type { Style } from "../../Appearance.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import type { Cue } from "../../Sound.ts"
import type { Player } from "../audio/player.ts"
import { learn, voiceFor } from "../audio/speech.ts"
import { gpuOf } from "../gpu/device.ts"
import type { Look } from "../look/look.ts"
import { type Stage, styles } from "../style/styles.ts"
import type { Host, Step } from "./awakening.ts"
import { faceOf, fan, type Looks } from "./looks.ts"
import { whenIdle } from "./page.ts"

const sharp = () => Math.min(2, window.devicePixelRatio)
/** How wide the packs of the first two steps are, as in pickerStyles.ts. */
const tileWidth = () => Math.min(172, Math.max(132, window.innerWidth * 0.21)) * sharp()
const fanWidth = () => Math.min(290, window.innerHeight * 0.4) * 0.92 * 0.77 * sharp()
/** This many packs of the list are drawn ahead. */
const firstRows = 8

const isCalm = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches

/** Has the browser keep a picture. One that cannot be loaded holds nothing up. */
const fetchFace = async (link: string | null): Promise<void> => {
  if (link === null) return
  const image = new Image()
  image.src = link
  await image.decode().catch(() => undefined)
}

/** @internal */
export interface Needs extends Pick<Host, "looks" | "root" | "settings" | "site"> {
  readonly player: Player
  /** The browser cannot draw the pack, or not any more. */
  readonly broke: (error: unknown) => void
  /** The step this visitor would start at. */
  readonly first: () => { readonly step: Step; readonly nft: OwnedNft | null }
}

/** @internal */
export class Backstage {
  stage: Stage | null = null
  /** Where the stage draws. A new one for each stage: a canvas that lost its graphics cannot be drawn on again. */
  canvas: HTMLCanvasElement = document.createElement("canvas")
  private readonly needs: Needs
  /** An NFT somebody chose is on it, or is about to be. */
  private isTaken = false
  /** Somebody waits for it to open, so what comes after that has to wait. */
  private isHurried = false
  private raising: { readonly style: Style; readonly stage: Promise<Stage | null> } | null = null
  private priming: Promise<void> | null = null
  /** What everything was got ready for. */
  private readyFor: { readonly looks: Looks; readonly nft: OwnedNft | null; readonly step: Step } | null = null

  constructor(needs: Needs) {
    this.needs = needs
  }

  /** The first step can be shown at once. */
  get isReady(): boolean {
    const { nft, step } = this.needs.first()

    return this.readyFor?.looks === this.needs.looks() && this.readyFor.nft === nft && this.readyFor.step === step
  }

  /** Says so when the browser cannot. */
  canDraw(): Promise<boolean> {
    return gpuOf().then(() => true, (error: unknown) => {
      this.needs.broke(error)

      return false
    })
  }

  /** Loads what the first step shows, and has the sounds follow. */
  async load(): Promise<void> {
    const { nft, step } = this.needs.first()
    const looks = this.needs.looks()
    const pictures = step === "connect"
      ? fan.map((one) => looks.picture(one, fanWidth()))
      : nft === null
      ? [this.list()]
      : [looks.typeset(nft)]
    void this.hear(nft === null ? null : await looks.of(nft))
    await Promise.all([styles[this.needs.settings().style].stage(), ...pictures])
    // A list and the first packs are pictures. Only an NFT needs the scene as well.
    if (nft === null) this.readyFor = { looks, nft, step }
    // Some sites know the NFTs before anybody connects.
    if (step === "connect") void this.listAhead()
  }

  /** Loads what can be heard on this site: first what opening needs, and then the rest. An NFT has one voice, and no other is loaded. */
  async hear(look: Look | null): Promise<void> {
    const { player } = this.needs
    const { share, style } = look?.appearance ?? this.needs.settings()
    const { burst, open, rain, stir, wake } = styles[style].cues
    await player.prepare(["tap", "slide", "land", ...open])
    const voice = look === null ? null : voiceFor(look)
    const naming: ReadonlyArray<Cue> = this.needs.site().actions.name === undefined ? [] : ["key", "stamp"]
    const own = [stir, burst, rain].filter((cue) => cue !== null)
    const sharing: ReadonlyArray<Cue> = share.isOn ? ["copy"] : []
    await Promise.all([
      voice === null ? null : learn(player, voice),
      player.prepare(["build", "reveal", "close", "cancel", ...wake, ...own, ...naming, ...sharing])
    ])
  }

  /** Draws the list one pack at a time, and leaves the rest when somebody opens it. */
  private async listAhead(): Promise<void> {
    const looks = this.needs.looks()
    for (const one of (this.needs.site().nfts ?? []).slice(0, firstRows)) {
      await new Promise<void>((resolve) => {
        whenIdle(resolve)
      })
      if (this.isHurried) return
      await looks.picture(one, tileWidth())
    }
  }

  /** Draws the packs of the list that show first. */
  async list(): Promise<void> {
    const looks = this.needs.looks()
    const first = (this.needs.site().nfts ?? []).slice(0, firstRows)
    await Promise.all(first.flatMap((one) => [looks.picture(one, tileWidth()), fetchFace(faceOf(one))]))
  }

  /** The stage, for what somebody is about to see. */
  take(look: Look): Promise<Stage | null> {
    this.isTaken = true

    return this.raise(look)
  }

  /** Has the stage draw a pack where nobody sees it, so the next one is there at once. */
  prime(): Promise<void> {
    this.priming ??= this.rehearse()

    return this.priming
  }

  /** Gets everything ready for somebody who is about to open it. */
  async ready(): Promise<void> {
    const { nft, step } = this.needs.first()
    const looks = this.needs.looks()
    this.isHurried = true
    await Promise.all([this.load(), this.prime()])
    this.isHurried = false
    this.readyFor = { looks, nft, step }
  }

  /** Frees the stage. */
  clear(): void {
    this.readyFor = null
    this.priming = null
    this.isTaken = false
    this.strike()
  }

  private strike(): void {
    this.raising = null
    this.stage?.destroy()
    this.stage = null
    this.canvas = document.createElement("canvas")
  }

  /** Builds the stage, unless there is one of this style. `null` when the browser cannot draw it. */
  private raise({ appearance: { style } }: Look): Promise<Stage | null> {
    if (this.raising?.style === style) return this.raising.stage
    this.strike()
    const { canvas } = this
    const failed = (error: unknown) => {
      if (canvas === this.canvas) this.needs.broke(error)

      return null
    }
    const stage = styles[style].stage().then(({ stageOn }) => stageOn(canvas, isCalm(), failed)).then((built) => {
      // Everything was put away in the meantime.
      if (canvas === this.canvas) return this.stage = built
      built.destroy()

      return null
    }, failed)
    this.raising = { style, stage }

    return stage
  }

  private async rehearse(): Promise<void> {
    const { nft, nfts } = this.needs.site()
    const likely = nft ?? nfts?.[0]
    if (likely === undefined) {
      // Asked again once there is one.
      this.priming = null
      return
    }
    const look = await this.needs.looks().typeset(likely)
    const stage = await this.raise(look)
    if (this.isTaken || stage === null || stage !== this.stage) return
    const root = this.needs.root()
    stage.layout({ w: root?.clientWidth ?? window.innerWidth, h: root?.clientHeight ?? window.innerHeight })
    stage.setLook(look)
    stage.show("sealed", { name: "", line: "", facts: [] })
    await stage.warm()
  }
}
