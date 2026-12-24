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
  share: icon(
    svg`<path d="M12 14.500V4M8 7.500 12 3.500l4 4M5 12.500v4.700A2.800 2.800 0 0 0 7.800 20h8.400a2.800 2.800 0 0 0 2.800-2.800v-4.700"/>`
  ),
  picture: icon(
    svg`<rect x="3.500" y="4.500" width="17" height="15" rx="3.500"/><circle cx="8.700" cy="9.700" r="1.500"/><path d="m4.500 17 4.300-3.900a1.500 1.500 0 0 1 2 0l2 1.800 2.200-2a1.500 1.500 0 0 1 2 0l3.300 3"/>`
  ),
  save: icon(svg`<path d="M12 4v10.500M8 11l4 4 4-4M5 19.500h14"/>`),
  link: icon(
    svg`<path d="M10 13.800a4 4 0 0 0 5.900.3l2.600-2.600a4 4 0 0 0-5.700-5.700l-1.400 1.400M14 10.200a4 4 0 0 0-5.900-.3l-2.600 2.600a4 4 0 0 0 5.700 5.700l1.400-1.400"/>`
  ),
  more: icon(svg`<path d="M5.500 12h.01M12 12h.01M18.500 12h.01" stroke-width="3"/>`),
  x: svg`<svg viewBox="0 0 24 24" width="18" height="18" fill="currentColor" aria-hidden="true"><path d="M18.244 2.250h3.308l-7.227 8.260 8.502 11.240H16.170l-5.214-6.817L4.990 21.750H1.680l7.730-8.835L1.254 2.250H8.080l4.713 6.231zm-1.161 17.520h1.833L7.084 4.126H5.117z"/></svg>`,
  search: icon(svg`<circle cx="11" cy="11" r="6.5"/><path d="m16 16 4 4"/>`),
  soundOn: icon(
    svg`<path d="M4 9.7v4.6h3.3l5.2 4.2v-13L7.3 9.7z"/><path d="M16 9.2a4.2 4.2 0 0 1 0 5.6M18.7 6.7a7.7 7.7 0 0 1 0 10.6"/>`
  ),
  soundOff: icon(svg`<path d="M4 9.7v4.6h3.3l5.2 4.2v-13L7.3 9.7z"/><path d="m16.5 9.5 5 5M21.5 9.5l-5 5"/>`)
} as const
