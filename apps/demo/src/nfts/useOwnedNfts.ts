import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { NftSource } from "@awakened-fun/widget"
import { useQuery } from "@tanstack/react-query"
import type { Address } from "viem"
import { useConfig } from "wagmi"

import { useServer } from "../server/useServer.ts"
import { alchemy, listable } from "./providers.ts"

/** The real NFTs of an account, through the widget's own sources. `apiKey` is one that was typed in the page. */
export const useOwnedNfts = (owner: Address | null, apiKey = "") => {
  const config = useConfig()
  const { hasAlchemy } = useServer()

  return useQuery({
    queryKey: ["nfts", owner, apiKey],
    enabled: owner !== null,
    retry: false,
    staleTime: Number.POSITIVE_INFINITY,
    queryFn: () =>
      owner === null
        ? Promise.reject(new Error("There is no owner to look for."))
        : NftSource.list(Wagmi.fromConfig(config, { chainId: 1 }), {
          owner,
          ...(hasAlchemy || apiKey !== ""
            ? { source: hasAlchemy ? alchemy : NftSource.alchemy({ apiKey }), chains: [1, 8453] }
            : { collections: listable })
        })
  })
}
