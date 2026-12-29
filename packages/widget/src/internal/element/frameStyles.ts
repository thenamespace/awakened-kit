import { css } from "lit"

/** What is there from the click on: the dimmed page, the poster and the corners. @internal */
export const frameStyles = css`
  dialog {
    position: fixed;
    inset: 0;
    width: 100vw;
    /* Behind the bars of a phone's browser too, which let the page through. */
    height: 100lvh;
    max-width: none;
    max-height: none;
    margin: 0;
    padding: 0;
    border: 0;
    background: none;
    overflow: hidden;
    color: #fff;
  }
  dialog::backdrop {
    background: none;
  }
  .inline {
    position: absolute;
    inset: 0;
    overflow: hidden;
    border-radius: inherit;
  }
  .page {
    position: absolute;
    inset: 0;
    animation: appear 300ms ease-out;
    transition: opacity 300ms ease-out;
    background-position: center;
    background-size: cover;
  }
  .page[data-off] {
    opacity: 0;
  }
  .page::after {
    content: "";
    position: absolute;
    inset: 0;
    background: linear-gradient(
      to bottom,
      color-mix(in srgb, var(--dim-color) calc(var(--dim) * 100%), transparent) 40%,
      color-mix(in srgb, var(--dim-color) calc(min(1, var(--dim) * 1.175) * 100%), transparent) 75%
    );
  }
  .root {
    position: absolute;
    inset: 0 0 auto;
    height: 100%;
    overflow: hidden;
    color: #fff;
    user-select: none;
    -webkit-user-select: none;
    touch-action: manipulation;
    outline: none;
    container-type: size;
  }
  dialog .root {
    height: 100dvh;
  }
  /* The stage takes as much light away around a card that gets its name. Over a keyboard it ends early, and this goes on below it. */
  dialog .root:has(.field:focus) {
    box-shadow: 0 0 0 100lvh rgb(2 2 3 / 0.6);
  }
  /* Over the scene, so it can fade away from the real one. */
  .standin {
    position: absolute;
    z-index: 1;
    overflow: hidden;
    pointer-events: none;
    border-radius: 3px;
    will-change: transform;
    box-shadow: 0 18px 40px -12px rgb(0 0 0 / 0.6);
  }
  .standin canvas {
    display: block;
    width: 100%;
    height: 100%;
  }
  /* The two crimped ends, and light from the left. */
  .standin::after {
    content: "";
    position: absolute;
    inset: 0;
    background:
      repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.22) 0 1px, transparent 1px 4px) top / 100% 4% no-repeat,
      repeating-linear-gradient(to bottom, rgb(255 255 255 / 0.22) 0 1px, transparent 1px 4px) bottom / 100% 4% no-repeat,
      linear-gradient(100deg, rgb(255 255 255 / 0.3), transparent 24% 68%, rgb(0 0 0 / 0.24));
  }
  /* An egg and a block of ice bring their own light, and their shape is in the picture. */
  .standin:is([data-of="egg"], [data-of="ice"]) {
    overflow: visible;
    box-shadow: none;
    filter: drop-shadow(0 14px 18px rgb(0 0 0 / 0.4));
  }
  .standin:is([data-of="egg"], [data-of="ice"])::after {
    content: none;
  }
  .icon {
    display: grid;
    place-items: center;
    width: 44px;
    height: 44px;
    flex: none;
    border-radius: 50%;
    color: rgb(255 255 255 / 0.85);
    background: rgb(28 28 32 / 0.9);
    box-shadow: inset 0 1px 0 rgb(255 255 255 / 0.1);
    transition: color 150ms, background-color 150ms, scale 150ms;
  }
  .icon:active {
    scale: 0.94;
  }
  @media (hover: hover) {
    .icon:hover {
      color: #fff;
      background: #2c2c32;
    }
  }
  .extra {
    position: absolute;
    inset-inline: 0;
    bottom: 0;
    display: grid;
    justify-items: center;
    pointer-events: none;
  }
  .extra[data-filled] {
    padding: 4px 16px max(16px, env(safe-area-inset-bottom));
  }
  .extra ::slotted(*) {
    pointer-events: auto;
  }
  .extra[data-off] {
    visibility: hidden;
  }
  .corner {
    position: absolute;
    top: max(12px, env(safe-area-inset-top));
    display: flex;
    gap: 8px;
    transition: opacity 200ms, visibility 200ms;
  }
  .corner.end {
    right: 12px;
  }
  .corner.start {
    left: 12px;
  }
  .corner[data-off] {
    opacity: 0;
    visibility: hidden;
  }
  @keyframes appear {
    from {
      opacity: 0;
    }
  }
`
