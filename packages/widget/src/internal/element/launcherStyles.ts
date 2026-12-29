import { css } from "lit"

/** The button on the page: a dark, slightly domed bar that reads on any background. @internal */
export const launcherStyles = css`
  .launcher {
    --from: #2c2c31;
    --to: #161619;
    --lip: #08080a;
    --edge: rgb(0 0 0 / 0.5);
    --light: rgb(255 255 255 / 0.22);
    position: relative;
    display: inline-flex;
    align-items: center;
    gap: 14px;
    height: 60px;
    max-width: calc(100vw - 2rem);
    padding: 0 24px 0 20px;
    border-radius: 999px;
    color: #fff;
    text-align: left;
    background: linear-gradient(to bottom, var(--from), var(--to) 62%);
    box-shadow:
      inset 0 1px 0 var(--light),
      inset 0 0 0 1px rgb(255 255 255 / 0.06),
      0 0 0 1px var(--edge),
      0 3px 0 var(--lip),
      0 5px 2px rgb(0 0 0 / 0.25),
      0 18px 34px -10px rgb(0 0 0 / 0.5);
    transition: translate 140ms var(--out), box-shadow 140ms var(--out), opacity 200ms;
  }
  .launcher[data-away] {
    opacity: 0;
  }
  .launcher:active {
    translate: 0 2px;
    box-shadow:
      inset 0 1px 0 var(--light),
      inset 0 0 0 1px rgb(255 255 255 / 0.06),
      0 0 0 1px var(--edge),
      0 1px 0 var(--lip),
      0 2px 1px rgb(0 0 0 / 0.25),
      0 8px 16px -8px rgb(0 0 0 / 0.5);
  }
  .launcher[data-theme="light"] {
    --from: #fff;
    --to: #f1f1f3;
    --lip: #c9c9d0;
    --edge: rgb(0 0 0 / 0.14);
    --light: #fff;
    color: #17181c;
  }
  .launcher[data-theme="pack"] {
    --from: color-mix(in oklab, var(--key) 84%, white);
    --to: var(--key);
    --lip: color-mix(in oklab, var(--key) 66%, black);
    --edge: rgb(0 0 0 / 0.2);
    --light: rgb(255 255 255 / 0.55);
    color: var(--key-ink);
  }
  .launcher:not([data-position="inline"]) {
    position: fixed;
    bottom: max(20px, env(safe-area-inset-bottom));
    z-index: 40;
  }
  .launcher[data-position="bottom"] {
    left: 0;
    right: 0;
    width: fit-content;
    margin-inline: auto;
  }
  .launcher[data-position="bottom-left"] {
    left: 20px;
  }
  .launcher[data-position="bottom-right"] {
    right: 20px;
  }
  .launcher[data-style="pill"] {
    height: 52px;
    padding: 0 26px 0 18px;
  }
  .launcher[data-style="icon"] {
    width: 64px;
    height: 64px;
    padding: 0;
    justify-content: center;
  }
  .thing {
    position: relative;
    display: block;
    flex: none;
    width: 44px;
    height: 66px;
    margin-top: -24px;
  }
  [data-style="pill"] .thing {
    width: 36px;
    height: 54px;
    margin-top: -20px;
  }
  [data-style="icon"] .thing {
    margin-top: -14px;
  }
  .thing[data-out] {
    visibility: hidden;
  }
  .tilt {
    position: absolute;
    inset: 0;
    transform-origin: bottom;
    rotate: -6deg;
    transition: rotate 300ms var(--spring), translate 300ms var(--spring);
  }
  @media (hover: hover) {
    .launcher:hover .tilt {
      rotate: -2deg;
      translate: 0 -6px;
    }
  }
  .small-pack,
  .small-card {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: 2px;
    background: var(--key);
    box-shadow: 0 5px 10px -2px rgb(0 0 0 / 0.55);
  }
  .small-pack canvas,
  .small-card canvas {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
  }
  .small-pack::after {
    content: "";
    position: absolute;
    inset: 0;
    background:
      repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.35) 0 1px, transparent 1px 2.5px) top / 100% 7px no-repeat,
      repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.35) 0 1px, transparent 1px 2.5px) bottom / 100% 5px no-repeat,
      linear-gradient(100deg, rgb(255 255 255 / 0.42), transparent 22% 70%, rgb(0 0 0 / 0.2));
  }
  .small-card {
    border-radius: 5px;
  }
  /* An egg and a block of ice bring their own light, and their shape is in the picture. */
  .thing[data-of="egg"] {
    width: 51px;
  }
  [data-style="pill"] .thing[data-of="egg"] {
    width: 42px;
  }
  /* As high as the others would be too much of it. */
  .thing[data-of="ice"] {
    width: 52px;
    height: 60px;
    margin-top: -18px;
  }
  [data-style="pill"] .thing[data-of="ice"] {
    width: 42px;
    height: 49px;
    margin-top: -15px;
  }
  :is([data-of="egg"], [data-of="ice"]) :is(.small-pack, .small-card) {
    overflow: visible;
    background: none;
    box-shadow: none;
    filter: drop-shadow(0 4px 5px rgb(0 0 0 / 0.45));
  }
  :is([data-of="egg"], [data-of="ice"]) :is(.small-pack, .small-card)::after {
    content: none;
  }
  .small-card::after {
    content: "";
    position: absolute;
    inset: 0;
    border-radius: inherit;
    box-shadow: inset 0 0 0 1px rgb(255 255 255 / 0.35);
  }
  .label {
    min-width: 0;
  }
  .label span {
    display: block;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .label .main {
    font-size: 17px;
    line-height: 22px;
    font-weight: 600;
    letter-spacing: -0.01em;
  }
  .label .sub {
    font-size: 13px;
    line-height: 18px;
    opacity: 0.72;
  }
  @media (prefers-reduced-motion: reduce) {
    .tilt {
      transition: none;
    }
  }
`
