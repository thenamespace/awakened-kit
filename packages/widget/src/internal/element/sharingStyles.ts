import { css } from "lit"

/** @internal */
export const sharingStyles = css`
  .veil {
    position: absolute;
    inset: 0;
    background: rgb(5 5 7 / 0.45);
    animation: appear 200ms both;
  }
  .share {
    position: absolute;
    left: 50%;
    bottom: calc(100% - var(--end));
    display: flex;
    flex-direction: column;
    max-height: calc(var(--end) - 12px);
    width: min(336px, calc(100% - 24px));
    padding: 10px;
    border-radius: 24px;
    color: #fff;
    background: #17171a;
    box-shadow:
      inset 0 1px 0 rgb(255 255 255 / 0.1),
      0 0 0 1px rgb(255 255 255 / 0.1),
      0 8px 24px rgb(0 0 0 / 0.4),
      0 24px 64px rgb(0 0 0 / 0.55);
    translate: -50% 0;
    transform-origin: 72% 100%;
    animation: share-in 220ms var(--out) both;
    outline: none;
  }
  /* It gives way when there is not enough height for the rest. */
  .poster {
    flex: 0 1 auto;
    min-height: 0;
    display: grid;
    justify-items: center;
    overflow: hidden;
    border-radius: 14px;
    aspect-ratio: 16 / 9;
    background: color-mix(in oklab, var(--foil) 55%, #141417);
  }
  .poster[data-shape="square"] {
    aspect-ratio: 1;
    height: 236px;
    margin-inline: auto;
  }
  .poster[data-shape="tall"] {
    aspect-ratio: 9 / 16;
    height: 268px;
    margin-inline: auto;
  }
  .poster[aria-busy="true"] {
    animation: share-wait 900ms ease-in-out infinite alternate;
  }
  .poster img {
    width: 100%;
    height: 100%;
    object-fit: cover;
    border-radius: inherit;
    outline: 1px solid rgb(255 255 255 / 0.1);
    outline-offset: -1px;
    animation: appear 260ms both;
  }
  .lost {
    padding: 28px 20px;
    text-align: center;
    font-size: 14px;
    color: rgb(255 255 255 / 0.7);
  }
  .post {
    display: -webkit-box;
    -webkit-box-orient: vertical;
    -webkit-line-clamp: 3;
    overflow: hidden;
    margin: 12px 6px;
    font-size: 14px;
    line-height: 20px;
    overflow-wrap: anywhere;
    color: rgb(255 255 255 / 0.86);
  }
  .onx {
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 46px;
    border-radius: 14px;
    font-size: 15px;
    font-weight: 650;
    text-decoration: none;
    color: #0d0d0f;
    background: #fff;
    -webkit-tap-highlight-color: transparent;
    transition: background-color 150ms, scale 150ms;
  }
  .onx svg {
    width: 17px;
    height: 17px;
  }
  .hint {
    margin: 8px 6px 0;
    text-align: center;
    font-size: 12px;
    line-height: 16px;
    text-wrap: balance;
    color: rgb(255 255 255 / 0.6);
  }
  .tiles {
    display: grid;
    grid-auto-flow: column;
    grid-auto-columns: minmax(0, 1fr);
    gap: 6px;
    margin-top: 10px;
  }
  .way {
    display: grid;
    justify-items: center;
    align-content: center;
    gap: 4px;
    height: 60px;
    border-radius: 14px;
    font-size: 12px;
    font-weight: 550;
    line-height: 16px;
    white-space: nowrap;
    color: rgb(255 255 255 / 0.86);
    background: rgb(255 255 255 / 0.07);
    -webkit-tap-highlight-color: transparent;
    transition: background-color 150ms, scale 150ms;
  }
  .way svg {
    width: 20px;
    height: 20px;
  }
  .onx:active,
  .way:active {
    scale: 0.97;
  }
  @media (hover: hover) {
    .onx:hover {
      background: #e7e7ea;
    }
    .way:hover {
      background: rgb(255 255 255 / 0.12);
    }
  }
  /* Under the buttons of the corner, where it is as wide as the window. */
  @container (max-width: 480px) {
    .share {
      max-height: calc(var(--end) - 64px);
    }
  }
  /* Beside each other where there is no height for one under the other. */
  @container (max-height: 520px) {
    .share {
      top: 8px;
      bottom: auto;
      max-height: none;
      display: grid;
      grid-template-columns: minmax(0, 1.1fr) minmax(0, 1fr);
      align-items: center;
      gap: 12px;
      width: min(620px, calc(100% - 24px));
    }
    .poster[data-shape="square"],
    .poster[data-shape="tall"] {
      height: min(200px, 56cqh);
    }
    .post {
      -webkit-line-clamp: 2;
      margin-top: 0;
      margin-bottom: 8px;
    }
    .onx {
      height: 42px;
    }
    .hint {
      margin-top: 6px;
    }
    .tiles {
      margin-top: 8px;
    }
    .way {
      height: 52px;
    }
  }
  @keyframes share-in {
    from {
      opacity: 0;
      transform: translateY(10px) scale(0.96);
    }
  }
  @keyframes share-wait {
    to {
      opacity: 0.6;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .share {
      animation-name: appear;
    }
    .poster[aria-busy="true"] {
      animation: none;
    }
  }
`
