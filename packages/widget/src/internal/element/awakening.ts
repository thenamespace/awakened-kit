/** The steps, from the wallet to the name. It holds what is going on and runs the stage, and the element draws the rest from it. */
import type { Actions, Awakened, Progress } from "../../Actions.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import type { Words } from "../../Words.ts"
import type { Outlet } from "../audio/outlet.ts"
import { Player } from "../audio/player.ts"
import { speak, voiceFor } from "../audio/speech.ts"
import { idOf, type Look, titleOf } from "../look/look.ts"
import type { Resolved } from "../look/resolve.ts"
import type { Face } from "../print/card.ts"
import type { Values } from "../share/template.ts"
import type { Act, Places, Spot } from "../stage/layout.ts"
import { wait } from "../stage/timeline.ts"
import { beats } from "../stage/wakeScore.ts"
import { type Stage, styles } from "../style/styles.ts"
import { Backstage } from "./backstage.ts"
import { factsOf, valuesOf } from "./facts.ts"
import { labelOf } from "./label.ts"
import type { Looks } from "./looks.ts"

/** @internal */
export type Step = "connect" | "choose" | Act

/** What the site gave the element. @internal */
export interface Site {
  readonly nft: OwnedNft | null
  /** `undefined` while they load. */
  readonly nfts: ReadonlyArray<OwnedNft> | undefined
  /** There are more of them than `nfts` has so far. */
  readonly hasMore: boolean
  /** Answers once `nfts` is there, or could not be loaded. */
  readonly arrived: () => Promise<unknown>
  /** `null` when nobody is connected, and `undefined` when the site does not say. */
  readonly account: string | null | undefined
  readonly actions: Actions
  readonly parent: string
}

/** How an NFT comes on the stage: from a place, or where a picture of it stands once that has landed. @internal */
export type Entrance = { readonly from: Spot } | { readonly landed: Promise<unknown> }

/** What the element does for the steps. @internal */
export interface Host {
  readonly outlet: Outlet
  readonly site: () => Site
  readonly looks: () => Looks
  readonly settings: () => Resolved
  /** The live part of the page, once it is there. */
  readonly root: () => HTMLElement | null
  /** How much the site's own elements take at the bottom, in pixels. */
  readonly foot: () => number
  readonly mark: () => HTMLElement | null
  /** Where the button is, in the root's pixels, so things can come out of it and go back in. */
  readonly home: () => Spot
  readonly update: () => Promise<unknown>
  /** Steps out of the way of the site's own dialog, and comes back. */
  readonly step: (isAside: boolean) => void
  readonly tell: (event: "awake" | "named" | "failed" | "step", detail: Record<string, unknown>) => void
  readonly gone: () => void
  /** Closes it, and opens it again when somebody is connected. */
  readonly defer: () => void
}

/** What a woken NFT has, for as long as the page is open. @internal */
export interface Woken {
  readonly name: string
  readonly agentId: string | null
  readonly wallet: string | null
  /** The full name, when it is known. */
  readonly address: string | null
}

/** How the last request to the wallet or a server went. @internal */
export type Request = "idle" | "asking" | "cancelled" | "failed" | "taken" | "refused"

/** @internal */
export interface Speech {
  readonly text: string
  /** How many of its characters are out. */
  readonly said: number
}

/** How long the first step takes to come in, in seconds. */
const arrival = 0.7
/** How long a picture stands in for the first step while that loads its own, in seconds. */
const shortWait = 1.2
/** How long somebody who connected waits for the pictures of their NFTs, in seconds. */
const patience = 2
/** How long the site has to say who connected, in seconds. After that its own dialog must still be open. */
const introduction = 1
/** While the chain works on it, it stirs this often, in seconds. */
const pulse = 1.5

const sample: Woken = {
  name: "",
  agentId: "22791",
  wallet: "0x1f0a4c3b2d5e6f708192a3b4c5d6e7f8091a2b3c",
  address: null
}

/** The words for an error. Most of the SDK's errors have none of their own, and neither has one that cannot be looked up. */
const wordFor = (error: unknown): Promise<keyof Words> =>
  import("../agent/trouble.ts").then(({ wordOf }) => wordOf(error), () => "failed")

/** @internal */
export class Awakening {
  readonly player: Player
  readonly backstage: Backstage
  /** `null` until it has begun. */
  step: Step | null = null
  nft: OwnedNft | null = null
  look: Look | null = null
  places: Places | null = null
  isReady = false
  isOpened = false
  isLeaving = false
  isAsking = false
  /** The browser cannot draw the pack. */
  isBroken = false
  request: Request = "idle"
  /** What waking waits for, while it is asked for. */
  progress: Progress = "confirm"
  /** Says what went wrong, after `failed`. */
  problem: keyof Words = "failed"
  speech: Speech | null = null
  /** The name as typed. */
  name = ""
  readonly woken = new Map<string, Woken>()
  private readonly host: Host
  isBusy = false
  private isListing = false
  /** What a preview prints on the card. */
  private sample: Woken | null = null
  /** Goes up whenever something else goes on the stage, so what was still loading is dropped. */
  private run = 0
  private asked = 0
  private hush: () => void = () => undefined
  private stopBuild: () => void = () => undefined
  /** Somebody is connected. */
  private meet: () => void = () => undefined

  constructor(host: Host) {
    this.host = host
    this.player = new Player(host.settings().sound, host.outlet)
    this.backstage = new Backstage({
      ...host,
      player: this.player,
      first: () => this.first(),
      broke: (error) => {
        this.isBroken = true
        host.tell("failed", { error })
        void this.refresh()
      }
    })
  }

  get stage(): Stage | null {
    return this.backstage.stage
  }

  /** Starts at the first step that this visitor needs. */
  async begin(entrance: Entrance): Promise<void> {
    this.run += 1
    this.reset()
    this.isBroken = false
    const { nft, step } = this.first()
    if (nft !== null) {
      // The stage tells of its own steps, when it is set.
      this.step = step
      await this.refresh()

      return this.put(nft, entrance)
    }
    const { run } = this
    // Nobody should connect a wallet or choose an NFT first, only to read that it cannot be shown.
    if (!(await this.backstage.canDraw())) {
      if (run !== this.run) return
      this.step = "sealed"

      return this.refresh()
    }
    if (run !== this.run) return
    if ("landed" in entrance) {
      await Promise.all([entrance.landed, Promise.race([this.backstage.load(), wait(shortWait)])])
      if (run !== this.run) return
      // Somebody connected, or their NFTs arrived.
      if (this.first().step !== step) return this.begin(entrance)
    }
    this.move(step)
    await this.refresh()
    if (step !== "connect") return
    // While they connect is the time to draw what comes after it.
    await wait(arrival)
    if (this.step === "connect") void this.backstage.list()
  }

  /** The site's properties changed while it was open. */
  async follow(): Promise<void> {
    if (this.isBroken) return
    const { nft, step } = this.first()
    if (step !== "connect") this.meet()
    if (this.step === "sealed" || this.step === "asleep") {
      if (step === "connect" && !this.isBusy) this.putAway(step)
      return
    }
    // Before it has begun, that reads the properties itself.
    if (this.step !== "connect" && this.step !== "choose") return
    if (this.isBusy || (step === this.step && nft === null)) return
    if (nft !== null) {
      this.request = "idle"
      return this.put(nft, { from: this.host.home() })
    }
    if (step === "choose") return this.list()
    this.request = "idle"
    this.move(step)
  }

  /** Goes on to the list, once its first packs are there to be seen. */
  private async list(): Promise<void> {
    this.request = "asking"
    if (this.isListing) return
    this.isListing = true
    const { run } = this
    await this.refresh()
    const { arrived } = this.host.site()
    await Promise.race([arrived().then(() => this.backstage.list()), wait(patience)])
    this.isListing = false
    if (run !== this.run || this.step !== "connect") return
    this.request = "idle"
    if (this.first().step !== "choose") return this.follow()
    this.move("choose")
    void this.backstage.prime()
  }

  /** Shows a step at once, for a preview. */
  async jump(step: Step, name: string, nft: OwnedNft): Promise<void> {
    this.run += 1
    this.reset()
    if (step === "connect" || step === "choose") {
      this.stage?.pause()
      this.nft = null
      this.move(step)
      return
    }
    if (step === "waking" || step === "naming" || step === "awake") this.sample = sample
    this.name = step === "awake" && this.canName ? name : ""
    this.isAsking = step === "naming"
    this.isOpened = step !== "sealed"
    const stage = await this.show(nft, step === "waking" ? "asleep" : step)
    if (step === "waking" && stage !== null) await this.wake(stage)
  }

  /** Puts the NFT somebody picked on the stage, coming from its place in the list. */
  async pick(nft: OwnedNft, from: Spot): Promise<void> {
    if (this.isBusy) return
    this.player.play("tap")
    await this.put(nft, { from })
  }

  /** Goes back to the list. */
  back(): void {
    if (this.request === "asking") return
    this.player.play("slide")
    this.putAway("choose")
  }

  /** Takes the NFT off the stage, for a step without one. */
  private putAway(step: "connect" | "choose"): void {
    this.run += 1
    this.reset()
    this.stage?.pause()
    this.nft = null
    this.move(step)
  }

  async connect(): Promise<void> {
    const { connect } = this.host.site().actions
    if (this.request === "asking") return
    this.player.play("tap")
    if (connect === undefined) return this.fail(new Error("The site gave the widget no `connect` action."))
    this.request = "asking"
    const asked = this.asked += 1
    this.host.step(true)
    await this.refresh()
    try {
      await connect()
      if (asked !== this.asked) return
      if (this.host.site().account === null) {
        await Promise.race([
          new Promise<void>((resolve) => {
            this.meet = resolve
          }),
          wait(introduction)
        ])
        if (asked !== this.asked) return
      }
      this.request = "idle"
      if (this.host.site().account === null) return this.host.defer()
      this.host.step(false)
      await this.follow()
      await this.refresh()
    } catch (error) {
      if (asked !== this.asked) return
      this.host.step(false)
      await this.fail(error)
    }
  }

  /** Somebody else's wallet, or another one of theirs. */
  async switchWallet(): Promise<void> {
    this.move("connect")
    await this.connect()
  }

  /** It gives: the words step aside, and whoever is inside is there once `play` is done. */
  async open(play: (stage: Stage) => Promise<void>): Promise<void> {
    const { stage } = this
    if (stage === null || this.isBusy) return
    this.isBusy = true
    this.isOpened = true
    void this.refresh()
    const { run } = this
    await play(stage)
    if (run !== this.run) return
    this.isBusy = false
    this.move("asleep")
  }

  async awaken(): Promise<void> {
    const { nft, stage } = this
    const { awaken } = this.host.site().actions
    if (stage === null || nft === null || this.isBusy) return
    if (awaken === undefined) return this.fail(new Error("The site gave the widget no `awaken` action."))
    this.isBusy = true
    this.request = "asking"
    this.progress = "confirm"
    const asked = this.asked += 1
    this.stir()
    void this.refresh()
    const onProgress = (progress: Progress): void => {
      if (asked !== this.asked || progress === this.progress) return
      this.progress = progress
      if (progress === "sent") void this.keepStirring(asked)
      void this.refresh()
    }
    const answer = await awaken(nft, { onProgress }).then((value) => ({ value }), (error: unknown) => ({ error }))
    const isWaiting = asked === this.asked
    if ("value" in answer && answer.value !== "cancelled") {
      this.welcome(nft, answer.value)
      // Somebody who stopped waiting said yes in the wallet after all.
      const isStillThere = this.nft === nft && this.step === "asleep" && !this.isBusy && !this.isLeaving
      if (!isWaiting && !isStillThere) return this.refresh()
      this.request = "idle"
      return this.wake(stage)
    }
    if (!isWaiting) return
    this.isBusy = false

    return "error" in answer ? this.fail(answer.error) : this.cancelled()
  }

  /** A sign of life for as long as the chain takes. */
  private async keepStirring(asked: number): Promise<void> {
    while (asked === this.asked && this.request === "asking") {
      this.stir()
      await wait(pulse)
    }
  }

  private stir(): void {
    const { stage } = this
    if (stage === null) return
    stage.stir()
    this.strain(stage, 0)
  }

  /** What it sounds like when somebody moves in it, `trim` dB louder than it is at first. */
  private strain({ style }: Stage, trim: number): void {
    const { stir } = styles[style].cues
    if (stir !== null) this.player.play(stir, { trim })
  }

  /** Remembers that an NFT is awake, and tells the page the first time. */
  private welcome(nft: OwnedNft, awakened: Awakened): void {
    if (this.woken.has(idOf(nft))) return
    this.learn(nft, awakened)
    const { agentId = null, error = null, hash = null, wallet = null } = awakened
    this.host.tell("awake", { nft, agentId, wallet, hash, error })
  }

  /** Remembers what an NFT has already. What happened here is newer than what anybody says about it. */
  learn(nft: OwnedNft, { agentId = null, name = null, wallet = null }: Awakened): void {
    if (this.woken.has(idOf(nft))) return
    const [label = ""] = name?.split(".") ?? []
    this.woken.set(idOf(nft), { name: label, agentId, wallet, address: name })
  }

  /** The one long move from the burst of light to the first question. */
  private async wake(stage: Stage): Promise<void> {
    const { player } = this
    this.isBusy = true
    this.move("waking")
    const { run } = this
    const { speed } = this.settings.light
    player.play("land", { rate: 0.7, trim: 5 })
    this.stopBuild = player.rise((beats.burst - 0.12) / speed)
    const { hello } = this.settings.words
    this.name = this.known?.name ?? ""
    stage.print(this.face)
    await stage.wake({
      eyes: () => void player.play("eyes"),
      turn: () => void player.play("turn"),
      split: (trim) => this.strain(stage, trim),
      burst: () => {
        player.play("reveal")
        const { burst } = styles[stage.style].cues
        if (burst !== null) player.play(burst)
      },
      rain: () => {
        const { rain } = styles[stage.style].cues
        if (rain !== null) player.play(rain)
      },
      gaze: () => void this.say(hello)
    })
    if (run !== this.run) return
    this.isBusy = false
    // It can have had a name from before.
    if (!this.canName || this.name !== "") {
      stage.settle()
      this.move("awake")
      return this.say(this.name === "" ? this.settings.words.awake : this.settings.words.again)
    }
    this.isAsking = true
    this.move("naming")
    await this.say(this.settings.words.ask)
  }

  /** Stops waiting for the wallet. It is still open, so nothing is said about what it did. */
  async cancel(): Promise<void> {
    if (this.request !== "asking") return
    this.asked += 1
    this.isBusy = false
    this.player.play("cancel")
    this.request = "idle"
    await this.refresh()
  }

  type(name: string): void {
    this.name = name
    if (this.request !== "asking") this.request = "idle"
    this.player.play("key")
    this.stage?.tapKey()
    void this.refresh()
  }

  async give(): Promise<void> {
    const { nft, player, stage } = this
    const { name: ask } = this.host.site().actions
    const name = this.name.trim()
    const woken = nft === null ? undefined : this.woken.get(idOf(nft))
    if (stage === null || nft === null || ask === undefined || this.isBusy || labelOf(name) === "") return
    this.isBusy = true
    this.hush()
    this.speech = null
    this.request = "asking"
    const asked = this.asked += 1
    stage.print(this.face)
    void this.refresh()
    const answer = await ask(nft, name).then((value) => ({ value }), (error: unknown) => ({ error }))
    if (asked !== this.asked) return
    this.isBusy = false
    if ("error" in answer) return this.fail(answer.error)
    if (answer.value === "cancelled") return this.cancelled()
    if (answer.value === "taken" || answer.value === "refused") {
      player.play("cancel")
      this.request = answer.value
      await this.refresh()
      return
    }
    const address = answer.value === "named" ? this.addressOf(name) : answer.value.address
    this.isBusy = true
    this.request = "idle"
    this.isAsking = false
    this.name = name
    this.woken.set(idOf(nft), { agentId: null, wallet: null, ...woken, name, address })
    void this.refresh()
    const { run } = this
    stage.print(this.face)
    await stage.stamp(() => void player.play("stamp"))
    if (run !== this.run) return
    this.isBusy = false
    this.host.tell("named", { nft, name, address })
    this.move("awake")
    await this.say(this.settings.words.thanks.replaceAll("{name}", name))
  }

  /** Puts everything away and closes. */
  async leave(): Promise<void> {
    if (this.isLeaving) return
    this.asked += 1
    this.run += 1
    this.isLeaving = true
    this.isBusy = true
    this.hush()
    this.stopBuild()
    this.speech = null
    void this.refresh()
    if (this.stage !== null && this.nft !== null && this.isReady) {
      this.player.play("slide")
      await this.stage.leave(this.host.home())
      this.player.play("close")
    }
    this.end()
    this.host.gone()
  }

  /** Frees the stage. */
  end(): void {
    this.run += 1
    this.reset()
    this.backstage.clear()
    this.nft = null
    this.step = null
    this.isLeaving = false
  }

  /** Dresses what is on the stage in the site's new appearance. */
  async restyle(): Promise<void> {
    this.player.configure(this.settings.sound)
    const { nft, run } = this
    // What is still on its way to the stage looks for the newest look itself.
    if (nft === null || (!this.isReady && !this.isBroken)) return
    const looks = this.host.looks()
    const look = await looks.typeset(nft)
    if (run !== this.run || looks !== this.host.looks()) return
    this.look = look
    this.player.configure(look.appearance.sound)
    void this.backstage.hear(look)
    if (this.stage !== null && this.stage.style !== look.appearance.style) return this.restage(nft)
    this.stage?.setLook(look)
    this.stage?.print(this.face)
    await this.refresh()
  }

  /** Another style is another stage, so what was going on in this one is over. */
  private async restage(nft: OwnedNft): Promise<void> {
    const { step } = this
    if (step === null || step === "connect" || step === "choose") return
    this.run += 1
    this.isReady = false
    this.isBusy = false
    await this.show(nft, step === "waking" ? "asleep" : step)
  }

  /** Something else shows of what is on the stage: more cracks, or its other side. */
  changed(): void {
    void this.refresh()
  }

  measure(): void {
    const root = this.host.root()
    if (root === null) return
    const size = { w: root.clientWidth, h: root.clientHeight, foot: this.host.foot() }
    this.stage?.layout(size)
    this.places = this.stage?.places ?? null
    void this.host.update()
  }

  /** The full name of the NFT on the stage, or what it would be with what is typed. */
  get address(): string | null {
    return this.known?.address ?? this.addressOf(this.name)
  }

  /** What the NFT on the stage has. */
  private get known(): Woken | undefined {
    return this.sample ?? (this.nft === null ? undefined : this.woken.get(idOf(this.nft)))
  }

  addressOf(name: string): string | null {
    const label = labelOf(name)

    return label === "" ? null : `${label}.${this.host.site().parent}`
  }

  /** What is on the card now. */
  get face(): Face {
    const { known: woken, nft } = this
    if (nft === null) return { name: "", line: "", facts: [] }
    const { address, canName, settings } = this
    const { agentId = null, wallet = null } = woken ?? {}
    const title = titleOf(nft)
    // A site that gives no names has the NFT's own on the card, and does not say it twice.
    const isOwnName = !canName && this.name === ""

    return {
      name: isOwnName ? title : this.name.trimEnd(),
      line: address ?? (!isOwnName ? title : agentId === null
        ? nft.collection.name ?? ""
        : `${settings.words.factAgent} #${agentId}`),
      facts: factsOf(nft, { name: address, agentId, wallet }, settings, canName)
    }
  }

  /** What the texts to share can say about it. */
  get values(): Values {
    const { address, known: woken, nft } = this
    const { agentId = null, wallet = null } = woken ?? {}

    return nft === null ? {} : valuesOf(nft, { name: address, agentId, wallet }, this.name.trim())
  }

  get settings(): Resolved {
    return this.look?.appearance ?? this.host.settings()
  }

  /** The site gives names. */
  get canName(): boolean {
    return this.host.site().actions.name !== undefined
  }

  /** There is more than one to choose from. */
  get hasList(): boolean {
    const { hasMore, nft, nfts } = this.host.site()

    return nft === null && (hasMore || (nfts?.length ?? 0) > 1)
  }

  private first(): { readonly step: Step; readonly nft: OwnedNft | null } {
    const { account, hasMore, nft, nfts } = this.host.site()
    if (account === null) return { step: "connect", nft: null }
    const only = nft ?? (nfts?.length === 1 && !hasMore ? nfts[0] ?? null : null)

    return { step: only === null ? "choose" : "sealed", nft: only }
  }

  /** Brings an NFT in: in its pack, or as it was left. */
  private async put(nft: OwnedNft, entrance: Entrance): Promise<void> {
    this.run += 1
    this.reset()
    const woken = this.woken.get(idOf(nft))
    this.isBusy = true
    this.name = woken?.name ?? ""
    const act = woken === undefined ? "sealed" : woken.name === "" && this.canName ? "naming" : "awake"
    this.isOpened = act !== "sealed"
    const isThere = "landed" in entrance
    const stage = await this.show(nft, act, isThere ? entrance.landed : null)
    if (stage === null) return
    const { run } = this
    if (!isThere) this.player.play("slide")
    await stage.enter(isThere ? null : entrance.from)
    if (run !== this.run) return
    this.isBusy = false
    if (act === "naming") {
      this.isAsking = true
      await this.say(this.settings.words.ask)
    } else if (act === "awake") await this.say(this.settings.words.again)
  }

  /**
   * Sets the stage, and shows it once `landed` has happened. `null` when something else was wanted before it was ready, or the browser cannot
   * draw it.
   */
  private async show(nft: OwnedNft, act: Act, landed: Promise<unknown> | null = null): Promise<Stage | null> {
    const { run } = this
    const looks = this.host.looks()
    const look = await looks.typeset(nft)
    if (run !== this.run) return null
    this.nft = nft
    this.look = look
    this.step = act
    this.isBroken = false
    await this.host.update()
    if (this.host.root() === null || run !== this.run) return null
    this.player.configure(look.appearance.sound)
    void this.backstage.hear(look)
    const stage = await this.backstage.take(look)
    if (run !== this.run) return null
    if (stage === null) {
      // It can have failed before this, when it was drawn ahead.
      this.isBroken = true
      await this.refresh()

      return null
    }
    this.measure()
    stage.mark = this.host.mark()
    stage.setLook(look)
    stage.show(act, this.face)
    await stage.warm()
    await landed
    if (run !== this.run) return null
    // The site changed how it looks in the meantime.
    if (looks !== this.host.looks()) return this.show(nft, act)
    stage.start()
    this.isReady = true
    this.host.tell("step", { step: act, nft })
    await this.host.update()

    return stage
  }

  private say(text: string): Promise<void> {
    const { look } = this
    this.hush()

    return new Promise((resolve) => {
      this.speech = { text, said: 0 }
      const stop = speak(this.player, text, look === null ? null : voiceFor(look), (said, isLast) => {
        this.speech = { text, said }
        void this.host.update()
        if (isLast) resolve()
      })
      this.hush = () => {
        stop()
        resolve()
      }
      void this.host.update()
    })
  }

  private reset(): void {
    this.asked += 1
    this.hush()
    this.stopBuild()
    this.isBusy = false
    this.isReady = false
    this.isOpened = false
    this.isAsking = false
    this.speech = null
    this.request = "idle"
    this.name = ""
    this.sample = null
  }

  private move(step: Step): void {
    this.step = step
    this.host.tell("step", { step, nft: this.nft })
    void this.host.update()
  }

  private async cancelled(): Promise<void> {
    this.player.play("cancel")
    this.request = "cancelled"
    await this.refresh()
  }

  private async fail(error: unknown): Promise<void> {
    this.host.tell("failed", { error })
    this.problem = await wordFor(error)
    this.player.play("cancel")
    this.request = "failed"
    await this.refresh()
  }

  private async refresh(): Promise<void> {
    await this.host.update()
  }
}
