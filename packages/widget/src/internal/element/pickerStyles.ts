import { css } from "lit"

/** The list of sleeping NFTs, and the step before it. @internal */
export const pickerStyles = css`
  .picker {
    position: absolute;
    inset: 0;
    display: grid;
    grid-template-rows: auto minmax(0, 1fr);
    justify-items: center;
    animation: appear 250ms ease-out;
  }
  .picker header {
    display: grid;
    justify-items: center;
    gap: 14px;
    width: 100%;
    padding: max(clamp(20px, 9vh, 88px), env(safe-area-inset-top)) 64px 16px;
  }
  .picker .title {
    font-size: clamp(22px, 4vh, 30px);
    line-height: 1.2;
    text-align: center;
  }
  .search {
    display: flex;
    align-items: center;
    gap: 8px;
    width: min(320px, 100%);
    height: 44px;
    padding: 0 16px 0 12px;
    border-radius: 999px;
    color: rgb(255 255 255 / 0.7);
    background: rgb(255 255 255 / 0.1);
  }
  .search:focus-within {
    outline: 2px solid #fff;
  }
  .search input {
    min-width: 0;
    flex: 1;
    border: 0;
    background: none;
    color: #fff;
    font: inherit;
    font-size: 16px;
    outline: none;
  }
  .search input::placeholder {
    color: rgb(255 255 255 / 0.6);
  }
  .list {
    width: 100%;
    margin: 0;
    padding: 12px max(16px, calc(50% - 420px)) max(48px, env(safe-area-inset-bottom));
    list-style: none;
    overflow-y: auto;
    overscroll-behavior: contain;
    display: flex;
    flex-wrap: wrap;
    justify-content: center;
    align-content: flex-start;
    gap: 20px 12px;
    mask-image: linear-gradient(to bottom, transparent, #000 14px, #000 calc(100% - 48px), transparent);
  }
  /* A few of them stand in the middle. With more to come they would jump. */
  .list:not(:has(.end)) {
    align-content: safe center;
    padding-bottom: 12vh;
  }
  .list li {
    width: clamp(132px, 21vw, 172px);
    animation: rise 420ms calc(var(--i) * 35ms) var(--spring) both;
  }
  .list .end {
    width: 100%;
    height: 1px;
    animation: none;
  }
  .tile {
    position: relative;
    display: block;
    width: 100%;
    padding-bottom: 2px;
    border-radius: 12px;
    text-align: center;
  }
  .tile awakened-pack {
    display: block;
    width: 100%;
    transition: translate 260ms var(--spring), rotate 260ms var(--spring), filter 200ms;
  }
  @media (hover: hover) {
    .tile:hover awakened-pack {
      translate: 0 -8px;
      rotate: -1.5deg;
    }
  }
  .tile:active awakened-pack {
    translate: 0 2px;
  }
  .face {
    position: absolute;
    top: 0;
    right: 3%;
    width: 31%;
    aspect-ratio: 1;
    border: 2px solid #fff;
    border-radius: 9px;
    object-fit: cover;
    background: #26262b;
    box-shadow: 0 3px 8px rgb(0 0 0 / 0.45);
    rotate: 5deg;
    pointer-events: none;
  }
  .caption {
    display: block;
    margin-top: 6px;
    padding: 0 4px;
    font-size: 14px;
    line-height: 20px;
    font-weight: 600;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
  .caption small {
    font-size: 12px;
    font-weight: 500;
    color: rgb(255 255 255 / 0.65);
    display: block;
    line-height: 16px;
    overflow: hidden;
    text-overflow: ellipsis;
  }
  .tile[data-awake] awakened-pack {
    filter: saturate(0.3) brightness(0.7);
  }
  .waiting {
    aspect-ratio: 308 / 440;
    border-radius: 12px;
    padding: 4% 11%;
  }
  .waiting::before {
    content: "";
    display: block;
    height: 84%;
    border-radius: 3px;
    background: linear-gradient(100deg, #1d1d21 30%, #303037 50%, #1d1d21 70%) 0 0 / 300% 100%;
    animation: shimmer 1.6s linear infinite;
  }
  .middle {
    align-self: center;
    display: grid;
    justify-items: center;
    gap: 6px;
    padding: 0 24px 12vh;
    text-align: center;
  }
  .middle .key {
    margin-top: 28px;
  }
  .fan {
    position: relative;
    width: min(300px, 74vw);
    height: min(290px, 40vh);
    margin-bottom: 24px;
  }
  .fan awakened-pack {
    position: absolute;
    left: 50%;
    bottom: 0;
    height: 92%;
    aspect-ratio: 308 / 400;
    transform-origin: 50% 130%;
    transform: translateX(-52%) rotate(var(--turn));
    animation: fan 620ms calc(var(--i) * 70ms) var(--spring) both;
  }
  @keyframes fan {
    from {
      opacity: 0;
      transform: translateX(-52%) translateY(30px) rotate(0deg);
    }
  }
  @keyframes shimmer {
    from {
      background-position: 100% 0;
    }
    to {
      background-position: -50% 0;
    }
  }
  @media (prefers-reduced-motion: reduce) {
    .list li,
    .fan awakened-pack {
      animation-name: appear;
    }
    .waiting::before {
      animation: none;
    }
    .tile awakened-pack {
      transition: none;
    }
  }
`
