/** What the button opens: the steps, and what is drawn for them. It is a file of its own, so a page with only the button never loads it. */
import { type CSSResult, html, nothing, type TemplateResult } from "lit"
import { createRef, ref } from "lit/directives/ref.js"

import type { Actions } from "../../Actions.ts"
import type { Style } from "../../Appearance.ts"
import * as AwakenPack from "../../AwakenPack.ts"
import type { Config } from "../../Config.ts"
import type { OwnedNft } from "../../OwnedNft.ts"
import type { Way } from "../../Share.ts"
import { actionsOf } from "../agent/lazily.ts"
import { namingOf } from "../agent/naming.ts"
import type { Spot } from "../stage/layout.ts"
import { wait } from "../stage/timeline.ts"
import { Awakening, type Entrance, type Host, type Site } from "./awakening.ts"
import { renderCorners } from "./frame.ts"
import { createTurn } from "./gestures.ts"
import { Holdings } from "./holdings.ts"
import { NameField } from "./nameField.ts"
import { type Opening, openings } from "./opening.ts"
import { renderStage } from "./overlay.ts"
import { overlayStyles } from "./overlayStyles.ts"
import { renderConnect, renderPicker } from "./picker.ts"
import { pickerStyles } from "./pickerStyles.ts"
import { Sharing } from "./sharing.ts"
import { sharingStyles } from "./sharingStyles.ts"

/** @internal */
export const flowStyles: ReadonlyArray<CSSResult> = [overlayStyles, sharingStyles, pickerStyles]

/** A list that takes longer than this many seconds is waited for in sight. */
const shortWait = 1.2

/** What the site gave the element, as it is. @internal */
export interface Given {
  readonly config: Config | null
  readonly nfts: ReadonlyArray<OwnedNft> | undefined
  readonly nft: OwnedNft | null
  readonly account: string | null | undefined
  readonly actions: Actions
  readonly parent: string
}

/** What the element does for the flow. @internal */
export interface Owner extends Omit<Host, "mark" | "site" | "tell"> {
  readonly given: () => Given
  readonly tell: (event: string, detail: Record<string, unknown>) => void
  readonly spotOf: (element: Element, part: number) => Spot
  readonly close: () => void
  /** It is part of the page, and not over it. */
  readonly isInline: () => boolean
  /** It was opened, and is not closed yet. */
  readonly isOpen: () => boolean
  /** Somebody can see it: it can be open and out of the way of the site's own dialog. */
  readonly isUp: () => boolean
  /** More of the visitor's NFTs are known, or more about them. */
  readonly restocked: () => void
  /** What is focused in the element. */
  readonly focused: () => Element | null
}

/** @internal */
export class Flow {
  readonly awakening: Awakening
  readonly holdings: Holdings
  private readonly owner: Owner
  private readonly field: NameField
  private readonly mark = createRef<HTMLElement>()
  private readonly sharing: Sharing
  private readonly turn
  private way: { readonly style: Style; readonly opening: Opening } | null = null
  /** What the SDK does. */
  private chain: Actions = {}
  private search = ""
  private wasStep: Awakening["step"] = null

  constructor(owner: Owner) {
    this.owner = owner
    AwakenPack.define()
    this.awakening = new Awakening({ ...owner, site: () => this.site, mark: () => this.mark.value ?? null })
    this.holdings = new Holdings({
      config: () => owner.given().config,
      account: () => this.site.account,
      given: () => {
        const { nft, nfts } = owner.given()

        return nft === null ? nfts : [nft]
      },
      status: () => this.site.actions.status,
      learn: (nft, awakened) => this.awakening.learn(nft, awakened),
      tell: (error) => owner.tell("failed", { error }),
      changed: () => void this.restock()
    })
    this.field = new NameField(this.awakening)
    this.sharing = new Sharing({
      awakening: this.awakening,
      update: () => void owner.update(),
      tell: (way: Way) => owner.tell("shared", { nft: this.awakening.nft, way })
    })
    this.turn = createTurn(owner.root, this.awakening)
    this.configure()
  }

  /** The site gave it another config. */
  configure(): void {
    const { config } = this.owner.given()
    this.chain = config === null ? {} : actionsOf(config)
  }

  /** What the site gave the element, and what the SDK found for it. */
  get site(): Site {
    const { account, actions, config, nft, nfts, parent } = this.owner.given()
    const { holdings } = this

    return {
      nft,
      nfts: nfts ?? holdings.nfts,
      hasMore: holdings.next !== null,
      arrived: () => holdings.load(),
      account,
      actions: { ...this.chain, ...actions },
      parent: (config === null ? undefined : namingOf(config)?.issuer.parent) ?? parent
    }
  }

  /** How the style on the stage is opened. */
  private get opening(): Opening {
    const { style } = this.awakening.settings
    if (this.way?.style !== style) {
      this.way = { style, opening: openings[style](this.owner.root, this.awakening) }
    }

    return this.way.opening
  }

  /** Loads what opening needs, and builds nothing yet. */
  async loadAhead(): Promise<void> {
    await Promise.all([this.holdings.load(), this.awakening.backstage.load()])
  }

  /** Somebody is about to open it. */
  async getReady(): Promise<void> {
    await Promise.all([this.holdings.load(), this.awakening.backstage.ready()])
  }

  /** Answers when it is known what the visitor has, or that this takes a while. */
  async meet(): Promise<void> {
    if (this.site.account !== null) await Promise.race([this.holdings.load(), wait(shortWait)])
  }

  async begin(entrance: Entrance): Promise<void> {
    this.search = ""
    await this.awakening.begin(entrance)
  }

  /** The element was drawn again. */
  updated(): void {
    const { awakening } = this
    this.field.follow(awakening.step === "naming" && awakening.isAsking && awakening.request !== "asking")
    this.sharing.follow(awakening.step === "awake" && !awakening.isLeaving)
    this.focusMain()
  }

  /** Escape closes what is on top first. */
  closeTop(): void {
    if (this.sharing.isOpen) this.sharing.close()
    else this.owner.close()
  }

  /** Puts everything away. */
  end(): void {
    this.wasStep = null
    this.field.stop()
    this.awakening.end()
  }

  render(): TemplateResult {
    const { awakening, holdings, owner, site } = this
    const { isBroken, isReady, settings, speech, step } = awakening
    const { words } = settings
    const isStage = step !== "connect" && step !== "choose"

    return html`
      <div class="scene" aria-hidden="true" ?data-off=${!isReady || !isStage}>${awakening.backstage.canvas}</div>
      <span ${ref(this.mark)} class="fingertip" aria-hidden="true" ?hidden=${step !== "sealed" || !isReady}></span>
      ${step === "connect" ? renderConnect(awakening, owner.looks(), owner.settings().words) : nothing}
      ${
      step !== "choose" ? nothing : renderPicker({
        awakening,
        looks: owner.looks(),
        words: owner.settings().words,
        nfts: site.nfts,
        hasFailed: holdings.hasFailed,
        next: holdings.next,
        misses: holdings.misses,
        search: this.search,
        canConnect: owner.given().actions.connect !== undefined,
        onRetry: () => void holdings.retry(),
        onEnd: () => void holdings.more(),
        onSearch: (text) => {
          this.search = text
          void owner.update()
        },
        onPick: (nft, tile) => void awakening.pick(nft, owner.spotOf(tile.querySelector("awakened-pack") ?? tile, 0.94))
      })
    }
      ${
      isStage
        ? renderStage({
          awakening,
          field: this.field,
          opening: this.opening,
          turn: this.turn,
          sharing: this.sharing,
          onDone: owner.isInline() ? null : owner.close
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
        onSound: () => {
          awakening.player.setMuted(!awakening.player.isMuted)
          void owner.update()
        },
        onClose: owner.isInline() ? null : owner.close
      })
    }
      <p class="hidden" aria-live="polite">${step === "waking" ? words.waking : speech?.text ?? ""}</p>
    `
  }

  /** More of the visitor's NFTs are known, or more about them. */
  private async restock(): Promise<void> {
    await this.owner.update()
    this.owner.restocked()
    if (this.owner.isOpen()) await this.awakening.follow()
  }

  /** Each step has one thing to press, and it takes the keyboard. */
  private focusMain(): void {
    const { isReady, step } = this.awakening
    const isShown = isReady || step === "connect" || step === "choose"
    if (step === null || !isShown || !this.owner.isUp()) return
    const isNew = step !== this.wasStep
    this.wasStep = step
    const holder = this.owner.focused()
    // In the page, it does not take the keyboard from somebody who is doing something else. Over the page, it takes it back when the
    // button that had it is gone.
    if (this.owner.isInline() ? !isNew || holder === null : !isNew && holder !== null) return
    const root = this.owner.root()
    const main = root?.querySelector<HTMLElement>("[data-main]") ?? root
    if (step !== "naming") main?.focus({ preventScroll: true })
  }
}
