/** The steps before there is an NFT: connecting a wallet, and choosing who wakes up. */
import { html, noChange, nothing, type TemplateResult } from "lit"
import { AsyncDirective } from "lit/async-directive.js"
import { directive, type ElementPart } from "lit/directive.js"
import { keyed } from "lit/directives/keyed.js"
import { repeat } from "lit/directives/repeat.js"
import { styleMap } from "lit/directives/style-map.js"

import type { OwnedNft } from "../../OwnedNft.ts"
import type { Words } from "../../Words.ts"
import { idOf, numberOf, titleOf } from "../look/look.ts"
import { isUnrevealed } from "../look/unrevealed.ts"
import type { Awakening } from "./awakening.ts"
import { icons } from "./icons.ts"
import { faceOf, fan, type Looks } from "./looks.ts"

/** From this many on, there is a search field. */
const manyFrom = 13

/** @internal */
export const renderConnect = (awakening: Awakening, looks: Looks, words: Words): TemplateResult => {
  const isAsking = awakening.request === "asking"
  const text = awakening.request === "failed" ? words.connectFailed : words.connectText

  return html`
    <div class="picker">
      <div class="middle" style="grid-row: 1 / -1">
        <div class="fan" aria-hidden="true">
          ${
    fan.map((nft, i) =>
      html`<awakened-pack .looks=${looks} .nft=${nft} style=${
        styleMap({ "--i": i, "--turn": `${(i - 1) * 13}deg` })
      }></awakened-pack>`
    )
  }
        </div>
        <p class="title">${words.connectTitle}</p>
        <p class="text" role="status">${text}</p>
        <button type="button" class="key" data-main aria-disabled=${isAsking} @click=${() => awakening.connect()}>
          ${isAsking ? words.connecting : words.connect}
        </button>
      </div>
    </div>
  `
}

/** @internal */
export interface Picker {
  readonly awakening: Awakening
  readonly looks: Looks
  readonly words: Words
  readonly nfts: ReadonlyArray<OwnedNft> | undefined
  /** They could not be loaded. */
  readonly hasFailed: boolean
  /** Where the next page is, and `null` when these are all. */
  readonly next: string | null
  /** How often a page after the first could not be loaded. */
  readonly misses: number
  readonly search: string
  readonly canConnect: boolean
  readonly onSearch: (text: string) => void
  readonly onRetry: () => void
  /** The end of the list can be seen. */
  readonly onEnd: () => void
  readonly onPick: (nft: OwnedNft, tile: HTMLElement) => void
}

const matches = (search: string) => {
  const wanted = search.trim().toLowerCase()

  return (nft: OwnedNft): boolean =>
    wanted === "" ||
    [titleOf(nft), nft.collection.name ?? "", `#${nft.tokenId}`].some((text) => text.toLowerCase().includes(wanted))
}

/** In place of the list, when there is nothing to choose from. */
const renderEmpty = (title: string, text: string, button: string | null, onPress: () => void) =>
  html`
  <div class="picker">
    <div class="middle" style="grid-row: 1 / -1" role="status">
      <p class="title">${title}</p>
      <p class="text">${text}</p>
      ${
    button === null
      ? nothing
      : html`<button type="button" class="key" data-main @click=${onPress}>${button}</button>`
  }
    </div>
  </div>
`

/** Asks for the next page once it comes into view. Each page has an end of its own, so a short one asks again, and so does one that failed. */
class ListEnd extends AsyncDirective {
  private seen: IntersectionObserver | null = null

  override render(_onEnd: () => void): typeof noChange {
    return noChange
  }

  override update(part: ElementPart, [onEnd]: [() => void]): typeof noChange {
    if (this.seen !== null) return noChange
    this.seen = new IntersectionObserver((entries) => {
      if (entries.some(({ isIntersecting }) => isIntersecting)) onEnd()
    }, { root: part.element.closest(".list"), rootMargin: "0px 0px 60%" })
    this.seen.observe(part.element)

    return noChange
  }

  override disconnected(): void {
    this.seen?.disconnect()
  }
}

const listEnd = directive(ListEnd)

/** @internal */
export const renderPicker = (
  { awakening, canConnect, hasFailed, looks, misses, next, nfts, onEnd, onPick, onRetry, onSearch, search, words }:
    Picker
): TemplateResult => {
  if (hasFailed) return renderEmpty(words.listFailedTitle, words.listFailedText, words.retry, onRetry)
  if (nfts?.length === 0 && next === null) {
    return renderEmpty(
      words.noneTitle,
      words.noneText,
      canConnect ? words.switchWallet : null,
      () => void awakening.switchWallet()
    )
  }
  const shown = nfts?.filter(matches(search)) ?? []

  return html`
    <div class="picker">
      <header>
        <p class="title" id="choose">${words.chooseTitle}</p>
        ${
    (nfts?.length ?? 0) < manyFrom ? nothing : html`
          <label class="search">
            ${icons.search}
            <input
              type="search"
              aria-label=${words.search}
              placeholder=${words.search}
              .value=${search}
              @input=${(event: InputEvent) => onSearch((event.currentTarget as HTMLInputElement).value)}
            >
          </label>`
  }
        ${
    nfts !== undefined && nfts.length > 0 && shown.length === 0 && next === null
      ? html`<p class="text" role="status">${words.noMatch}</p>`
      : nothing
  }
        ${nfts === undefined ? html`<p class="hidden" role="status">${words.loading}</p>` : nothing}
      </header>
      <ul class="list" aria-labelledby="choose" aria-busy=${nfts === undefined}>
        ${
    nfts === undefined || nfts.length === 0
      ? Array.from({ length: 6 }, (_, i) =>
        html`<li style="--i: ${i}" aria-hidden="true"><div class="waiting"></div></li>`)
      : repeat(shown, idOf, (nft, i) => {
        const woken = awakening.woken.get(idOf(nft))
        const image = faceOf(nft)
        const sub = woken !== undefined
          ? words.awakeMark
          : isUnrevealed(nft)
          ? words.unrevealedMark
          : nft.collection.name

        return html`
            <li style="--i: ${Math.min(i, 12)}">
              <button
                type="button"
                class="tile"
                ?data-awake=${woken !== undefined}
                @click=${(event: MouseEvent) =>
          onPick(nft, event.currentTarget as HTMLElement)}
              >
                <awakened-pack aria-hidden="true" .looks=${looks} .nft=${nft}></awakened-pack>
                ${image === null ? nothing : html`<img class="face" src=${image} alt="" decoding="async">`}
                <span class="caption">
                  ${woken?.name || nft.name || numberOf(nft)}
                  ${sub === null ? nothing : html`<small>${sub}</small>`}
                </span>
              </button>
            </li>`
      })
  }
        ${
    next !== null
      ? keyed(`${misses}:${next}`, html`<li class="end" aria-hidden="true" ${listEnd(onEnd)}></li>`)
      : nothing
  }
      </ul>
    </div>
  `
}
