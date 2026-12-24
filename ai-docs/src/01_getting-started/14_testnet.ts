/**
 * @title Trying it on a testnet
 *
 * Sepolia has every contract an agent needs, so try things there with test ETH before
 * you send anything permanent.
 */
import { Awakened } from "@awakened-fun/sdk"
import { createWalletClient, custom, type EIP1193Provider, http } from "viem"
import { sepolia } from "viem/chains"

export const program = async (provider: EIP1193Provider) => {
  const [account] = await provider.request({ method: "eth_requestAccounts" })

  // Only the chain is different. NFTs have `chainId: 11155111` then, and any ERC-721
  // token you mint there can have an agent.
  return Awakened.make({
    // `Agent.find` searches test agents with this client, and real ones with any other.
    // Names come from ENS on Sepolia. There is no OpenSea and no registry for `Tools`.
    chain: sepolia,
    transports: { [sepolia.id]: http(process.env["SEPOLIA_RPC_URL"]) },
    wallet: createWalletClient({ account, chain: sepolia, transport: custom(provider) })
  })
}
