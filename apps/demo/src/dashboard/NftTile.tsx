import type { OwnedNft } from "@awakened-fun/widget"
import { useState } from "react"

import { pictureOf, titleOf } from "../nfts/words.ts"
import { nameOfChain } from "./mainnets.ts"

/** One NFT of the visitor. Pressing it opens the widget for it. */
export const NftTile = (
  { isAwake, nft, onOpen }: {
    readonly nft: OwnedNft.OwnedNft
    readonly isAwake: boolean
    readonly onOpen: () => void
  }
) => {
  const [isBroken, setIsBroken] = useState(false)
  const picture = pictureOf(nft)

  return (
    <button
      type="button"
      onClick={onOpen}
      className="group grid min-w-0 content-start gap-2.5 rounded-2xl bg-panel p-2 pb-3 text-left shadow-raised transition-[background-color,scale] duration-150 hover:bg-field active:scale-[0.98]"
    >
      <span className="relative block aspect-square overflow-hidden rounded-lg bg-field">
        {picture === undefined || isBroken
          ? <span className="grid h-full place-items-center p-3 text-center text-xs text-quiet">No picture</span>
          : (
            <img
              src={picture}
              alt=""
              loading="lazy"
              onError={() => setIsBroken(true)}
              className="size-full rounded-lg object-cover outline-1 -outline-offset-1 outline-white/10"
            />
          )}
        {isAwake
          ? (
            <span className="absolute top-2 left-2 rounded-full bg-own px-2 py-1 text-[11px] leading-none font-semibold text-zinc-950">
              Awake
            </span>
          )
          : null}
      </span>
      <span className="grid min-w-0 gap-0.5 px-1">
        <span className="truncate text-[13px] font-medium">{titleOf(nft)}</span>
        <span className="truncate text-xs text-quiet">{nameOfChain(nft.chainId)}</span>
      </span>
    </button>
  )
}
