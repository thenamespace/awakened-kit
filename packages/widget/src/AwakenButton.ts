/**
 * The `<awakened-button>` custom element: the button a website embeds, and the awakening it opens.
 *
 * **Details**
 *
 * - It shows every step: connecting, choosing, tearing the pack, waking and naming. With a `config` the SDK does the work on the chain.
 *   Without one the site does it, with `actions`.
 * - Importing the module registers nothing. Call `define` once.
 * - What opening needs, such as three.js, the pictures and the sounds, loads when the page is idle. `preload` can put it off.
 *
 * **Example** (Finding the element)
 *
 * ```ts import.meta.vitest
 * import { AwakenButton } from "@awakened-fun/widget"
 *
 * AwakenButton.tagName // => "awakened-button"
 * ```
 *
 * @stability unstable
 * @since 0.1.0
 */
import { html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit"
import { createRef, ref } from "lit/directives/ref.js"
import type { Actions } from "./Actions.ts"
import type { Appearance } from "./Appearance.ts"
import * as AwakenPack from "./AwakenPack.ts"
import type { Config } from "./Config.ts"
import { actionsOf } from "./internal/agent/actions.ts"
import { namingOf } from "./internal/agent/naming.ts"
import { Awakening, type Site, type Step as AnyStep } from "./internal/element/awakening.ts"
import { base } from "./internal/element/baseStyles.ts"
import { renderCorners, renderPage } from "./internal/element/frame.ts"
import { createTear, createTurn } from "./internal/element/gestures.ts"
import { Holdings } from "./internal/element/holdings.ts"
import { keyOf } from "./internal/element/keyColours.ts"
import { renderLauncher } from "./internal/element/launcher.ts"
import { launcherStyles } from "./internal/element/launcherStyles.ts"
import { Looks, standIn } from "./internal/element/looks.ts"
import { NameField } from "./internal/element/nameField.ts"
import { renderStage } from "./internal/element/overlay.ts"
import { overlayStyles } from "./internal/element/overlayStyles.ts"
import { lockScroll, savesData, whenIdle } from "./internal/element/page.ts"
import { renderConnect, renderPicker } from "./internal/element/picker.ts"
import { pickerStyles } from "./internal/element/pickerStyles.ts"
import { Sharing } from "./internal/element/sharing.ts"
import { sharingStyles } from "./internal/element/sharingStyles.ts"
import { makeCanvas } from "./internal/look/canvas.ts"
import { idOf, type Look, titleOf } from "./internal/look/look.ts"
import { resolve, type Resolved } from "./internal/look/resolve.ts"
import { printSmallPack } from "./internal/print/pack.ts"
import type { Spot } from "./internal/stage/stage.ts"
import { wait } from "./internal/stage/timeline.ts"
import type { OwnedNft } from "./OwnedNft.ts"

/**
 * The tag the element is registered under, for `document.createElement` and `customElements.get`.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const tagName = "awakened-button"

/**
 * The steps in their order.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const steps = ["connect", "choose", "sealed", "asleep", "waking", "naming", "awake"] as const

/** After this many seconds it opens with what there is. */
const patience = 6
/** A list that takes longer than this many seconds is waited for inside. */
const shortWait = 1.2
/** Somebody who connects within this many seconds after asking to, still wants to wake an NFT. */
const interest = 120

/**
 * A step of the awakening.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export type Step = typeof steps[number]

/**
 * The element's class.
 *
 * **Details**
 *
 * It tells the page what happens with events that bubble: `step` with `{ step, nft }`, `awake` with `{ nft, agentId, wallet, hash, error }`,
 * `named` with `{ nft, name, address }`, `shared` with `{ nft, way }`, and `failed` with `{ error }`. An `awake` with an `error` is awake, and a part after the
 * registration is missing.
 *
 * What a site puts in the element with `slot="awake"` shows under the buttons once an NFT is awake. It stays the page's own: its styles and its
 * listeners apply. The `awake` and `named` events say what to fill it with.
 *
 * **Example** (With the SDK, for the NFTs of whoever is connected)
 *
 * ```ts
 * import * as Wagmi from "@awakened-fun/sdk/Wagmi"
 * import { AwakenButton, Feature, NftSource } from "@awakened-fun/widget"
 *
 * AwakenButton.define()
 *
 * const button = document.createElement("awakened-button") as AwakenButton.AwakenButton
 * button.config = {
 *   client: Wagmi.fromConfig(wagmiConfig),
 *   source: NftSource.alchemy({ url: "/api/nfts" }),
 *   features: [Feature.nftWallet(), Feature.name({ issuer })]
 * }
 * button.actions = { connect: () => openYourWalletDialog() }
 * button.account = account
 * document.body.append(button)
 * ```
 *
 * **Example** (One NFT that the page already knows)
 *
 * ```ts
 * import { AwakenButton } from "@awakened-fun/widget"
 *
 * AwakenButton.define()
 *
 * const button = document.createElement("awakened-button") as AwakenButton.AwakenButton
 * button.nft = nft
 * button.appearance = { preset: "comic" }
 * button.actions = { awaken: (nft) => awakenOnYourSite(nft) }
 * document.body.append(button)
 * ```
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export class AwakenButton extends LitElement {
  /** @internal */
  static override properties = {
    nfts: { attribute: false },
    nft: { attribute: false },
    account: { type: String },
    appearance: {
      converter: (value: string | null): Appearance => value === null ? {} : JSON.parse(value) as Appearance
    },
    actions: { attribute: false },
    config: { attribute: false },
    display: { type: String, reflect: true },
    parent: { type: String },
    preload: { type: String }
  }

  /** @internal */
  static override styles = [base, launcherStyles, overlayStyles, sharingStyles, pickerStyles]

  /** The client, the NFTs and the features, for a widget that works with the SDK. Make it once: another one starts the search again. */
  declare config: Config | null
  /** The NFTs the visitor can choose from, for a site that finds them itself. `undefined` while they load, or to leave it to `config`. */
  declare nfts: ReadonlyArray<OwnedNft> | undefined
  /** The one it is about, on a page of a single NFT. */
  declare nft: OwnedNft | null
  /**
   * The connected account: `null` when nobody is. When it is `undefined`, the widget takes the one of `config.client`, and without a `config`
   * it does not ask for one.
   */
  declare account: string | null | undefined
  /**
   * How it looks, or a function for a look of its own for each NFT. The function gets `null` for the button and the steps before an NFT is
   * chosen. As an attribute it is JSON.
   */
  declare appearance: Appearance | ((nft: OwnedNft | null) => Appearance)
  /** What the site does itself when a step needs it, such as connecting a wallet. These win over what `config` does. */
  declare actions: Actions
  /** `inline` shows the awakening in the page, in place of the button. Give the element a height. */
  declare display: "button" | "inline"
  /** What names end in. The issuer's own name wins over it. */
  declare parent: string
  /**
   * When to load what opening needs, the visitor's NFTs included: `idle` once the page has nothing better to do, and `near` when the pointer or the keyboard is on the
   * button. It opens at once if that has finished, and otherwise as soon as it has.
   */
  declare preload: "idle" | "near"

  private looks: Looks = new Looks({})
  private settings: Resolved = resolve({})
  private readonly awakening: Awakening
  private readonly holdings: Holdings
  private readonly field: NameField
  private readonly sharing: Sharing
  private readonly root = createRef<HTMLElement>()
  private readonly mark = createRef<HTMLElement>()
  private readonly dialog = createRef<HTMLDialogElement>()
  /** What the site adds under the buttons. */
  private readonly extra = createRef<HTMLElement>()
  private readonly tear
  private readonly turn
  private isOpen = false
  /** It was pressed, and waits until everything is there. */
  private isOpening = false
  private rest: () => void = () => undefined
  private isAside = false
  /** Until when it opens by itself once somebody is connected. */
  private wantedUntil = 0
  /** What the SDK does. */
  private chain: Actions = {}
  /** Goes up each time something else is asked of it, so the last one wins. */
  private asked = 0
  private search = ""
  private look: Look | null = null
  private small: HTMLCanvasElement | null = null
  private wasStep: AnyStep | null = null
  private unlock: () => void = () => undefined
  private sizes: ResizeObserver | null = null

  constructor() {
    super()
    this.nfts = undefined
    this.nft = null
    this.account = undefined
    this.appearance = {}
    this.actions = {}
    this.config = null
    this.display = "button"
    this.parent = "isawake.eth"
    this.preload = "idle"
    this.awakening = new Awakening({
      site: () => this.site,
      looks: () => this.looks,
      settings: () => this.settings,
      root: () => this.root.value ?? null,
      foot: () => this.extra.value?.offsetHeight ?? 0,
      mark: () => this.mark.value ?? null,
      home: () => this.home(),
      update: () => {
        this.requestUpdate()

        return this.updateComplete
      },
      step: (isAside) => this.stepAside(isAside),
      tell: (event, detail) => this.dispatchEvent(new CustomEvent(event, { detail, bubbles: true, composed: true })),
      gone: () => this.gone(),
      defer: () => this.defer()
    })
    this.holdings = new Holdings({
      config: () => this.config,
      account: () => this.site.account,
      given: () => this.nft === null ? this.nfts : [this.nft],
      status: () => this.site.actions.status,
      learn: (nft, awakened) => this.awakening.learn(nft, awakened),
      tell: (error) =>
        this.dispatchEvent(new CustomEvent("failed", { detail: { error }, bubbles: true, composed: true })),
      changed: () => void this.restock()
    })
    this.field = new NameField(this.awakening)
    this.sharing = new Sharing({
      awakening: this.awakening,
      update: () => this.requestUpdate(),
      tell: (way) =>
        this.dispatchEvent(
          new CustomEvent("shared", { detail: { nft: this.awakening.nft, way }, bubbles: true, composed: true })
        )
    })
    this.tear = createTear(() => this.root.value ?? null, this.awakening)
    this.turn = createTurn(() => this.root.value ?? null, this.awakening)
  }

  /** Opens the awakening. Call it from a click or a key press, or the browser keeps it silent. */
  open(): void {
    if (this.isOpen || this.isOpening) return
    this.wantedUntil = 0
    this.search = ""
    this.awakening.player.unlock()
    void this.openWhenReady()
  }

  /** Closes it, after everything went back into the button. In the page it starts again instead. */
  close(): Promise<void> {
    if (this.isInline) return this.start(null)
    if (this.isOpen) return this.awakening.leave()
    // Whatever was about to open does not.
    this.asked += 1
    this.isOpening = false
    this.requestUpdate()

    return Promise.resolve()
  }

  /**
   * Shows a step at once, for a preview of the first NFT or another one. It asks the site for nothing, and an awake NFT has a made-up
   * name and facts.
   */
  async preview(
    step: Step,
    options: { readonly nft?: OwnedNft | undefined; readonly name?: string | undefined } = {}
  ): Promise<void> {
    this.isOpen = true
    this.isOpening = false
    this.asked += 1
    const { asked } = this
    await this.mount()
    if (asked !== this.asked) return
    const { name = "Momo", nft = this.nft ?? this.site.nfts?.[0] ?? standIn(7) } = options
    await this.awakening.jump(step, name, nft)
  }

  /** @internal */
  override connectedCallback(): void {
    super.connectedCallback()
    AwakenPack.define()
    window.visualViewport?.addEventListener("resize", this.fit)
    window.visualViewport?.addEventListener("scroll", this.fit)
    // It was taken out of the page and put back.
    if (this.hasUpdated && this.isInline) this.show()
  }

  /** @internal */
  override disconnectedCallback(): void {
    super.disconnectedCallback()
    window.visualViewport?.removeEventListener("resize", this.fit)
    window.visualViewport?.removeEventListener("scroll", this.fit)
    this.sizes?.disconnect()
    this.sizes = null
    this.asked += 1
    this.isOpening = false
    this.rest()
    this.unlock()
    this.field.stop()
    this.awakening.end()
    this.awakening.player.close()
    this.isOpen = false
  }

  /** @internal */
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("config")) this.chain = this.config === null ? {} : actionsOf(this.config)
    if (this.isAnother(changed)) this.holdings.clear()
    if (!changed.has("appearance")) return
    this.looks = new Looks(this.appearance)
    this.settings = resolve(this.looks.general)
  }

  /** @internal */
  protected override firstUpdated(): void {
    // A preview may have opened it already.
    if (this.isInline && !this.isOpen) this.show()
  }

  /** @internal */
  protected override updated(changed: PropertyValues<this>): void {
    const isAnother = this.isAnother(changed)
    if (changed.has("appearance") || isAnother) {
      void this.dress()
      this.loadAhead()
    }
    if (changed.has("appearance")) void this.awakening.restyle()
    if (isAnother && this.isOpen) {
      void this.holdings.load()
      void this.updateComplete.then(() => this.awakening.follow())
    } else if (isAnother && Date.now() < this.wantedUntil && this.site.account !== null) this.open()
    this.field.follow(
      this.awakening.step === "naming" && this.awakening.isAsking && this.awakening.request !== "asking"
    )
    this.sharing.follow(this.isOpen && this.awakening.step === "awake" && !this.awakening.isLeaving)
    this.focusMain()
  }

  /** @internal */
  protected override render(): TemplateResult {
    const key = keyOf(this.isOpen ? this.awakening.look ?? this.look : this.look)
    const { font } = this.settings.page
    this.style.setProperty("--key", key.face)
    this.style.setProperty("--key-ink", key.ink)
    if (font === null) this.style.removeProperty("--awakened-font")
    else this.style.setProperty("--awakened-font", font)
    if (this.isInline) return html`<div class="inline">${this.renderOverlay()}</div>`
    const nft = this.shown
    const woken = nft === null ? undefined : this.awakening.woken.get(idOf(nft))

    return html`
      ${
      renderLauncher({
        settings: this.settings,
        look: this.look,
        title: nft === null ? null : titleOf(nft),
        name: woken?.name ?? null,
        canName: this.awakening.canName,
        small: this.small,
        isOut: this.isOpen && this.awakening.nft !== null,
        isAway: this.isOpen && !this.awakening.isLeaving,
        isOpening: this.isOpening,
        onOpen: () => this.open(),
        onNear: () => {
          void this.holdings.load()
          void this.awakening.backstage.ready()
        },
        // The sound of a computer takes a moment to start, and a click is a moment longer than a press.
        onPress: () => this.awakening.player.unlock()
      })
    }
      <dialog
        ${ref(this.dialog)}
        aria-label=${this.settings.words.open}
        @cancel=${(event: Event) => {
      // Escape plays the exit too.
      event.preventDefault()
      if (this.sharing.isOpen) this.sharing.close()
      else void this.close()
    }}
        @close=${() => {
      // A second Escape closes it at once, without asking. The event comes late, so it may be up again by now.
      if (!this.isOpen || this.isAside || this.dialog.value?.open === true) return
      this.awakening.end()
      this.gone()
    }}
      >${this.isOpen ? this.renderOverlay() : nothing}</dialog>
    `
  }

  private renderOverlay(): TemplateResult {
    const { awakening, settings } = this
    const { isBroken, isLeaving, isReady, speech, step } = awakening
    const { page, words } = awakening.settings
    const isStage = step !== "connect" && step !== "choose"

    // The page stays dim behind an on-screen keyboard, so it is not in the part that makes room for one.
    return html`
      ${renderPage(page, { isStage, isLeaving })}
      <div
        ${ref(this.root)}
        class="root"
        tabindex="-1"
        @pointerdown=${() => awakening.player.unlock()}
        @pointermove=${this.point}
        @pointerleave=${() => awakening.stage?.setPointer(null)}
      >
        <div class="scene" aria-hidden="true" ?data-off=${!isReady || !isStage}>${awakening.backstage.canvas}</div>
        <span ${ref(this.mark)} class="fingertip" aria-hidden="true" ?hidden=${step !== "sealed" || !isReady}></span>
        ${step === "connect" ? renderConnect(awakening, this.looks, settings.words) : nothing}
        ${
      step !== "choose" ? nothing : renderPicker({
        awakening,
        looks: this.looks,
        words: settings.words,
        nfts: this.site.nfts,
        hasFailed: this.holdings.hasFailed,
        next: this.holdings.next,
        misses: this.holdings.misses,
        search: this.search,
        canConnect: this.actions.connect !== undefined,
        onRetry: () => void this.holdings.retry(),
        onEnd: () => void this.holdings.more(),
        onSearch: (text) => {
          this.search = text
          this.requestUpdate()
        },
        onPick: (nft, tile) => void awakening.pick(nft, this.spotOf(tile.querySelector("awakened-pack") ?? tile, 0.94))
      })
    }
        ${
      isStage
        ? renderStage({
          awakening,
          field: this.field,
          tear: this.tear,
          turn: this.turn,
          sharing: this.sharing,
          onDone: this.isInline ? null : () => void this.close()
        })
        : nothing
    }
        ${
      isBroken
        ? html`<div class="trouble">
          <p class="title">${words.noGraphicsTitle}</p>
          <p class="text">${words.noGraphicsText}</p>
        </div>`
        : nothing
    }
        ${
      renderCorners(awakening, {
        onSound: this.toggleSound,
        onClose: this.isInline ? null : () => void this.close()
      })
    }
        <div ${ref(this.extra)} class="extra" ?data-filled=${
      this.querySelector(":scope > [slot='awake']") !== null
    } ?data-off=${step !== "awake" || !isReady || isLeaving}>
          <slot name="awake" @slotchange=${() => this.requestUpdate()}></slot>
        </div>
        <p class="hidden" aria-live="polite">${step === "waking" ? words.waking : speech?.text ?? ""}</p>
      </div>
    `
  }

  /** Somebody else is connected, or there are others to choose from. */
  private isAnother(changed: PropertyValues<this>): boolean {
    return changed.has("account") || changed.has("config") || changed.has("nft") || changed.has("nfts")
  }

  private get isInline(): boolean {
    return this.display === "inline"
  }

  /** The one NFT the button is about, when there is only one it can be. */
  private get shown(): OwnedNft | null {
    const { hasMore, nft, nfts } = this.site

    return nft ?? (nfts?.length === 1 && !hasMore ? nfts[0] ?? null : null)
  }

  /** What the site gave the element, and what the SDK found for it. */
  private get site(): Site {
    const { account = this.config === null ? undefined : this.config.client.account ?? null, config, holdings } = this

    return {
      nft: this.nft,
      nfts: this.nfts ?? holdings.nfts,
      hasMore: holdings.next !== null,
      arrived: () => holdings.load(),
      account,
      actions: { ...this.chain, ...this.actions },
      parent: (config === null ? undefined : namingOf(config)?.issuer.parent) ?? this.parent
    }
  }

  /** More of the visitor's NFTs are known, or more about them. */
  private async restock(): Promise<void> {
    this.requestUpdate()
    await this.updateComplete
    void this.dress()
    if (this.isOpen) await this.awakening.follow()
    else if (this.isAhead) void this.awakening.backstage.load()
  }

  /** What opening needs may be loaded before somebody opens it. */
  private get isAhead(): boolean {
    return !this.isInline && this.preload === "idle" && !savesData()
  }

  /** Loads what opening needs while nobody waits for it. */
  private loadAhead(): void {
    this.rest()
    if (!this.isAhead) return
    this.rest = whenIdle(() => {
      void this.holdings.load()
      void this.awakening.backstage.load()
    })
  }

  private async openWhenReady(): Promise<void> {
    this.isOpening = true
    this.asked += 1
    const { asked } = this
    this.requestUpdate()
    const found = this.site.account === null ? null : Promise.race([this.holdings.load(), wait(shortWait)])
    await Promise.race([Promise.all([found, this.awakening.backstage.ready()]), wait(patience)])
    if (asked !== this.asked) return
    this.isOpening = false
    this.isOpen = true
    await this.start(this.home())
  }

  private show(): void {
    this.isOpen = true
    void this.holdings.load()
    void this.start(null)
  }

  /** The site's wallet dialog is still open, and does not say when it closes. So this one makes room, and comes back by itself. */
  private defer(): void {
    // In the page, nothing is in the way.
    if (this.isInline) return
    this.isAside = false
    this.wantedUntil = Date.now() + interest * 1000
    this.awakening.end()
    this.gone()
  }

  private async start(from: Spot | null): Promise<void> {
    this.asked += 1
    const { asked } = this
    await this.mount()
    // A preview was asked for in the meantime.
    if (asked === this.asked) await this.awakening.begin(from)
  }

  /** Puts the overlay up, before there is anything on it. */
  private async mount(): Promise<void> {
    this.requestUpdate()
    await this.updateComplete
    const root = this.root.value
    if (root === undefined) return
    if (!this.isInline && this.dialog.value?.open === false) {
      this.unlock = lockScroll()
      this.dialog.value.showModal()
      root.focus({ preventScroll: true })
    }
    this.fit()
    this.sizes ??= new ResizeObserver(() => this.awakening.measure())
    this.sizes.disconnect()
    this.sizes.observe(root)
    if (this.extra.value !== undefined) this.sizes.observe(this.extra.value)
    this.awakening.measure()
  }

  private gone(): void {
    this.isOpen = false
    this.wasStep = null
    this.field.stop()
    this.dialog.value?.close()
    this.unlock()
    this.unlock = () => undefined
    this.requestUpdate()
    void this.dress()
  }

  /** The site's wallet dialog would be under this one, because a modal dialog is above everything. */
  private stepAside(isAside: boolean): void {
    if (this.isInline || !this.isOpen) return
    this.isAside = isAside
    this.wasStep = null
    if (isAside) this.dialog.value?.close()
    else if (this.dialog.value?.open === false) this.dialog.value.showModal()
  }

  /** Draws the small pack in the button. */
  private async dress(): Promise<void> {
    const { looks } = this
    const look = await looks.of(this.shown ?? this.site.nfts?.[0] ?? standIn(7))
    if (looks !== this.looks) return
    const { canvas, context } = makeCanvas(132, 198)
    printSmallPack(context, look)
    this.look = look
    this.small = canvas
    this.requestUpdate()
  }

  private home(): Spot {
    const thing = this.renderRoot.querySelector(".thing")
    if (thing !== null) return this.spotOf(thing, 1)
    const root = this.root.value

    return { x: (root?.clientWidth ?? 0) / 2, y: root?.clientHeight ?? 0, h: 60 }
  }

  private spotOf(element: Element, part: number): Spot {
    const box = element.getBoundingClientRect()
    const root = this.root.value?.getBoundingClientRect()

    return {
      x: box.left + box.width / 2 - (root?.left ?? 0),
      y: box.top + box.height / 2 - (root?.top ?? 0),
      h: box.height * part
    }
  }

  /** The part of the window that an on-screen keyboard leaves. A phone also slides the window down to the field that is typed in. */
  private readonly fit = (): void => {
    const view = window.visualViewport
    const root = this.root.value
    // Pinch zoom resizes it too, and only the keyboard should move things.
    if (root === undefined || view === null || this.isInline || view.scale !== 1) return
    root.style.height = `${view.height}px`
    root.style.top = `${view.offsetTop}px`
  }

  private readonly point = (event: PointerEvent): void => {
    const box = this.root.value?.getBoundingClientRect()
    if (box !== undefined) this.awakening.stage?.setPointer({ x: event.clientX - box.left, y: event.clientY - box.top })
  }

  private readonly toggleSound = (): void => {
    const { player } = this.awakening
    player.setMuted(!player.isMuted)
    this.requestUpdate()
  }

  /** Each step has one thing to press, and it takes the keyboard. */
  private focusMain(): void {
    const { isReady, step } = this.awakening
    const isShown = isReady || step === "connect" || step === "choose"
    const isUp = this.isInline || this.dialog.value?.open === true
    if (!this.isOpen || !isUp || !isShown) return
    const isNew = step !== this.wasStep
    this.wasStep = step
    const holder = this.renderRoot instanceof ShadowRoot ? this.renderRoot.activeElement : null
    // In the page, it does not take the keyboard from somebody who is doing something else. Over the page, it takes it back when the
    // button that had it is gone.
    if (this.isInline ? !isNew || holder === null : !isNew && holder !== null) return
    const main = this.renderRoot.querySelector<HTMLElement>("[data-main]") ?? this.root.value
    if (step !== "naming") main?.focus({ preventScroll: true })
  }
}

/**
 * Registers the element, unless the page has it already.
 *
 * @stability unstable
 * @category constructors
 * @since 0.1.0
 */
export const define = (): void => {
  AwakenPack.define()
  if (customElements.get(tagName) === undefined) customElements.define(tagName, AwakenButton)
}
