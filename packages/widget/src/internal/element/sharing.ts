/** The menu to share what woke: its picture, what a post would say, and the ways to send it. */
import { html, nothing, type TemplateResult } from "lit"
import { createRef, ref } from "lit/directives/ref.js"

import type { Way } from "../../Share.ts"
import type { Words } from "../../Words.ts"
import { voiceSeedOf } from "../look/look.ts"
import { type Post, postOf } from "../share/post.ts"
import type { Awakening } from "./awakening.ts"
import { icons } from "./icons.ts"

interface Needs {
  readonly awakening: Awakening
  readonly update: () => void
  readonly tell: (way: Way) => void
}

interface Picture {
  /** What it was made of: another look or another name needs another picture. */
  readonly of: string
  readonly look: unknown
  readonly file: Promise<Blob>
  url: string | null
  hasFailed: boolean
}

/** How long it says that something is done, in milliseconds. */
const praise = 2200
/** The menu ends this far over the place for words, where the row with its button is. */
const over = 2

const canSend = (): boolean => {
  if (typeof navigator.canShare !== "function") return false

  return navigator.canShare({ files: [new File([], "awake.png", { type: "image/png" })] })
}

/** @internal */
export class Sharing {
  isOpen = false
  private readonly needs: Needs
  private readonly button = createRef<HTMLButtonElement>()
  private readonly menu = createRef<HTMLElement>()
  private picture: Picture | null = null
  /** What was done a moment ago. */
  private done: Way | null = null
  /** The post is open, and whether the picture for it is on the clipboard. */
  private posted: "copied" | "bare" | null = null
  private resting: ReturnType<typeof setTimeout> | undefined

  constructor(needs: Needs) {
    this.needs = needs
  }

  /** There is something to share only while it is awake and on the stage. */
  follow(isAwake: boolean): void {
    if (!isAwake) return this.forget()
    // The look changed under it. What failed waits until somebody asks again.
    if (this.isOpen && this.picture?.hasFailed !== true) this.prepare()
  }

  /** Makes the picture, so it is there when the menu opens. */
  prepare(): void {
    const { awakening: { face, look, values }, update } = this.needs
    if (look === null) return
    const of = JSON.stringify([face, values])
    if (this.picture?.of === of && this.picture.look === look && !this.picture.hasFailed) return
    this.drop()
    const file = import("../share/picture.ts").then(({ makePicture }) => makePicture(look, face, values))
    const picture: Picture = { of, look, file, url: null, hasFailed: false }
    this.picture = picture
    file.then((blob) => {
      if (this.picture !== picture) return
      picture.url = URL.createObjectURL(blob)
      update()
    }, () => {
      picture.hasFailed = true
      update()
    })
  }

  close(): void {
    if (!this.isOpen) return
    this.isOpen = false
    this.posted = null
    this.needs.update()
    this.button.value?.focus({ preventScroll: true })
  }

  renderButton(words: Words): TemplateResult {
    return html`
      <button
        ${ref(this.button)}
        type="button"
        class="icon"
        aria-label=${words.share}
        aria-haspopup="dialog"
        aria-expanded=${this.isOpen}
        @pointerenter=${() => this.prepare()}
        @focus=${() => this.prepare()}
        @click=${this.toggle}
      >${icons.share}</button>
    `
  }

  render(): TemplateResult | typeof nothing {
    const { awakening } = this.needs
    const { look, places, settings: { share, words } } = awakening
    if (!this.isOpen || look === null || places === null) return nothing
    const post = this.post
    const others = share.ways.filter((way): way is Exclude<Way, "x"> =>
      way !== "x" && (way !== "more" || canSend()) && (way !== "link" || post.link !== null)
    )

    return html`
      <div class="veil" @click=${() => this.close()}></div>
      <div
        ${ref(this.menu)}
        class="share"
        role="dialog"
        aria-label=${words.share}
        tabindex="-1"
        style="--foil: ${look.palette.foil}; --end: ${places.underAwake - over}px"
        @keydown=${this.key}
      >
        ${this.renderPicture(words)}
        <div class="ways">
          ${share.ways.includes("x") ? this.renderPost(post, words) : nothing}
          ${
      others.length === 0 ? nothing : html`<div class="tiles">${others.map((way) => this.renderWay(way, words))}</div>`
    }
        </div>
      </div>
    `
  }

  private renderPicture(words: Words) {
    const { picture } = this
    const { settings: { share: { picture: { shape } } }, values } = this.needs.awakening
    if (picture?.hasFailed === true) return html`<p class="lost">${words.shareFailed}</p>`

    return html`
      <div class="poster" data-shape=${shape} aria-busy=${picture?.url == null}>
        ${picture?.url == null ? nothing : html`<img src=${picture.url} alt=${values["title"] ?? ""} draggable="true">`}
      </div>
    `
  }

  private renderPost({ text, url }: Post, words: Words) {
    return html`
      <p class="post">${text}</p>
      <a class="onx" href=${url} target="_blank" rel="noopener noreferrer" @click=${this.onX}>
        ${icons.x}<span>${words.shareX}</span>
      </a>
      <p class="hint" aria-live="polite">${
      this.posted === null ? words.shareHint : this.posted === "copied" ? words.sharePaste : words.shareAttach
    }</p>
    `
  }

  private renderWay(way: Exclude<Way, "x">, words: Words) {
    const label = { copy: words.shareCopy, save: words.shareSave, link: words.shareLink, more: words.shareMore }[way]
    const isDone = this.done === way

    return html`
      <button type="button" class="way" @click=${() => void this.send(way)}>
        ${isDone ? icons.done : icons[way === "copy" ? "picture" : way]}
        <span>${isDone && way !== "more" ? (way === "save" ? words.shareSaved : words.copied) : label}</span>
      </button>
    `
  }

  private get post(): Post {
    const { look, settings: { share }, values } = this.needs.awakening

    return postOf(share, values, look === null ? 0 : voiceSeedOf(look))
  }

  private readonly toggle = (): void => {
    if (this.isOpen) return this.close()
    this.needs.awakening.player.play("tap")
    this.isOpen = true
    this.posted = null
    this.prepare()
    this.needs.update()
    requestAnimationFrame(() => this.menu.value?.focus({ preventScroll: true }))
  }

  /** In a dialog, Escape arrives as its `cancel`. In the page there is none. */
  private readonly key = (event: KeyboardEvent): void => {
    if (event.key !== "Escape") return
    event.preventDefault()
    event.stopPropagation()
    this.close()
  }

  /** X takes no picture from a link. So it is put on the clipboard while the post opens. */
  private readonly onX = (): void => {
    void this.copyPicture().then((isCopied) => {
      this.posted = isCopied ? "copied" : "bare"
      this.needs.tell("x")
      this.needs.update()
    })
  }

  private async send(way: Exclude<Way, "x">): Promise<void> {
    const { awakening: { player }, tell } = this.needs
    const isDone = await {
      copy: () => this.copyPicture(),
      save: () => this.save(),
      link: () => navigator.clipboard.writeText(this.post.link ?? "").then(() => true, () => false),
      more: () => this.sendOn()
    }[way]()
    player.play(isDone ? "copy" : "cancel")
    if (!isDone) return
    tell(way)
    this.done = way
    this.needs.update()
    clearTimeout(this.resting)
    this.resting = setTimeout(() => {
      this.done = null
      this.needs.update()
    }, praise)
  }

  private copyPicture(): Promise<boolean> {
    const { picture } = this
    if (picture === null || picture.hasFailed || typeof ClipboardItem === "undefined") return Promise.resolve(false)
    try {
      // The picture may still be in the making. Asked for later, the browser would no longer allow it.
      return navigator.clipboard.write([new ClipboardItem({ "image/png": picture.file })]).then(() => true, () => false)
    } catch {
      // This page may not use the clipboard.
      return Promise.resolve(false)
    }
  }

  private get fileName(): string {
    const { title } = this.needs.awakening.values
    const name = (title ?? "").toLowerCase().replaceAll(/[^\p{L}\p{N}]+/gu, "-").replaceAll(/^-|-$/gu, "")

    return `${name === "" ? "agent" : name}.png`
  }

  private async save(): Promise<boolean> {
    const url = this.picture?.url
    if (url == null) return false
    const link = document.createElement("a")
    link.href = url
    link.download = this.fileName
    link.click()

    return true
  }

  /** Hands it to the apps of the device. Closing their list is an answer too. */
  private async sendOn(): Promise<boolean> {
    const { link, text } = this.post
    const blob = await this.picture?.file.catch(() => null)
    if (blob == null) return false
    const files = [new File([blob], this.fileName, { type: "image/png" })]

    return navigator.share({ files, text: link === null ? text : `${text} ${link}` }).then(() => true, () => false)
  }

  private forget(): void {
    this.isOpen = false
    this.posted = null
    this.done = null
    this.drop()
  }

  private drop(): void {
    if (this.picture?.url != null) URL.revokeObjectURL(this.picture.url)
    this.picture = null
  }
}
