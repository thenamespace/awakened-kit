import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { NftSource } from "@awakened-fun/widget"
import { useQuery } from "@tanstack/react-query"
import type { Address } from "viem"
import { useConfig } from "wagmi"

/** The key of this machine, when it has one. See `.env.example`. */
export const alchemyKey = import.meta.env.VITE_ALCHEMY_API_KEY ?? ""

/** Collections whose contracts can list what somebody owns, so they need no key. */
const listable = [
  "0xBC4CA0EdA7647A8aB7C2061c2E118A18a936f13D",
  "0xBd3531dA5CF5857e7CfAA92426877b022e612cf8",
  "0xED5AF388653567Af2F388E6224dC7C4b3241C544",
  "0x8a90CAb2b38dba80c64b7734e58Ee1dB38B8992e"
] as const

/** The real NFTs of an account, through the widget's own sources. */
export const useOwnedNfts = (owner: Address | null, apiKey: string) => {
  const config = useConfig()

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
          ...(apiKey === ""
            ? { collections: listable.map((address) => ({ chainId: 1, address })) }
            : { source: NftSource.alchemy({ apiKey }), chains: [1, 8453] })
        })
  })
}
