import type { OwnedNft } from "@awakened-fun/widget"
import { useEffect, useRef } from "react"

import { type Holding, holdings, usePlayground } from "../playground/Playground.tsx"
import { Segmented } from "../ui/Segmented.tsx"
import { AddNft } from "./AddNft.tsx"
import { idOf } from "./idOf.ts"
import { pictureOf, titleOf } from "./words.ts"

const Tile = ({ nft }: { readonly nft: OwnedNft.OwnedNft }) => {
  const { choose, hasOwn, nft: chosen, owned } = usePlayground()
  const element = useRef<HTMLButtonElement>(null)
  const isChosen = idOf(nft) === idOf(chosen)
  const isOwned = owned.some((one) => idOf(one) === idOf(nft))

  useEffect(() => {
    if (isChosen) element.current?.scrollIntoView({ block: "nearest", inline: "nearest" })
  }, [isChosen])

  return (
    <button
      ref={element}
      type="button"
      title={titleOf(nft)}
      aria-label={`${titleOf(nft)}${hasOwn(nft) ? ", has a look of its own" : ""}`}
      aria-pressed={isChosen}
      className="group relative size-12 shrink-0 scroll-mx-3 rounded-[10px] transition-transform duration-150 active:scale-95 aria-pressed:shadow-[0_0_0_2px_var(--color-ground),0_0_0_4px_#fff]"
      onClick={() => choose(nft)}
    >
      <img
        src={pictureOf(nft)}
        alt=""
        className={`size-12 rounded-[10px] bg-field object-cover outline-1 -outline-offset-1 outline-white/10 transition-opacity duration-150 group-hover:opacity-100 ${
          isOwned ? "" : "opacity-35"
        }`}
      />
      {hasOwn(nft)
        ? <span className="absolute -top-1 -right-1 size-3 rounded-full border-2 border-ground bg-own" />
        : null}
    </button>
  )
}

/** The NFTs to try, and how many of them the visitor has. */
export const NftDock = ({ onHold }: { readonly onHold: (holding: Holding) => void }) => {
  const { hold, holding, nfts } = usePlayground()

  return (
    <section
      aria-label="NFTs"
      className="flex shrink-0 items-center gap-3 border-t border-line px-3 py-2.5 max-sm:gap-1.5 max-sm:py-1"
    >
      <div className="grid shrink-0 gap-1">
        <span aria-hidden="true" className="px-0.5 text-[11px] leading-none text-quiet max-sm:hidden">
          The visitor has
        </span>
        <Segmented
          label="How many NFTs the visitor has"
          className="w-48 max-sm:w-36"
          of={holdings}
          value={holding}
          labelOf={(value) => value === "all" ? "All" : value}
          onChange={(value) => {
            hold(value)
            onHold(value)
          }}
        />
      </div>
      <div className="flex min-w-0 flex-1 gap-2 overflow-x-auto overscroll-x-contain mask-r-from-[calc(100%-24px)] p-1.5 pr-6 [scrollbar-width:none]">
        {nfts.map((nft) => <Tile key={idOf(nft)} nft={nft} />)}
      </div>
      <AddNft />
    </section>
  )
}
