import { css } from "lit"

/** What every part shares: the fonts, the keys and the words. @internal */
export const base = css`
  :host {
    --font: "Awakened Sans", "Instrument Sans", "Helvetica Neue", Arial, sans-serif;
    --out: cubic-bezier(0.22, 1, 0.36, 1);
    --spring: cubic-bezier(0.34, 1.56, 0.64, 1);
    display: inline-block;
    font-family: var(--awakened-font, var(--font));
    font-synthesis: none;
    -webkit-font-smoothing: antialiased;
  }
  :host([hidden]) {
    display: none;
  }
  :host([display="inline"]) {
    display: block;
    position: relative;
    overflow: hidden;
    min-height: 420px;
  }
  * {
    box-sizing: border-box;
  }
  button {
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    color: inherit;
    font: inherit;
    cursor: pointer;
    -webkit-tap-highlight-color: transparent;
    touch-action: manipulation;
    user-select: none;
  }
  p {
    margin: 0;
  }
  :focus-visible {
    outline: 2px solid currentColor;
    outline-offset: 2px;
  }
  .hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }
`
