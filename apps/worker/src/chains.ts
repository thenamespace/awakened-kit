/** The chains the API answers for, and what each provider calls them. */
export const chains = [
  { chainId: 1, alchemy: "eth-mainnet", openSea: "ethereum" },
  { chainId: 8453, alchemy: "base-mainnet", openSea: "base" },
  { chainId: 4663, alchemy: "robinhood-mainnet", openSea: "robinhood" }
] as const

export type Chain = typeof chains[number]

export const chainIds = [1, 8453, 4663] as const satisfies ReadonlyArray<Chain["chainId"]>

export function chainOf(chainId: Chain["chainId"]): Chain
export function chainOf(chainId: number): Chain | undefined
export function chainOf(chainId: number): Chain | undefined {
  return chains.find((chain) => chain.chainId === chainId)
}
