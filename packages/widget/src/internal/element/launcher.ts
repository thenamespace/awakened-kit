/** The part that is always on the page. A small pack sticks out of the button, and once that has been opened, the card does. */
import { html, nothing, type TemplateResult } from "lit"

import type { Look } from "../look/look.ts"
import type { Resolved } from "../look/resolve.ts"

/** @internal */
export interface Launcher {
  readonly settings: Resolved
  readonly look: Look | null
  /** `null` until the button's NFT is known, and set when there is only one it can be about. */
  readonly title: string | null
  /** Set once it has been woken: empty without a name. */
  readonly name: string | null
  readonly small: HTMLCanvasElement | null
  /** What sticks out of the button is on the stage. */
  readonly isOut: boolean
  /** The awakening covers the page. */
  readonly isAway: boolean
  readonly onOpen: () => void
  readonly onNear: () => void
}

/** @internal */
export const renderLauncher = (
  { isAway, isOut, look, name, onNear, onOpen, settings: { button, words }, small, title }: Launcher
): TemplateResult => {
  const main = title === null ? words.open : name === null ? words.openNft : name === "" ? words.openUnnamed : name
  const label = title === null ? main : `${main}, ${title}`

  return html`
    <button
      type="button"
      class="launcher"
      part="button"
      data-style=${button.style}
      data-theme=${button.theme}
      data-position=${button.position}
      ?data-away=${isAway}
      aria-haspopup="dialog"
      aria-label=${label}
      @click=${onOpen}
      @pointerenter=${onNear}
      @focus=${onNear}
    >
      <span class="thing" ?data-out=${isOut} aria-hidden="true">
        <span class="tilt">
          <span class=${name === null ? "small-pack" : "small-card"}>
            ${name === null || look === null ? small : look.artwork.picture}
          </span>
        </span>
      </span>
      ${
    button.style === "icon" ? nothing : html`
        <span class="label">
          <span class="main">${main}</span>
          ${title === null || button.style === "pill" ? nothing : html`<span class="sub">${title}</span>`}
        </span>`
  }
    </button>
  `
}
