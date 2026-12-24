import { createConfig, fallback, http } from "wagmi"
import { base, mainnet, robinhood, sepolia } from "wagmi/chains"
import { injected } from "wagmi/connectors"

import { hasAlchemy } from "../nfts/providers.ts"

const open = http(undefined, { batch: true })

/** Reads through this machine's Alchemy key when it has one, and through the public RPC when that does not answer. */
const through = (network: string) =>
  hasAlchemy
    ? fallback([http(new URL(`/api/rpc/${network}`, window.location.origin).href, { batch: true }), open])
    : open

export const wagmiConfig = createConfig({
  chains: [mainnet, base, robinhood, sepolia],
  connectors: [injected()],
  transports: {
    [mainnet.id]: through("eth-mainnet"),
    [base.id]: through("base-mainnet"),
    [robinhood.id]: through("robinhood-mainnet"),
    [sepolia.id]: http(import.meta.env.VITE_SEPOLIA_RPC_URL || undefined, { batch: true })
  }
})
