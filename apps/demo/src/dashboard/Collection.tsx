import type { Awakened } from "@awakened-fun/sdk"
import type { OwnedNft } from "@awakened-fun/widget"
import type { Address } from "viem"

import { idOf } from "../nfts/idOf.ts"
import { useServer } from "../server/useServer.ts"
import { Button } from "../ui/Button.tsx"
import { nameOfChain } from "./mainnets.ts"
import { NftTile } from "./NftTile.tsx"
import { useAwake, useHoldings } from "./useHoldings.ts"

const grid = "grid grid-cols-[repeat(auto-fill,minmax(min(150px,42vw),1fr))] gap-3"

/** The real NFTs of whoever is connected. */
export const Collection = (
  { chainId, client, onOpen, owner, woken }: {
    readonly client: Awakened.Awakened
    readonly owner: Address
    readonly chainId: number | null
    /** The ones that woke on this page: the index hears of them a few minutes later. */
    readonly woken: ReadonlySet<string>
    readonly onOpen: (nft: OwnedNft.OwnedNft) => void
  }
) => {
  const { hasOpenSea } = useServer()
  const { data, error, fetchNextPage, hasNextPage, isFetchingNextPage, isPending, refetch } = useHoldings(client, {
    owner,
    hasOpenSea,
    chainId
  })
  const { data: awake } = useAwake(client, owner)

  if (isPending) {
    return (
      <div className={grid} aria-busy="true" aria-label="Looking for your NFTs">
        {Array.from(
          { length: 12 },
          (_, i) => <div key={i} className="aspect-[5/6] rounded-2xl bg-panel motion-safe:animate-pulse" />
        )}
      </div>
    )
  }

  const nfts = data?.pages.flatMap(({ items }) => items) ?? []
  const missing = [...new Set(data?.pages.flatMap(({ failures }) => failures.map((failure) => failure.chainId)) ?? [])]

  return (
    <div className="grid gap-4">
      {error === null && missing.length === 0 ?
        null :
        (
          <div
            role="alert"
            className="flex flex-wrap items-center gap-3 rounded-2xl bg-panel p-4 text-[13px] shadow-raised"
          >
            <span className="min-w-0 flex-1">
              {error === null
                ? `Your NFTs on ${missing.map(nameOfChain).join(" and ")} could not be read.`
                : "Your NFTs could not be read."}
            </span>
            <Button onClick={() => void refetch()}>Try again</Button>
          </div>
        )}
      {nfts.length === 0 && error === null && !hasNextPage
        ? (
          <p className="rounded-2xl bg-panel p-8 text-center text-[13px] text-pretty text-quiet shadow-raised">
            {hasOpenSea
              ? "This wallet has no NFTs here."
              : "None found. Without an OpenSea key only Bored Apes, Pudgy Penguins, Azuki and Doodles can be found: see .env.example."}
          </p>
        )
        : (
          <div className={grid}>
            {nfts.map((nft) => (
              <NftTile
                key={idOf(nft)}
                nft={nft}
                isAwake={woken.has(idOf(nft)) || awake?.has(idOf(nft)) === true}
                onOpen={() => onOpen(nft)}
              />
            ))}
          </div>
        )}
      {hasNextPage
        ? (
          <Button className="justify-self-center" disabled={isFetchingNextPage} onClick={() => void fetchNextPage()}>
            {isFetchingNextPage ? "Loading…" : "Show more"}
          </Button>
        )
        : null}
    </div>
  )
}
