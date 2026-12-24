/** The name is written on the card itself. The card draws the letters and the caret, and a real field over it takes the typing. */
import { html, type TemplateResult } from "lit"
import { createRef, ref } from "lit/directives/ref.js"
import { styleMap } from "lit/directives/style-map.js"

import { nameLine, nameSize } from "../print/card.ts"
import { card } from "../print/measures.ts"
import type { Awakening } from "./awakening.ts"

const longest = 16

/** Its keyboard is there without asking for it. @internal */
export const hasMouse = (): boolean => window.matchMedia("(hover: hover) and (pointer: fine)").matches

/** @internal */
export class NameField {
  private readonly awakening: Awakening
  private readonly input = createRef<HTMLInputElement>()
  private caret = 0
  private isLit = true
  private blinking: ReturnType<typeof setInterval> | undefined

  constructor(awakening: Awakening) {
    this.awakening = awakening
  }

  /** Follows the step: it blinks only while a name is asked for. */
  follow(isOpen: boolean): void {
    if (isOpen === (this.blinking !== undefined)) return
    if (!isOpen) {
      this.stop()
      return
    }
    this.caret = this.awakening.name.length
    this.blink()
    // They have just used the widget, so the field can take the keyboard. On a phone that would throw the keys up over the character:
    // there it waits for a tap.
    if (hasMouse()) {
      this.input.value?.focus({ preventScroll: true })
    }
  }

  stop(): void {
    clearInterval(this.blinking)
    this.blinking = undefined
  }

  render(label: string): TemplateResult {
    const { look, name, places } = this.awakening
    if (places === null || look === null) return html``
    const { plate } = places
    const k = plate.w / card.w
    const style = {
      left: `${plate.x}px`,
      top: `${plate.y}px`,
      width: `${plate.w}px`,
      height: `${plate.h}px`,
      padding: `0 ${nameLine.x * k}px ${plate.h * 0.36}px`,
      fontSize: `${Math.max(16, nameSize(look, name || look.appearance.words.namePlaceholder) * k)}px`,
      fontWeight: `${look.appearance.print.weight}`,
      fontStretch: "87.5%",
      letterSpacing: `${nameLine.tracking * k}px`
    }

    return html`
      <form @submit=${this.submit}>
        <input
          ${ref(this.input)}
          class="field"
          style=${styleMap(style)}
          aria-label=${label}
          .value=${name}
          maxlength=${longest}
          autocomplete="off"
          autocapitalize="words"
          spellcheck="false"
          enterkeyhint="done"
          data-1p-ignore
          @pointerdown=${() => this.awakening.player.unlock()}
          @input=${this.type}
          @select=${this.place}
          @keyup=${this.place}
          @click=${this.place}
        >
      </form>
    `
  }

  private readonly submit = (event: SubmitEvent): void => {
    event.preventDefault()
    void this.awakening.give()
  }

  private readonly type = (): void => {
    const input = this.input.value
    if (input === undefined) return
    const typed = input.value.replace(/^\s+/u, "")
    // The select event waits for the key to come up. Somebody who types fast is letters ahead by then.
    this.caret = Math.max(0, (input.selectionStart ?? input.value.length) - (input.value.length - typed.length))
    this.awakening.type(typed)
    this.blink()
  }

  private readonly place = (): void => {
    const at = this.input.value?.selectionStart ?? this.awakening.name.length
    if (at === this.caret) return
    this.caret = at
    this.blink()
  }

  /** Lit after each key, and then on and off. */
  private blink(): void {
    this.stop()
    this.isLit = true
    this.print()
    this.blinking = setInterval(() => {
      this.isLit = !this.isLit
      this.print()
    }, 530)
  }

  private print(): void {
    const { face, name, stage } = this.awakening
    stage?.print({ ...face, name, caret: { at: Math.min(this.caret, name.length), isLit: this.isLit } })
  }
}
