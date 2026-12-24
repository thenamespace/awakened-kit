import { base, mainnet, robinhood } from "wagmi/chains"

/** The chains with real NFTs and real money that the SDK knows. */
export const mainnets: ReadonlyArray<{ readonly id: number; readonly name: string; readonly short: string }> = [
  { id: mainnet.id, name: "Ethereum", short: "Ethereum" },
  { id: base.id, name: "Base", short: "Base" },
  { id: robinhood.id, name: "Robinhood Chain", short: "Robinhood" }
]

export const nameOfChain = (chainId: number): string =>
  mainnets.find(({ id }) => id === chainId)?.name ?? `Chain ${chainId}`
