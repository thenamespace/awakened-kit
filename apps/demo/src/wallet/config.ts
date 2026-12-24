import { createConfig, http } from "wagmi"
import { base, mainnet, sepolia } from "wagmi/chains"
import { injected } from "wagmi/connectors"

export const wagmiConfig = createConfig({
  chains: [mainnet, base, sepolia],
  connectors: [injected()],
  transports: {
    [mainnet.id]: http(undefined, { batch: true }),
    [base.id]: http(undefined, { batch: true }),
    [sepolia.id]: http(import.meta.env.VITE_SEPOLIA_RPC_URL || undefined, { batch: true })
  }
})
