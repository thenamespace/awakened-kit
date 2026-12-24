/** What is over the page: the scene, the live areas on top of it, and one place under the card for words. */
import { html, nothing, type TemplateResult } from "lit"
import { keyed } from "lit/directives/keyed.js"
import { styleMap } from "lit/directives/style-map.js"

import { titleOf } from "../look/look.ts"
import { factLine } from "../print/facts.ts"
import { card as printed } from "../print/measures.ts"
import type { Box } from "../stage/layout.ts"
import type { Awakening } from "./awakening.ts"
import type { Drag } from "./drag.ts"
import { turnOver } from "./gestures.ts"
import { icons } from "./icons.ts"
import { labelOf } from "./label.ts"
import { hasMouse, type NameField } from "./nameField.ts"

/** The tab of the tape sticks out of the pack this far, with room for a finger. */
const tabReach = 48

const place = ({ h, w, x, y }: Box) => styleMap({ left: `${x}px`, top: `${y}px`, width: `${w}px`, height: `${h}px` })

/** The pack, to take hold of. It shows focus itself, by coming forward. */
const renderArea = (
  awakening: Awakening,
  { box, drag, label, onKey }: {
    readonly box: Box
    readonly label: string
    readonly drag: Drag
    readonly onKey: () => void
  }
) =>
  html`
  <button
    type="button"
    class="area"
    data-main
    aria-label=${label}
    style=${place(box)}
    @pointerdown=${drag.down}
    @pointermove=${drag.move}
    @pointerup=${drag.up}
    @pointercancel=${drag.lose}
    @click=${(event: MouseEvent) => {
    // Pointers are handled as drags. What is left is Enter, Space and assistive tech.
    if (event.detail === 0) onKey()
  }}
    @focus=${(event: FocusEvent) =>
    awakening.stage?.attend((event.currentTarget as HTMLElement).matches(":focus-visible"))}
    @blur=${() => awakening.stage?.attend(false)}
  ></button>
`

/** Two lines: what this is, then what to do. They step aside while a finger tears. */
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
    </div>
  `
}

const renderNaming = (awakening: Awakening) => {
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
    return html`<div class="rise" style="--delay: 600ms"><p class="text">${
      hasMouse() ? words.nameHint : words.nameTap
    }</p></div>`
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
  readonly tear: Drag
  readonly turn: Drag
  readonly isCopied: boolean
  readonly onCopy: () => void
  /** `null` when it is part of the page, so there is nothing to go back to. */
  readonly onDone: (() => void) | null
}

const renderAwake = ({ awakening, isCopied, onCopy, onDone }: Overlay) => {
  const { hasList, name, settings: { words } } = awakening
  const isNamed = name.trim() !== ""
  const back = () => awakening.back()
  const main = onDone !== null
    ? html`<button type="button" class="key" data-main @click=${onDone}>${words.done}</button>`
    : hasList
    ? html`<button type="button" class="key" data-main @click=${back}>${words.another}</button>`
    : nothing

  return html`
    <div class="rise" style="--delay: 350ms">
      <div class="row">
        ${isNamed && main !== nothing ? html`<span class="gap"></span>` : nothing}
        ${main}
        ${
    isNamed
      ? html`<button
            type="button"
            class="icon"
            aria-label=${isCopied ? words.copied : words.copy.replaceAll("{name}", name)}
            @click=${onCopy}
          >${isCopied ? icons.done : icons.copy}</button>`
      : nothing
  }
      </div>
      ${
    hasList && onDone !== null
      ? html`<button type="button" class="quiet" @click=${back}>${words.another}</button>`
      : nothing
  }
    </div>
  `
}

/** The card, to turn with a finger. The button on its edge does the same for a keyboard. */
const renderCard = (awakening: Awakening, box: Box, turn: Drag) => {
  const { face: { facts }, settings: { words }, stage } = awakening
  const k = box.h / printed.h
  const isTurned = stage?.isTurned === true

  return html`
    <div
      class="area"
      style=${place(box)}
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
          style=${
        place({
          x: box.x + factLine.x * k,
          y: box.y + (factLine.base + i * factLine.step - factLine.over) * k,
          w: box.w - factLine.x * 2 * k,
          h: factLine.step * k
        })
      }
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
      style="left: ${box.x + box.w * 0.9}px; top: ${box.y + box.w * 0.1}px"
      aria-label=${words.flip}
      aria-pressed=${isTurned}
      @click=${() => turnOver(awakening)}
    ></button>
  `
}

/** The live areas and the words of the step that is on the stage. @internal */
export const renderStage = (overlay: Overlay): TemplateResult => {
  const { awakening, field, tear, turn } = overlay
  const { isAsking, isLeaving, isReady, isTorn, nft, places, request, settings: { words }, speech, step } = awakening
  if (!isReady || isLeaving || places === null || nft === null) return html``
  const { card, pack } = places
  const title = titleOf(nft)

  return html`
    ${
    step !== "sealed" ? nothing : renderArea(awakening, {
      box: { x: pack.x - tabReach, y: pack.y - 8, w: pack.w + tabReach + 8, h: pack.h + 16 },
      label: words.tear.replaceAll("{nft}", title),
      drag: tear,
      onKey: () => void awakening.openByTap()
    })
  }
    ${step !== "awake" ? nothing : renderCard(awakening, card, turn)}
    ${step === "naming" && isAsking && request !== "asking" ? field.render(words.nameLabel) : nothing}
    <div class="words" style="top: ${places.words}px">
      ${
    step === "sealed" && !isTorn ? renderWords(words.sealedTitle, words.sealedText.replaceAll("{nft}", title)) : nothing
  }
      ${step === "asleep" ? renderAsleep(awakening) : nothing}
      ${
    speech === null ?
      nothing :
      html`<p class="title" aria-hidden="true"><span>${speech.text.slice(0, speech.said)}<span class="unsaid">${
        speech.text.slice(speech.said)
      }</span></span></p>`
  }
      ${step === "naming" && isAsking ? renderNaming(awakening) : nothing}
      ${step === "awake" ? renderAwake(overlay) : nothing}
    </div>
  `
}
