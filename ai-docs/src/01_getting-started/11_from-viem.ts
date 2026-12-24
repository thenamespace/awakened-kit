/**
 * @title Making a client from a viem client
 *
 * Reuse a viem client the application already has. Its chain and its transport
 * serve reads, and its account signs the writes.
 */
import { Awakened } from "@awakened-fun/sdk"
import { createWalletClient, http } from "viem"
import { privateKeyToAccount } from "viem/accounts"
import { mainnet } from "viem/chains"

export const program = async (key: `0x${string}`) => {
  const client = createWalletClient({
    // A key for a script or a server. Read it from the environment, and never
    // write it into the code.
    account: privateKeyToAccount(key),
    chain: mainnet,
    transport: http(process.env["MAINNET_RPC_URL"])
  })

  return Awakened.fromViem(client)
}
