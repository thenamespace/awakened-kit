import { type Chain, defineChain, http, type Transport } from "viem"

import type * as Awakened from "../../Awakened.ts"
import type * as Deployments from "../../Deployments.ts"

const define = (id: number, name: string, rpc: string): Chain =>
  defineChain({
    id,
    name,
    nativeCurrency: { name: "Ether", symbol: "ETH", decimals: 18 },
    rpcUrls: { default: { http: [rpc] } },
    // Multicall3's address on every chain below.
    contracts: { multicall3: { address: "0xcA11bde05977b3631167028862bE2a173976CA11" } }
  })

// The chains the SDK ships contracts for, with a public RPC each, for an NFT on a chain the app gave no transport for.
// Only what reads and plain transactions need: viem's full definitions add formatters the SDK never uses.
const known: ReadonlyMap<number, Chain> = new Map(
  [
    define(1, "Ethereum", "https://ethereum.reth.rs/rpc"),
    define(8453, "Base", "https://mainnet.base.org"),
    define(4663, "Robinhood Chain", "https://rpc.mainnet.chain.robinhood.com"),
    define(11_155_111, "Sepolia", "https://ethereum-sepolia-rpc.publicnode.com")
  ].map((chain) => [chain.id, chain] as const)
)

/**
 * How the SDK reaches each chain: its definition and its transport, or `undefined` when it cannot.
 *
 * @internal
 */
export interface Routes {
  readonly chainOf: (chainId: number) => Chain | undefined
  readonly transportOf: (chainId: number) => Transport | undefined
}

/**
 * The routes `options` configure: `transports` first, then each known chain's public RPC unless `publicRpc` is off. A client
 * of a real network reaches a testnet only when `options` name it: NFTs, names and money there cost nothing, and an app that
 * takes any NFT would take them for real ones.
 *
 * @internal
 */
export const routes = (
  options: Awakened.Awakened.Options,
  deployments: Readonly<Record<number, Deployments.Deployment>>
): Routes => {
  const isTestnet = (chainId: number) => deployments[chainId]?.isTestnet === true
  const isAllowed = (chainId: number) =>
    !isTestnet(chainId) || isTestnet(options.chain.id) || options.deployments?.[chainId] !== undefined
  const chainOf = (chainId: number) => chainId === options.chain.id ? options.chain : known.get(chainId)

  return {
    chainOf,
    transportOf: (chainId) => {
      const configured = options.transports?.[chainId]
      if (configured !== undefined) return configured

      // `http()` without a URL uses the chain's default RPC.
      return options.publicRpc !== false && isAllowed(chainId) && chainOf(chainId) !== undefined ? http() : undefined
    }
  }
}
