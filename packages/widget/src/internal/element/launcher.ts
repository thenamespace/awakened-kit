/** The part that is always on the page. A small pack sticks out of the button, and once that has been opened, what is left of it does. */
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
  /** The site gives names. */
  readonly canName: boolean
  /** What it looks like in the button, before and after. */
  readonly small: { readonly closed: HTMLCanvasElement; readonly awake: HTMLCanvasElement } | null
  /** What sticks out of the button is on the stage. */
  readonly isOut: boolean
  /** The awakening covers the page. */
  readonly isAway: boolean
  readonly onOpen: () => void
  readonly onNear: () => void
  readonly onPress: () => void
}

/** @internal */
export const renderLauncher = (
  { canName, isAway, isOut, look, name, onNear, onOpen, onPress, settings: { button, words }, small, title }: Launcher
): TemplateResult => {
  const isOwnName = name === "" && !canName
  const main = title === null
    ? words.open
    : name === null
    ? words.openNft
    : isOwnName
    ? title
    : name === ""
    ? words.openUnnamed
    : name
  const sub = isOwnName ? words.awakeMark : title
  const label = title === null ? main : `${main}, ${sub}`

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
      @pointerenter=${(event: PointerEvent) => {
    // A finger has no moment over the button. Its press comes right after this, and building the scene would hold the click up.
    if (event.pointerType !== "touch") onNear()
  }}
      @pointerdown=${onPress}
      @focus=${(event: FocusEvent) => {
    // A press focuses it too.
    if ((event.currentTarget as HTMLElement).matches(":focus-visible")) onNear()
  }}
    >
      <span class="thing" data-of=${look?.appearance.style ?? "card"} ?data-out=${isOut} aria-hidden="true">
        <span class="tilt">
          <span class=${name === null ? "small-pack" : "small-card"}>${
    name === null ? small?.closed : small?.awake
  }</span>
        </span>
      </span>
      ${
    button.style === "icon" ? nothing : html`
        <span class="label">
          <span class="main">${main}</span>
          ${title === null || button.style === "pill" ? nothing : html`<span class="sub">${sub}</span>`}
        </span>`
  }
    </button>
  `
}
