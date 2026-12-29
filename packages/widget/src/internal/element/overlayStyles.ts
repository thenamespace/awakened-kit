import { css } from "lit"

/** The steps: the scene, the live areas over it and the words. @internal */
export const overlayStyles = css`
  .scene {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    pointer-events: none;
  }
  .scene canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  .scene[data-off] {
    opacity: 0;
  }
  .area {
    position: absolute;
    cursor: grab;
    touch-action: none;
    outline: none;
  }
  .area:active {
    cursor: grabbing;
  }
  .area[data-cursor="pointer"] {
    cursor: pointer;
  }
  .fingertip {
    position: absolute;
    top: 0;
    left: 0;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    border-radius: 50%;
    opacity: 0;
    pointer-events: none;
    background: radial-gradient(circle at 50% 40%, rgb(255 255 255 / 0.62), rgb(255 255 255 / 0.28) 70%);
    box-shadow: inset 0 0 0 1.5px rgb(255 255 255 / 0.95), 0 6px 18px rgb(0 0 0 / 0.45);
  }
  .words {
    position: absolute;
    inset-inline: 0;
    display: grid;
    justify-items: center;
    padding: 0 16px;
    pointer-events: none;
    text-align: center;
  }
  .words > * {
    grid-area: 1 / 1;
    max-width: 100%;
  }
  .title {
    font-size: 22px;
    line-height: 32px;
    font-stretch: 94%;
    font-weight: 650;
    letter-spacing: -0.012em;
    text-wrap: balance;
  }
  /* A long one takes a second line, upwards: what is under it stays where it is. */
  .words .title {
    display: grid;
    grid-auto-rows: max-content;
    align-content: end;
    height: 32px;
    padding-bottom: 3px;
  }
  .words .title > span {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 2;
    overflow: hidden;
    line-height: 26px;
  }
  .text {
    font-size: 15px;
    line-height: 24px;
    color: rgb(255 255 255 / 0.78);
    text-wrap: balance;
  }
  .key + .text {
    margin: 4px 8px 0;
  }
  .say {
    animation: words 300ms 120ms var(--out) both;
    transition: opacity 200ms;
  }
  .root[data-held] .say {
    opacity: 0;
  }
  .unsaid {
    opacity: 0;
  }
  .rise {
    margin-top: 44px;
    display: grid;
    justify-items: center;
    gap: 6px;
    pointer-events: auto;
    animation: rise 420ms var(--delay, 50ms) var(--spring) both;
  }
  /* No title is over it. */
  .rise:only-child {
    margin-top: 8px;
  }
  .row {
    display: flex;
    align-items: center;
    gap: 8px;
  }
  .row .key {
    max-width: calc(100vw - 9rem);
  }
  .gap {
    width: 44px;
  }
  .key {
    --lip: color-mix(in oklab, var(--key) 66%, black);
    height: 52px;
    padding: 0 28px;
    border-radius: 999px;
    font-size: 17px;
    font-weight: 600;
    letter-spacing: -0.01em;
    white-space: nowrap;
    max-width: calc(100vw - 2rem);
    overflow: hidden;
    text-overflow: ellipsis;
    color: var(--key-ink);
    background: linear-gradient(to bottom, color-mix(in oklab, var(--key) 84%, white), var(--key) 58%);
    box-shadow:
      inset 0 1.5px 0.5px rgb(255 255 255 / 0.55),
      inset 0 -1px 1px rgb(0 0 0 / 0.1),
      0 4px 0 var(--lip),
      0 5px 1px rgb(0 0 0 / 0.22),
      0 12px 20px -6px rgb(0 0 0 / 0.55);
    transition: translate 120ms var(--out), box-shadow 120ms var(--out), filter 150ms ease-out;
  }
  .key:active {
    translate: 0 3px;
    box-shadow:
      inset 0 1px 0.5px rgb(255 255 255 / 0.4),
      inset 0 2px 5px rgb(0 0 0 / 0.12),
      0 1px 0 var(--lip),
      0 2px 1px rgb(0 0 0 / 0.2),
      0 4px 8px -3px rgb(0 0 0 / 0.55);
    transition-duration: 40ms;
  }
  .key[aria-disabled="true"] {
    opacity: 0.6;
  }
  .quiet {
    height: 44px;
    padding: 0 12px;
    border-radius: 999px;
    font-size: 15px;
    font-weight: 600;
    text-decoration: underline;
    text-decoration-color: rgb(255 255 255 / 0.4);
    text-underline-offset: 4px;
    pointer-events: auto;
  }
  @media (hover: hover) {
    .key:hover {
      filter: brightness(1.05);
    }
    .touch:hover::after {
      border-color: #fff;
    }
    .quiet:hover {
      text-decoration-color: #fff;
    }
  }
  .fact {
    position: absolute;
    border-radius: 8px;
    touch-action: none;
    -webkit-tap-highlight-color: transparent;
  }
  /* A point to touch, on the edge of what can be turned. It is out of the way while that moves under it. */
  .touch {
    position: absolute;
    width: 44px;
    height: 44px;
    margin: -22px 0 0 -22px;
    border-radius: 999px;
    color: #fff;
    -webkit-tap-highlight-color: transparent;
    transition: opacity 150ms;
    animation: appear 400ms 1s both;
  }
  .touch[aria-pressed="true"] {
    animation-name: reappear;
    animation-delay: 500ms;
  }
  .area:active ~ .touch,
  .fact:active ~ .touch {
    animation: none;
    opacity: 0;
  }
  .touch::before,
  .touch::after {
    content: "";
    position: absolute;
    inset: 0;
    margin: auto;
    border-radius: inherit;
  }
  .touch::before {
    width: 6px;
    height: 6px;
    background: rgb(255 255 255 / 0.9);
    box-shadow: 0 0 3px rgb(0 0 0 / 0.45);
  }
  .touch::after {
    width: 16px;
    height: 16px;
    border: 1px solid rgb(255 255 255 / 0.6);
    /* It has to show on a white picture too. */
    background: rgb(0 0 0 / 0.22);
    box-shadow: 0 0 3px rgb(0 0 0 / 0.35);
  }
  .touch[aria-pressed="false"]::after {
    animation: ripple 1.8s 1.6s ease-out 3;
  }
  form {
    margin: 0;
  }
  .field {
    position: absolute;
    margin: 0;
    border: 0;
    border-radius: 8px;
    background: transparent;
    color: transparent;
    caret-color: transparent;
    outline: none;
    font-family: inherit;
    user-select: text;
    -webkit-user-select: text;
  }
  .field::selection {
    background: rgb(255 255 255 / 0.3);
  }
  .trouble {
    position: absolute;
    inset: 0;
    display: grid;
    align-content: center;
    justify-items: center;
    gap: 8px;
    padding: 0 32px;
    text-align: center;
  }
  .trouble .key {
    margin-top: 20px;
  }
  @keyframes reappear {
    from {
      opacity: 0;
    }
  }
  @keyframes ripple {
    from {
      transform: none;
      opacity: 1;
    }
    70%,
    to {
      transform: scale(1.9);
      opacity: 0;
    }
  }
  @keyframes words {
    from {
      opacity: 0;
      transform: translateY(8px);
    }
  }
  @keyframes rise {
    from {
      opacity: 0;
      transform: translateY(16px) scale(0.94);
    }
  }
  /* Low windows have no room for a second row. */
  @container (max-height: 440px) {
    .rise {
      grid-auto-flow: column;
      align-items: center;
    }
  }
  /* A phone on its side, with its keyboard open. The card asks for the name already. */
  @container (max-height: 240px) {
    .words .title {
      visibility: hidden;
    }
    .rise {
      margin-top: 4px;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .say,
    .rise {
      animation-name: appear;
    }
    .touch::after {
      animation: none !important;
    }
  }
`
