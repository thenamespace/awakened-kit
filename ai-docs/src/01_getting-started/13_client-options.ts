/**
 * @title Setting a client up for production
 *
 * Every option has a default. These are the ones worth setting before real users
 * arrive.
 */
import { AdapterScan, Awakened, Plan } from "@awakened-fun/sdk"
import { http } from "viem"
import { mainnet } from "viem/chains"

export const program = async () =>
  Awakened.make({
    chain: mainnet,
    transports: { [mainnet.id]: http(process.env["MAINNET_RPC_URL"]) },
    // Fail instead of using a public RPC for a chain you forgot.
    publicRpc: false,
    // Finds the agents an NFT has. This is the default, a public service of others.
    // Pass `null` to read the chain's events instead, which needs an RPC that
    // serves the whole history.
    indexer: AdapterScan.make(),
    // Load files on IPFS and Arweave. The defaults are free public gateways that
    // limit how often you may ask.
    gateways: { ipfs: "https://ipfs.example.com", arweave: "https://arweave.example.com" },
    // Keeps what was sent, so a send goes on after the page was closed. In a
    // browser, use `Plan.localStorage()`.
    storage: Plan.memoryStorage()
  })
