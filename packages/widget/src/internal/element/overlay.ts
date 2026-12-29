/** What is over the page: the scene, the live areas on top of it, and one place under the card for words. */
import { html, nothing, type TemplateResult } from "lit"
import { keyed } from "lit/directives/keyed.js"
import { styleMap } from "lit/directives/style-map.js"

import { titleOf } from "../look/look.ts"
import { isUnrevealed } from "../look/unrevealed.ts"
import type { Box, Places } from "../stage/layout.ts"
import type { Awakening } from "./awakening.ts"
import type { Drag } from "./drag.ts"
import { turnOver } from "./gestures.ts"
import { labelOf } from "./label.ts"
import { hasMouse, type NameField } from "./nameField.ts"
import type { Opening } from "./opening.ts"
import type { Sharing } from "./sharing.ts"

const place = ({ h, w, x, y }: Box) => styleMap({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })

/** What is still closed, to take hold of. It shows focus itself, by coming forward. */
const renderClosed = (awakening: Awakening, { closed: { h, w, x, y } }: Places, title: string, opening: Opening) => {
  const { byKey, cursor, drag, reach: { left, right } } = opening

  return html`
    <button
      type="button"
      class="area"
      data-main
      data-cursor=${cursor}
      aria-label=${opening.say(awakening.settings.words).label.replaceAll("{nft}", title)}
      style=${place({ x: x - left, y: y - 8, w: w + left + right, h: h + 16 })}
      @pointerdown=${drag.down}
      @pointermove=${drag.move}
      @pointerup=${drag.up}
      @pointercancel=${drag.lose}
      @click=${(event: MouseEvent) => {
    // Pointers are handled as drags. What is left is Enter, Space and assistive tech.
    if (event.detail === 0) byKey()
  }}
      @focus=${(event: FocusEvent) =>
    awakening.stage?.attend((event.currentTarget as HTMLElement).matches(":focus-visible"))}
      @blur=${() => awakening.stage?.attend(false)}
    ></button>
  `
}

/** Two lines: what this is, then what to do. They step aside while a finger is on it. */
const renderWords = (title: string, text: unknown = nothing) =>
  html`
  <div class="say">
    <p class="title"><span>${title}</span></p>
    <div class="text">${text}</div>
  </div>
`

const renderAsleep = (awakening: Awakening) => {
  const { nft, problem, progress, request, settings: { words } } = awakening
  if (nft === null) return nothing
  if (request === "asking") {
    // What was sent cannot be taken back.
    if (progress === "sent") {
      return keyed(progress, renderWords(words.sent.replaceAll("{nft}", titleOf(nft)), words.sentText))
    }
    const title = { confirm: words.confirm, next: words.confirmNext, owners: words.owners }[progress]

    return keyed(
      progress,
      renderWords(
        title,
        html`<button type="button" class="quiet" @click=${() => awakening.cancel()}>${words.cancel}</button>`
      )
    )
  }
  const title = request === "cancelled"
    ? words.cancelled
    : request === "failed"
    ? words[problem]
    : words.asleepTitle.replaceAll("{nft}", titleOf(nft))

  return html`
    ${keyed(request, renderWords(title))}
    <div class="rise" style="--delay: 120ms">
      <button type="button" class="key" data-main @click=${() => awakening.awaken()}>${words.awaken}</button>
      ${isUnrevealed(nft) ? html`<p class="text">${words.unrevealed}</p>` : nothing}
    </div>
  `
}

const renderNaming = (awakening: Awakening, { tap, write }: ReturnType<Opening["say"]>) => {
  const { name, problem: trouble, request, settings: { words } } = awakening
  if (request === "asking") {
    return html`<div class="rise"><p class="text">${words.confirm}</p>
      <button type="button" class="quiet" @click=${() => awakening.cancel()}>${words.cancel}</button></div>`
  }
  const problem = request === "taken"
    ? words.nameTaken.replaceAll("{name}", awakening.addressOf(name) ?? name)
    : request === "refused"
    ? words.nameRefused.replaceAll("{name}", name.trim())
    : request === "failed"
    ? words[trouble]
    : request === "cancelled"
    ? words.cancelled
    : null
  if (problem !== null) return keyed("problem", html`<div class="rise"><p class="text">${problem}</p></div>`)
  if (labelOf(name) === "") {
    return html`<div class="rise" style="--delay: 600ms"><p class="text">${hasMouse() ? write : tap}</p></div>`
  }

  return keyed(
    "name",
    html`<div class="rise">
      <button type="button" class="key" @click=${() => awakening.give()}>
        ${words.nameIt.replaceAll("{name}", name.trim())}
      </button>
    </div>`
  )
}

/** @internal */
export interface Overlay {
  readonly awakening: Awakening
  readonly field: NameField
  readonly opening: Opening
  readonly turn: Drag
  readonly sharing: Sharing
  /** `null` when it is part of the page, so there is nothing to go back to. */
  readonly onDone: (() => void) | null
}

const renderAwake = ({ awakening, onDone, sharing }: Overlay) => {
  const { hasList, settings: { share, words } } = awakening
  const back = () => awakening.back()
  const main = onDone !== null
    ? html`<button type="button" class="key" data-main @click=${onDone}>${words.done}</button>`
    : hasList
    ? html`<button type="button" class="key" data-main @click=${back}>${words.another}</button>`
    : nothing

  return html`
    <div class="rise" style="--delay: 350ms">
      <div class="row">
        ${main !== nothing && share.isOn ? html`<span class="gap"></span>` : nothing}
        ${main}
        ${share.isOn ? sharing.renderButton(words) : nothing}
      </div>
      ${
    hasList && onDone !== null
      ? html`<button type="button" class="quiet" @click=${back}>${words.another}</button>`
      : nothing
  }
    </div>
  `
}

/** Who woke, to turn with a finger. The button on its edge does the same for a keyboard. */
const renderTurn = (awakening: Awakening, places: Places, turn: Drag, flip: string) => {
  const { face: { facts }, stage } = awakening
  const isTurned = stage?.isTurned === true

  return html`
    <div
      class="area"
      style=${place(places.awake)}
      @pointerdown=${turn.down}
      @pointermove=${turn.move}
      @pointerup=${turn.up}
      @pointercancel=${turn.lose}
    ></div>
    ${
    facts.map(({ label, link, value }, i) =>
      link === null || !isTurned ? nothing : html`
        <a
          class="fact"
          href=${link}
          target="_blank"
          rel="noopener noreferrer"
          aria-label="${label}: ${value}"
          draggable="false"
          style=${place(places.fact(i, facts.length))}
          @pointerdown=${turn.down}
          @pointermove=${turn.move}
          @pointerup=${turn.up}
          @pointercancel=${turn.lose}
          @click=${turn.click}
        ></a>`
    )
  }
    <button
      type="button"
      class="touch"
      style="left: ${places.flip.x}px; top: ${places.flip.y}px"
      aria-label=${flip}
      aria-pressed=${isTurned}
      @click=${() => turnOver(awakening)}
    ></button>
  `
}

/** The live areas and the words of the step that is on the stage. @internal */
export const renderStage = (overlay: Overlay): TemplateResult => {
  const { awakening, field, opening, sharing, turn } = overlay
  const { isAsking, isLeaving, isReady, isOpened, nft, places, request, settings: { words }, speech, step } = awakening
  if (!isReady || isLeaving || places === null || nft === null) return html``
  const title = titleOf(nft)
  const said = opening.say(words)

  return html`
    ${step !== "sealed" ? nothing : renderClosed(awakening, places, title, opening)}
    ${step !== "awake" ? nothing : renderTurn(awakening, places, turn, said.flip)}
    ${step === "naming" && isAsking && request !== "asking" ? field.render(words.nameLabel) : nothing}
    <div class="words" style="top: ${step === "sealed" ? places.underClosed : places.underAwake}px">
      ${step === "sealed" && !isOpened ? renderWords(said.title, said.text.replaceAll("{nft}", title)) : nothing}
      ${step === "asleep" ? renderAsleep(awakening) : nothing}
      ${
    speech === null ?
      nothing :
      html`<p class="title" aria-hidden="true"><span>${speech.text.slice(0, speech.said)}<span class="unsaid">${
        speech.text.slice(speech.said)
      }</span></span></p>`
  }
      ${step === "naming" && isAsking ? renderNaming(awakening, said) : nothing}
      ${step === "awake" ? renderAwake(overlay) : nothing}
    </div>
    ${step === "awake" ? sharing.render() : nothing}
  `
}
