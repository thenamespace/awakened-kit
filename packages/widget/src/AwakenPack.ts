/**
 * The `<awakened-pack>` custom element: a picture of an NFT's pack, egg or block of ice, for a list or a page of your own.
 *
 * **Details**
 *
 * It is a still picture. It is drawn when it comes into view, by one hidden renderer that all of them share.
 *
 * **Example** (A pack on a page)
 *
 * ```ts
 * import { AwakenPack } from "@awakened-fun/widget"
 *
 * AwakenPack.define()
 *
 * const pack = document.createElement("awakened-pack") as AwakenPack.AwakenPack
 * pack.nft = nft
 * pack.appearance = { preset: "holo" }
 * document.body.append(pack)
 * ```
 *
 * @stability unstable
 * @since 0.1.0
 */
import { css, html, LitElement, type PropertyValues, type TemplateResult } from "lit"
import type { Appearance } from "./Appearance.ts"
import { Looks } from "./internal/element/looks.ts"
import { makeCanvas } from "./internal/look/canvas.ts"
import type { OwnedNft } from "./OwnedNft.ts"

/**
 * The tag of the element.
 *
 * @stability unstable
 * @category constants
 * @since 0.1.0
 */
export const tagName = "awakened-pack"

/**
 * The element's class.
 *
 * @stability unstable
 * @category models
 * @since 0.1.0
 */
export class AwakenPack extends LitElement {
  /** @internal */
  static override properties = {
    nft: { attribute: false },
    appearance: { attribute: false },
    looks: { attribute: false }
  }

  /** @internal */
  static override styles = css`
    :host {
      display: block;
      aspect-ratio: 308 / 400;
    }
    canvas {
      display: block;
      width: 100%;
      height: 100%;
      object-fit: contain;
    }
    /* The shape of a pack, until there is one. */
    .waiting {
      height: 84%;
      margin: 9% 11% 0 15%;
      border-radius: 3px;
      background: rgb(128 128 140 / 0.18);
    }
    .waiting[data-of="egg"] {
      margin: 8% 9%;
      border-radius: 50% / 60% 60% 40% 40%;
    }
    .waiting[data-of="ice"] {
      height: 74%;
      margin: 17% 9%;
      border-radius: 6%;
    }
    @media (prefers-reduced-motion: no-preference) {
      canvas {
        animation: appear 220ms ease-out;
      }
    }
    @keyframes appear {
      from {
        opacity: 0;
      }
    }
  `

  /** The NFT to show. */
  declare nft: OwnedNft | null
  /** How it looks. */
  declare appearance: Appearance
  /** @internal */
  declare looks: Looks | null
  private picture: HTMLCanvasElement | null = null
  private drawn: string | null = null
  private isSeen = false
  private readonly watcher: IntersectionObserver | null

  constructor() {
    super()
    this.nft = null
    this.appearance = {}
    this.looks = null
    this.watcher = typeof IntersectionObserver === "undefined" ? null : new IntersectionObserver((entries) => {
      this.isSeen = entries.at(-1)?.isIntersecting ?? false
      void this.draw()
    }, { rootMargin: "200px" })
  }

  /** @internal */
  override connectedCallback(): void {
    super.connectedCallback()
    this.watcher?.observe(this)
  }

  /** @internal */
  override disconnectedCallback(): void {
    super.disconnectedCallback()
    this.watcher?.disconnect()
  }

  /** @internal */
  protected override updated(changed: PropertyValues<this>): void {
    if (!changed.has("nft") && !changed.has("appearance") && !changed.has("looks")) return
    this.drawn = null
    void this.draw()
  }

  /** @internal */
  protected override render(): TemplateResult {
    const { style = "card" } = this.looks?.general ?? this.appearance

    return html`${this.picture ?? html`<div class="waiting" data-of=${style}></div>`}`
  }

  private async draw(): Promise<void> {
    const { nft } = this
    if (!this.isSeen || nft === null || this.clientWidth === 0) return
    const width = Math.round(this.clientWidth * Math.min(2, window.devicePixelRatio))
    const looks = this.looks ?? new Looks(this.appearance)
    const wanted = `${width} ${nft.chainId} ${nft.address} ${nft.tokenId}`
    if (this.drawn === wanted) return
    this.drawn = wanted
    const { appearance, looks: given } = this
    const picture = await looks.picture(nft, width)
    // Something else may be wanted by now.
    if (this.nft !== nft || this.appearance !== appearance || this.looks !== given) return
    // The picture may be shown elsewhere too, and a canvas can only be in one place.
    const { canvas, context } = makeCanvas(picture.width, picture.height)
    context.drawImage(picture, 0, 0)
    this.picture = canvas
    this.requestUpdate()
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
  if (customElements.get(tagName) === undefined) customElements.define(tagName, AwakenPack)
}
