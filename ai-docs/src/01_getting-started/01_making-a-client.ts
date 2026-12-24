/**
 * @title Making a client
 *
 * Make one client for the application and pass it to every call. It works on
 * every chain that has a transport.
 */
import { Awakened } from "@awakened-fun/sdk"
import { createWalletClient, custom, type EIP1193Provider, http } from "viem"
import { base, mainnet } from "viem/chains"

export const program = async (provider: EIP1193Provider) => {
  const [account] = await provider.request({ method: "eth_requestAccounts" })

  const awakened = Awakened.make({
    // Where a write goes when nothing in it names a chain. An NFT always names
    // its own.
    chain: mainnet,
    // The RPC URLs come from the environment. A chain without a transport falls
    // back to its public RPC, which is rate limited.
    transports: {
      [mainnet.id]: http(process.env["MAINNET_RPC_URL"]),
      [base.id]: http(process.env["BASE_RPC_URL"])
    },
    // Signs the writes. Leave it out of an application that only reads.
    wallet: createWalletClient({ account, chain: mainnet, transport: custom(provider) })
  })

  // Making a client sends no request.
  return awakened
}
