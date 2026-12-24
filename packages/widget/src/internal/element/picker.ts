/** The steps before there is an NFT: connecting a wallet, and choosing who wakes up. */
import { html, nothing, type TemplateResult } from "lit"
import { repeat } from "lit/directives/repeat.js"
import { styleMap } from "lit/directives/style-map.js"

import type { OwnedNft } from "../../OwnedNft.ts"
import type { Words } from "../../Words.ts"
import { idOf, titleOf } from "../look/look.ts"
import type { Awakening } from "./awakening.ts"
import { icons } from "./icons.ts"
import { type Looks, standIn } from "./looks.ts"

/** From this many on, there is a search field. */
const manyFrom = 13

const fan = [standIn(6), standIn(21), standIn(7)] as const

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

const imageOf = ({ image: { thumbnailUrl, url } }: OwnedNft): string | null =>
  [thumbnailUrl, url].find((link) => link !== null && /^(?:https|data|blob):/iu.test(link)) ?? null

/** @internal */
export interface Picker {
  readonly awakening: Awakening
  readonly looks: Looks
  readonly words: Words
  readonly nfts: ReadonlyArray<OwnedNft> | undefined
  readonly search: string
  readonly canConnect: boolean
  readonly onSearch: (text: string) => void
  readonly onPick: (nft: OwnedNft, tile: HTMLElement) => void
}

const matches = (search: string) => {
  const wanted = search.trim().toLowerCase()

  return (nft: OwnedNft): boolean =>
    wanted === "" ||
    [titleOf(nft), nft.collection.name ?? "", `#${nft.tokenId}`].some((text) => text.toLowerCase().includes(wanted))
}

/** @internal */
export const renderPicker = (
  { awakening, canConnect, looks, nfts, onPick, onSearch, search, words }: Picker
): TemplateResult => {
  if (nfts?.length === 0) {
    return html`
      <div class="picker">
        <div class="middle" style="grid-row: 1 / -1">
          <p class="title">${words.noneTitle}</p>
          <p class="text">${words.noneText}</p>
          ${
      canConnect
        ? html`<button type="button" class="key" data-main @click=${() =>
          awakening.switchWallet()}>${words.switchWallet}</button>`
        : nothing
    }
        </div>
      </div>
    `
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
        ${nfts !== undefined && shown.length === 0 ? html`<p class="text" role="status">${words.noMatch}</p>` : nothing}
        ${nfts === undefined ? html`<p class="hidden" role="status">${words.loading}</p>` : nothing}
      </header>
      <ul class="list" aria-labelledby="choose" aria-busy=${nfts === undefined}>
        ${
    nfts === undefined
      ? Array.from({ length: 6 }, (_, i) =>
        html`<li style="--i: ${i}" aria-hidden="true"><div class="waiting"></div></li>`)
      : repeat(shown, idOf, (nft, i) => {
        const woken = awakening.woken.get(idOf(nft))
        const image = imageOf(nft)
        const sub = woken === undefined ? nft.collection.name : words.awakeMark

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
                ${image === null ? nothing : html`<img class="face" src=${image} alt="" loading="lazy">`}
                <span class="caption">
                  ${woken?.name || titleOf(nft)}
                  ${sub === null ? nothing : html`<small>${sub}</small>`}
                </span>
              </button>
            </li>`
      })
  }
      </ul>
    </div>
  `
}
