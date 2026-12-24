import { forward, refuse } from "./forward.ts"
import { keys } from "./keys.ts"

const networks = ["eth-mainnet", "base-mainnet", "robinhood-mainnet"]
/** What the pages read. The visitor's wallet sends transactions through its own server. */
const reads = [
  "eth_blockNumber",
  "eth_call",
  "eth_chainId",
  "eth_estimateGas",
  "eth_feeHistory",
  "eth_gasPrice",
  "eth_getBalance",
  "eth_getBlockByHash",
  "eth_getBlockByNumber",
  "eth_getCode",
  "eth_getLogs",
  "eth_getStorageAt",
  "eth_getTransactionByHash",
  "eth_getTransactionCount",
  "eth_getTransactionReceipt",
  "eth_maxPriorityFeePerGas",
  "eth_simulateV1"
]
const mostCalls = 1000
const mostBytes = 2_000_000

const isRead = (call: unknown): boolean =>
  typeof call === "object" && call !== null && "method" in call && reads.includes(String(call.method))

const isAllowed = (body: string): boolean => {
  if (body.length > mostBytes) return false
  try {
    const calls = [JSON.parse(body)].flat()

    return calls.length > 0 && calls.length <= mostCalls && calls.every(isRead)
  } catch {
    // It is not JSON.
    return false
  }
}

const toAlchemy = (request: Request, network: string, path: string, body?: string) => {
  const key = keys().alchemy
  if (!networks.includes(network)) return refuse(404, "There is no such network here.")

  return forward(request, {
    url: `https://${network}.g.alchemy.com${path}`,
    key,
    headers: { authorization: `Bearer ${key}` },
    body
  })
}

/** Reads a chain. */
export const readChain = async (request: Request, network: string): Promise<Response> => {
  const body = await request.text()

  return isAllowed(body) ? toAlchemy(request, network, "/v2", body) : refuse(403, "Only reads are allowed.")
}

/** Finds the NFTs of an account. */
export const findWithAlchemy = (request: Request, network: string) =>
  toAlchemy(request, network, `/nft/v3/getNFTsForOwner${new URL(request.url).search}`)
