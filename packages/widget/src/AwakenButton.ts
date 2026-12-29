/**
 * The `<awakened-button>` custom element: the button a website embeds, and the awakening it opens.
 *
 * **Details**
 *
 * - It shows every step: connecting, choosing, opening the pack, the egg or the ice, waking and naming. With a `config` the SDK does the work on the chain.
 *   Without one the site does it, with `actions`.
 * - Importing the module registers nothing. Call `define` once.
 * - The page loads the button and nothing else. What opening needs, such as the 3D, the pictures and the sounds, loads when the page is
 *   idle, and `preload` can put it off. A click before that opens it all the same, with a picture until the rest is there.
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
import { adoptStyles, html, LitElement, nothing, type PropertyValues, type TemplateResult } from "lit"
import { createRef, ref } from "lit/directives/ref.js"
import type { Actions } from "./Actions.ts"
import type { Appearance } from "./Appearance.ts"
import type { Config } from "./Config.ts"
import { namingOf } from "./internal/agent/naming.ts"
import { Outlet } from "./internal/audio/outlet.ts"
import { base } from "./internal/element/baseStyles.ts"
import type { Flow } from "./internal/element/flow.ts"
import { renderClose, renderPage } from "./internal/element/frame.ts"
import { frameStyles } from "./internal/element/frameStyles.ts"
import { keyOf } from "./internal/element/keyColours.ts"
import { renderLauncher } from "./internal/element/launcher.ts"
import { launcherStyles } from "./internal/element/launcherStyles.ts"
import { Looks, standIn } from "./internal/element/looks.ts"
import { lockScroll, savesData, whenIdle } from "./internal/element/page.ts"
import { Poster } from "./internal/element/poster.ts"
import { makeCanvas } from "./internal/look/canvas.ts"
import { idOf, type Look, titleOf } from "./internal/look/look.ts"
import { resolve, type Resolved } from "./internal/look/resolve.ts"
import { loadFonts } from "./internal/print/type.ts"
import type { Spot } from "./internal/stage/layout.ts"
import { type Cover, styles } from "./internal/style/styles.ts"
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
  static override styles = [base, launcherStyles, frameStyles]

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
   * button. Either way a click opens it at once: until the rest is there, it shows a picture of the pack, the egg or the ice.
   */
  declare preload: "idle" | "near"

  private looks: Looks = new Looks({})
  private settings: Resolved = resolve({})
  private readonly outlet = new Outlet()
  private readonly root = createRef<HTMLElement>()
  private readonly dialog = createRef<HTMLDialogElement>()
  /** What the site adds under the buttons. */
  private readonly extra = createRef<HTMLElement>()
  /** The steps, once they are loaded. */
  private flow: Flow | null = null
  private loading: Promise<Flow> | null = null
  /** Stands in for what is opening. */
  private poster: Poster | null = null
  /** The one that fades away over what it stood for. */
  private fading: Poster | null = null
  private isOpen = false
  /** It is put back, because it was closed before it was there. */
  private isLeaving = false
  private rest: () => void = () => undefined
  private isAside = false
  /** Until when it opens by itself once somebody is connected. */
  private wantedUntil = 0
  /** Goes up each time something else is asked of it, so the last one wins. */
  private asked = 0
  private look: Look | null = null
  private cover: Cover | null = null
  private small: { readonly closed: HTMLCanvasElement; readonly awake: HTMLCanvasElement } | null = null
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
  }

  /** Opens the awakening. Call it from a click or a key press, or the browser keeps it silent. */
  open(): void {
    if (this.isOpen) return
    this.wantedUntil = 0
    this.unlockSound()
    this.isOpen = true
    void this.start(this.home())
  }

  /** Closes it, after everything went back into the button. In the page it starts again instead. */
  async close(): Promise<void> {
    if (this.isInline) return this.start(null)
    if (!this.isOpen || this.isLeaving) return
    const { flow, poster } = this
    if (poster === null && flow !== null) return flow.awakening.leave()
    // Whatever was about to open does not.
    this.asked += 1
    flow?.end()
    this.isLeaving = true
    this.requestUpdate()
    await poster?.back(this.home())
    this.end()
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
    this.asked += 1
    const { asked } = this
    const [flow] = await Promise.all([this.loadFlow(), this.mount()])
    if (asked !== this.asked) return
    this.poster = null
    const { name = "Momo", nft = this.nft ?? flow.site.nfts?.[0] ?? standIn(7) } = options
    await flow.awakening.jump(step, name, nft)
  }

  /** @internal */
  override connectedCallback(): void {
    super.connectedCallback()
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
    this.rest()
    this.unlock()
    this.flow?.end()
    this.flow?.awakening.player.close()
    this.outlet.close()
    this.poster = null
    this.isLeaving = false
    this.isOpen = false
  }

  /** @internal */
  protected override willUpdate(changed: PropertyValues<this>): void {
    if (changed.has("config")) this.flow?.configure()
    if (this.isAnother(changed)) this.flow?.holdings.clear()
    if (!changed.has("appearance")) return
    this.looks = new Looks(this.appearance)
    this.settings = resolve(this.looks.general)
  }

  /** @internal */
  protected override firstUpdated(): void {
    // The label is set in it. The rest of the widget needs it too, and later is soon enough for that.
    if (this.settings.page.font === null) void loadFonts(null)
    // A preview may have opened it already.
    if (this.isInline && !this.isOpen) this.show()
  }

  /** @internal */
  protected override updated(changed: PropertyValues<this>): void {
    const { flow } = this
    const isAnother = this.isAnother(changed)
    if (changed.has("appearance") || isAnother) {
      void this.dress()
      this.loadAhead()
    }
    if (changed.has("appearance")) void flow?.awakening.restyle()
    if (isAnother && this.isOpen) {
      void flow?.holdings.load()
      void this.updateComplete.then(() => flow?.awakening.follow())
    } else if (isAnother && Date.now() < this.wantedUntil && this.accountNow !== null) this.open()
    if (!this.isOpen) return
    this.unveil()
    flow?.updated()
  }

  /** @internal */
  protected override render(): TemplateResult {
    const { awakening } = this.flow ?? {}
    const key = keyOf(this.isOpen ? awakening?.look ?? this.look : this.look)
    const { font } = this.settings.page
    this.style.setProperty("--key", key.face)
    this.style.setProperty("--key-ink", key.ink)
    if (font === null) this.style.removeProperty("--awakened-font")
    else this.style.setProperty("--awakened-font", font)
    if (this.isInline) return html`<div class="inline">${this.renderOverlay()}</div>`
    const nft = this.shown
    const woken = nft === null ? undefined : awakening?.woken.get(idOf(nft))

    return html`
      ${
      renderLauncher({
        settings: this.settings,
        look: this.look,
        title: nft === null ? null : titleOf(nft),
        name: woken?.name ?? null,
        canName: this.canName,
        small: this.small,
        isOut: this.isOpen && (this.poster !== null || awakening?.nft != null),
        isAway: this.isOpen && !this.isLeaving && awakening?.isLeaving !== true,
        onOpen: () => this.open(),
        onNear: () => this.prepare((flow) => flow.getReady()),
        onPress: () => {
          // The sound of a computer takes a moment to start, and a click is a moment longer than a press.
          this.unlockSound()
          this.prepare((flow) => flow.loadAhead())
        }
      })
    }
      <dialog
        ${ref(this.dialog)}
        aria-label=${this.settings.words.open}
        @cancel=${(event: Event) => {
      // Escape plays the exit too.
      event.preventDefault()
      if (this.flow === null) void this.close()
      else this.flow.closeTop()
    }}
        @close=${() => {
      // A second Escape closes it at once, without asking. The event comes late, so it may be up again by now.
      if (!this.isOpen || this.isAside || this.dialog.value?.open === true) return
      this.end()
    }}
      >${this.isOpen ? this.renderOverlay() : nothing}</dialog>
    `
  }

  private renderOverlay(): TemplateResult {
    const { flow } = this
    const { isLeaving = false, isReady = false, settings = this.settings, step = null } = flow?.awakening ?? {}
    const isStage = step !== "connect" && step !== "choose"

    // The page stays dim behind an on-screen keyboard, so it is not in the part that makes room for one.
    return html`
      ${renderPage(settings.page, { isStage, isLeaving: isLeaving || this.isLeaving })}
      <div
        ${ref(this.root)}
        class="root"
        tabindex="-1"
        @pointerdown=${this.unlockSound}
        @pointermove=${this.point}
        @pointerleave=${() => flow?.awakening.stage?.setPointer(null)}
      >
        ${step === null || flow === null ? nothing : flow.render()}
        ${step === null && !this.isInline ? renderClose(settings.words, () => void this.close()) : nothing}
        ${(this.poster ?? this.fading)?.element ?? nothing}
        <div ${ref(this.extra)} class="extra" ?data-filled=${
      this.querySelector(":scope > [slot='awake']") !== null
    } ?data-off=${step !== "awake" || !isReady || isLeaving}>
          <slot name="awake" @slotchange=${() => this.requestUpdate()}></slot>
        </div>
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
    const { flow, nft, nfts = flow?.holdings.nfts } = this
    const hasMore = flow !== null && flow.holdings.next !== null

    return nft ?? (nfts?.length === 1 && !hasMore ? nfts[0] ?? null : null)
  }

  /** Who is connected, as `account` says or the client of `config`. */
  private get accountNow(): string | null | undefined {
    const { account = this.config === null ? undefined : this.config.client.account ?? null } = this

    return account
  }

  /** The site gives names. */
  private get canName(): boolean {
    return this.actions.name !== undefined || (this.config !== null && namingOf(this.config) !== undefined)
  }

  /** What opening needs may be loaded before somebody opens it. */
  private get isAhead(): boolean {
    return !this.isInline && this.preload === "idle" && !savesData()
  }

  private loadFlow(): Promise<Flow> {
    this.loading ??= import("./internal/element/flow.ts").then(({ Flow: FlowOf, flowStyles }) => {
      if (this.renderRoot instanceof ShadowRoot) adoptStyles(this.renderRoot, [...AwakenButton.styles, ...flowStyles])
      this.flow = new FlowOf({
        outlet: this.outlet,
        given: () => ({
          config: this.config,
          nfts: this.nfts,
          nft: this.nft,
          account: this.accountNow,
          actions: this.actions,
          parent: this.parent
        }),
        looks: () => this.looks,
        settings: () => this.settings,
        root: () => this.root.value ?? null,
        foot: () => this.foot,
        home: () => this.home(),
        spotOf: (element, part) => this.spotOf(element, part),
        update: () => {
          this.requestUpdate()

          return this.updateComplete
        },
        step: (isAside) => this.stepAside(isAside),
        tell: (event, detail) => this.tell(event, detail),
        restocked: () => {
          void this.dress()
          if (!this.isOpen && this.isAhead) void this.flow?.awakening.backstage.load()
        },
        close: () => void this.close(),
        gone: () => this.gone(),
        defer: () => this.defer(),
        isInline: () => this.isInline,
        isOpen: () => this.isOpen,
        isUp: () => this.isOpen && (this.isInline || this.dialog.value?.open === true),
        focused: () => this.renderRoot instanceof ShadowRoot ? this.renderRoot.activeElement : null
      })
      this.requestUpdate()

      return this.flow
    }, (error: unknown) => {
      // Asked for again the next time.
      this.loading = null
      throw error
    })

    return this.loading
  }

  /** Loads for somebody who may open it. What does not load now is tried again when they do. */
  private prepare(run: (flow: Flow) => Promise<void>): void {
    if (this.isOpen) return
    this.loadFlow().then(run).catch((error: unknown) => this.tell("failed", { error }))
  }

  /** Loads what opening needs while nobody waits for it. */
  private loadAhead(): void {
    this.rest()
    if (this.isAhead) this.rest = whenIdle(() => this.prepare((flow) => flow.loadAhead()))
  }

  private readonly unlockSound = (): void => {
    if (this.settings.sound.isOn) this.outlet.open()
  }

  private tell(event: string, detail: Record<string, unknown>): void {
    this.dispatchEvent(new CustomEvent(event, { detail, bubbles: true, composed: true }))
  }

  private show(): void {
    this.isOpen = true
    void this.start(null)
  }

  /** The site's wallet dialog is still open, and does not say when it closes. So this one makes room, and comes back by itself. */
  private defer(): void {
    // In the page, nothing is in the way.
    if (this.isInline) return
    this.isAside = false
    this.wantedUntil = Date.now() + interest * 1000
    this.end()
  }

  /** Opens it at once: with the scene when that is built already, and otherwise with a picture of it. */
  private async start(from: Spot | null): Promise<void> {
    this.asked += 1
    const { asked, flow } = this
    if (from !== null && flow?.awakening.backstage.isReady === true) {
      await this.mount()
      // A preview was asked for in the meantime, or it was closed.
      return asked === this.asked ? flow.begin({ from }) : undefined
    }
    await this.mount()
    if (asked !== this.asked) return
    const picture = await this.hang(from)
    try {
      const loaded = await this.loadFlow()
      // Building the scene keeps the page busy, so the picture has to be on its way before that.
      await Promise.all([loaded.meet(), picture?.up])
      if (asked !== this.asked) return
      // Without a picture, the scene comes out of the button itself.
      await loaded.begin(picture === null && from !== null ? { from } : { landed: Promise.resolve(picture?.landed) })
    } catch (error) {
      if (asked !== this.asked) return
      this.tell("failed", { error })
      if (!this.isInline) await this.close()
    }
  }

  /** Puts the picture up. `null` for a click that came before the button had its own. */
  private async hang(
    from: Spot | null
  ): Promise<{ readonly up: Promise<unknown>; readonly landed: Promise<unknown> } | null> {
    const { cover, look } = this
    const root = this.root.value
    if (cover === null || look === null || root === undefined) return null
    const poster = new Poster(cover, look, { w: root.clientWidth, h: root.clientHeight, foot: this.foot })
    await poster.draw(loadFonts(look.appearance.print.font))
    this.poster = poster
    this.requestUpdate()
    await this.updateComplete
    this.flow?.awakening.player.play("slide")

    return poster.enter(from)
  }

  /** Takes the picture away once what it stands for can be seen. */
  private unveil(): void {
    const { flow, poster } = this
    if (poster === null || flow === null || this.isLeaving) return
    const { isBroken, isReady, step } = flow.awakening
    if (!isReady && !isBroken && step !== "connect" && step !== "choose") return
    this.poster = null
    this.fading = poster
    void poster.leave().then(() => {
      if (this.fading === poster) this.fading = null
      this.requestUpdate()
    })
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
    this.sizes ??= new ResizeObserver(() => this.flow?.awakening.measure())
    this.sizes.disconnect()
    this.sizes.observe(root)
    if (this.extra.value !== undefined) this.sizes.observe(this.extra.value)
    this.flow?.awakening.measure()
  }

  /** Closes it, whatever was going on. */
  private end(): void {
    this.asked += 1
    this.flow?.end()
    this.gone()
  }

  private gone(): void {
    this.isOpen = false
    this.isLeaving = false
    this.poster = null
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
    if (isAside) this.dialog.value?.close()
    else if (this.dialog.value?.open === false) this.dialog.value.showModal()
  }

  /** Draws what sticks out of the button. */
  private async dress(): Promise<void> {
    const { looks } = this
    const look = await looks.of(this.shown ?? (this.nfts ?? this.flow?.holdings.nfts)?.[0] ?? standIn(7))
    const { cover } = await styles[look.appearance.style].cover()
    if (looks !== this.looks) return
    const { h, w } = cover.small
    const [closed, awake] = [makeCanvas(w, h), makeCanvas(w, h)]
    cover.printSmall(closed.context, look)
    cover.printAwake(awake.context, look)
    this.cover = cover
    this.look = look
    this.small = { closed: closed.canvas, awake: awake.canvas }
    this.requestUpdate()
  }

  /** How much the site's own elements take at the bottom, in pixels. */
  private get foot(): number {
    return this.extra.value?.offsetHeight ?? 0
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
    if (box !== undefined) {
      this.flow?.awakening.stage?.setPointer({ x: event.clientX - box.left, y: event.clientY - box.top })
    }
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
  if (customElements.get(tagName) === undefined) customElements.define(tagName, AwakenButton)
}
