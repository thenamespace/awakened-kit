import { svg, type TemplateResult } from "lit"

const icon = (body: TemplateResult): TemplateResult =>
  svg`<svg viewBox="0 0 24 24" width="22" height="22" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${body}</svg>`

/** @internal */
export const icons = {
  close: icon(svg`<path d="M6 6l12 12M18 6 6 18"/>`),
  back: icon(svg`<path d="m14.5 6-6 6 6 6"/>`),
  copy: icon(
    svg`<rect x="9" y="9" width="11" height="11" rx="3"/><path d="M15 5.5A2.5 2.5 0 0 0 12.5 3.5h-6A2.5 2.5 0 0 0 4 6v6a2.5 2.5 0 0 0 2 2.450"/>`
  ),
  done: icon(svg`<path d="m5.5 12.5 4.2 4.2L18.5 7.5"/>`),
  search: icon(svg`<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>`),
  soundOn: icon(
    svg`<path d="M4 9.7v4.6h3.3l5.2 4.2v-13L7.3 9.7z"/><path d="M16 9.2a4.2 4.2 0 0 1 0 5.6M18.7 6.7a7.7 7.7 0 0 1 0 10.6"/>`
  ),
  soundOff: icon(svg`<path d="M4 9.7v4.6h3.3l5.2 4.2v-13L7.3 9.7z"/><path d="m16.5 9.5 5 5M21.5 9.5l-5 5"/>`)
} as const
