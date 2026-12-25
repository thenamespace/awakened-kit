import type { Address } from "viem"

import type { Chain } from "./chains.ts"
import { chainOf } from "./chains.ts"

/** One NFT, as the SDK names it. */
export interface Token {
  readonly chainId: number
  readonly address: Address
  readonly tokenId: bigint
}

/** Names an NFT on every chain, whatever case a provider writes the address in. */
export const idOf = ({ address, chainId, tokenId }: {
  readonly chainId: number
  readonly address: string
  readonly tokenId: bigint | string
}): string => `${chainId}:${address.toLowerCase()}:${tokenId}`

/** An NFT as an answer names it: JSON has no big integers. */
export const encodeToken = ({ address, chainId, tokenId }: Token) => ({ chainId, address, tokenId: `${tokenId}` })

/** Asks a provider once per chain, at the same time. */
export const byChain = <A extends Token>(tokens: ReadonlyArray<A>): ReadonlyArray<readonly [Chain, ReadonlyArray<A>]> =>
  [...Map.groupBy(tokens, ({ chainId }) => chainId)].flatMap(([chainId, group]) => {
    const chain = chainOf(chainId)

    return chain === undefined ? [] : [[chain, group] as const]
  })
