import { Agent, type Awakened } from "@awakened-fun/sdk"
import { NftSource } from "@awakened-fun/widget"
import { useInfiniteQuery, useQuery } from "@tanstack/react-query"
import type { Address } from "viem"

import { idOf } from "../nfts/idOf.ts"
import { alchemy, hasAlchemy, hasOpenSea, listable, openSea } from "../nfts/providers.ts"
import { mainnets } from "./mainnets.ts"

export const finders = ["opensea", "alchemy"] as const
export type Finder = typeof finders[number]

/** The provider there is a key for. OpenSea finds more. */
export const firstFinder: Finder | null = hasOpenSea ? "opensea" : hasAlchemy ? "alchemy" : null

const sources = { opensea: openSea, alchemy } as const

/** Every NFT of an account on the chosen chains, a page at a time. */
export const useHoldings = (
  client: Awakened.Awakened,
  { chainId, finder, owner }: {
    readonly owner: Address | undefined
    readonly finder: Finder | null
    /** `null` for all of them. */
    readonly chainId: number | null
  }
) =>
  useInfiniteQuery({
    queryKey: ["holdings", owner, finder, chainId],
    enabled: owner !== undefined,
    retry: false,
    staleTime: 60_000,
    initialPageParam: undefined as string | undefined,
    getNextPageParam: ({ cursor }: NftSource.list.Page) => cursor,
    queryFn: ({ pageParam, signal }) =>
      owner === undefined
        ? Promise.reject(new Error("There is no owner to look for."))
        : NftSource.list(client, {
          owner,
          cursor: pageParam,
          signal,
          ...(finder === null
            ? { collections: listable }
            : { source: sources[finder], chains: chainId === null ? mainnets.map(({ id }) => id) : [chainId] })
        })
  })

/** An account with more agents than this has the rest marked once somebody opens them. */
const most = 500

/** Which NFTs of an account are agents already. */
export const useAwake = (client: Awakened.Awakened, owner: Address | undefined) =>
  useQuery({
    queryKey: ["awake", owner],
    enabled: owner !== undefined,
    retry: false,
    staleTime: 60_000,
    queryFn: async () => {
      const awake = new Set<string>()
      if (owner === undefined) return awake
      const found = Agent.findAll(client, { holder: owner, chains: mainnets.map(({ id }) => id), limit: 100 })
      for await (const { nft } of found) {
        awake.add(idOf(nft))
        if (awake.size === most) break
      }

      return awake
    }
  })
