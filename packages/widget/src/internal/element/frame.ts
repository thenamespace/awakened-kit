/** What is around every step: the dimmed page, and the small controls in the corners. */
import { html, nothing, type TemplateResult } from "lit"
import { styleMap } from "lit/directives/style-map.js"

import type { Words } from "../../Words.ts"
import type { Resolved } from "../look/resolve.ts"
import type { Awakening } from "./awakening.ts"
import { icons } from "./icons.ts"

/** @internal */
export const renderPage = (
  { blur, color, dim, image }: Resolved["page"],
  { isLeaving, isStage }: { readonly isStage: boolean; readonly isLeaving: boolean }
): TemplateResult => {
  const style = styleMap({
    // A list over a page is harder to read than one pack.
    "--dim": isStage ? dim : Math.max(dim, 0.92),
    "--dim-color": color,
    backgroundImage: image === null ? null : `url(${JSON.stringify(image)})`,
    backdropFilter: blur > 0 ? `blur(${blur}px)` : null
  })

  return html`<div class="page" style=${style} ?data-off=${isLeaving}></div>`
}

const renderIcon = (icon: TemplateResult, label: string, onPress: () => void) =>
  html`<button type="button" class="icon" aria-label=${label} @click=${onPress}>${icon}</button>`

/** The way out, before the rest is there. @internal */
export const renderClose = ({ close }: Words, onClose: () => void): TemplateResult =>
  html`<div class="corner end">${renderIcon(icons.close, close, onClose)}</div>`

/** @internal */
export const renderCorners = (
  awakening: Awakening,
  { onClose, onSound }: { readonly onSound: () => void; readonly onClose: (() => void) | null }
): TemplateResult => {
  const { hasList, isLeaving, player: { isMuted }, request, settings: { sound, words }, step } = awakening
  const canGoBack = hasList && (step === "sealed" || step === "asleep") && request !== "asking" && !isLeaving

  return html`
    <div class="corner start" ?data-off=${!canGoBack}>
      ${renderIcon(icons.back, words.back, () => awakening.back())}
    </div>
    <div class="corner end" ?data-off=${step === "waking" || isLeaving}>
      ${
    sound.isOn
      ? renderIcon(isMuted ? icons.soundOff : icons.soundOn, isMuted ? words.soundOn : words.soundOff, onSound)
      : nothing
  }
      ${onClose === null ? nothing : renderIcon(icons.close, words.close, onClose)}
    </div>
  `
}
