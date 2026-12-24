/** What opening needs, got ready before somebody opens it: then nothing is blank, and no sound comes late. */
import type { OwnedNft } from "../../OwnedNft.ts"
import type { Player } from "../audio/player.ts"
import type { Stage } from "../stage/stage.ts"
import type { Host, Step } from "./awakening.ts"
import { faceOf, fan } from "./looks.ts"
import { whenIdle } from "./page.ts"

/** three.js is large, so it is a file of its own. */
const loadStage = () => import("../stage/stage.ts")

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
export interface Needs extends Pick<Host, "looks" | "root" | "site" | "tell"> {
  readonly player: Player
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
  private raising: Promise<Stage | null> | null = null
  private priming: Promise<void> | null = null

  constructor(needs: Needs) {
    this.needs = needs
  }

  /** Loads what the first step needs: the code, the pictures and the sounds. */
  async load(): Promise<void> {
    const { nft, step } = this.needs.first()
    const looks = this.needs.looks()
    const pictures = step === "connect"
      ? fan.map((one) => looks.picture(one, fanWidth()))
      : nft === null
      ? [this.list()]
      : [looks.of(nft)]
    await Promise.all([loadStage(), this.needs.player.prepare(), ...pictures])
    // Some sites know the NFTs before anybody connects.
    if (step === "connect") void this.listAhead()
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
  take(): Promise<Stage | null> {
    this.isTaken = true

    return this.raise()
  }

  /** Has the stage draw a pack where nobody sees it, so the next one is there at once. */
  prime(): Promise<void> {
    this.priming ??= this.rehearse()

    return this.priming
  }

  /** Answers when opening shows everything at once, with its sounds. */
  async ready(): Promise<void> {
    this.isHurried = true
    await Promise.all([this.load(), this.prime(), this.needs.player.running()])
    this.isHurried = false
  }

  /** Frees the stage. */
  clear(): void {
    this.priming = null
    this.raising = null
    this.isTaken = false
    this.stage?.destroy()
    this.stage = null
    this.canvas = document.createElement("canvas")
  }

  /** Builds the stage, unless there is one. `null` when the browser cannot draw it. */
  private raise(): Promise<Stage | null> {
    const { canvas } = this
    this.raising ??= loadStage().then(({ Stage: StageOf }) => {
      // Everything was put away in the meantime.
      if (canvas !== this.canvas) return null
      try {
        this.stage = new StageOf(canvas, isCalm())
      } catch (error) {
        this.needs.tell("failed", { error })
      }

      return this.stage
    })

    return this.raising
  }

  private async rehearse(): Promise<void> {
    const { nft, nfts } = this.needs.site()
    const likely = nft ?? nfts?.[0]
    if (likely === undefined) {
      // Asked again once there is one.
      this.priming = null
      return
    }
    const [look, stage] = await Promise.all([this.needs.looks().of(likely), this.raise()])
    if (this.isTaken || stage === null || stage !== this.stage) return
    const root = this.needs.root()
    stage.layout({ w: root?.clientWidth ?? window.innerWidth, h: root?.clientHeight ?? window.innerHeight })
    stage.setLook(look)
    stage.show("sealed", { name: "", address: null, agent: null, wallet: null })
    await stage.warm()
  }
}
