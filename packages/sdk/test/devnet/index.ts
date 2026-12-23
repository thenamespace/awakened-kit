import { Chain, Devnet, Source } from "devnet/effect"
import { canonical } from "devnet/modules/canonical"
import { safe } from "devnet/modules/safe"
import { tokens } from "devnet/modules/tokens"

const chains = ["ethereum", "base"] as const

/**
 * The chains the tests run on, with Ethereum's and Base's chain IDs so the SDK's own deployments apply. Ethereum starts
 * from the committed copy of the real agent contracts and one NFT (`capture.ts` made it); no test reaches a public RPC.
 *
 * @internal
 */
export class Local extends Devnet.make("awakened").add({
  ethereum: Chain.ethereum({
    chainId: 1,
    source: Source.state(new URL("captured/ethereum.state.json.gz", import.meta.url).pathname),
    anvil: { mining: { mode: "auto" } }
  }),
  base: Chain.base({ chainId: 8453 })
}).enable(
  canonical({ chains, include: ["multicall3"] }),
  tokens({ chains, tokens: { USDC: { decimals: 6 } } }),
  safe({ chains: ["ethereum"], versions: ["1.4.1"] })
) {}
