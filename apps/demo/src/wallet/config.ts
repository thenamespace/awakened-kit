import { createConfig, fallback, http } from "wagmi"
import { base, mainnet, robinhood, sepolia } from "wagmi/chains"
import { injected } from "wagmi/connectors"

const open = http(undefined, { batch: true })

/** Through this server's Alchemy key, and through the public RPC when that does not answer. */
const through = (network: string) =>
  fallback([http(new URL(`/api/rpc/${network}`, window.location.origin).href, { batch: true }), open])

export const makeWagmiConfig = (hasAlchemy: boolean) =>
  createConfig({
    chains: [mainnet, base, robinhood, sepolia],
    connectors: [injected()],
    transports: {
      [mainnet.id]: hasAlchemy ? through("eth-mainnet") : open,
      [base.id]: hasAlchemy ? through("base-mainnet") : open,
      [robinhood.id]: hasAlchemy ? through("robinhood-mainnet") : open,
      [sepolia.id]: http(import.meta.env.VITE_SEPOLIA_RPC_URL || undefined, { batch: true })
    }
  })
