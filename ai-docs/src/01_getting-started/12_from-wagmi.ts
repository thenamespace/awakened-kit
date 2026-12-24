/**
 * @title Making a client from a wagmi config
 *
 * Reads use wagmi's clients, and writes use whichever account is connected when
 * they run. Make it once, next to the config.
 */
import * as Wagmi from "@awakened-fun/sdk/Wagmi"
import { createConfig, http } from "wagmi"
import { base, mainnet } from "wagmi/chains"

export const program = async () => {
  const config = createConfig({
    chains: [mainnet, base],
    transports: {
      [mainnet.id]: http(process.env["MAINNET_RPC_URL"]),
      [base.id]: http(process.env["BASE_RPC_URL"])
    }
  })

  // The module is not in the package's main entry, so an application without wagmi
  // never loads it.
  return Wagmi.fromConfig(config)
}
