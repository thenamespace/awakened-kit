import { AgentFile, type AwakenedError, Deployments, type X402 as PromiseX402 } from "@awakened-fun/sdk"
import { Identity, NftWallet, Payments, Write } from "@awakened-fun/sdk/effect"
import { afterAll, afterEach, beforeAll } from "@effect/vitest"
import { Effect } from "effect"
import { http, HttpResponse, passthrough } from "msw"
import { setupServer } from "msw/node"
import { type Address, createWalletClient, type Hash, http as rpc } from "viem"

import { newestAgentId, nft as ape, usdc, usdcAbi } from "../devnet/agentContracts.ts"
import { giveUsdc, holdNft, spender as seller, withWallet } from "./clients.test-utils.ts"

/**
 * The ape whose agent sells.
 *
 * @internal
 */
export const nft = { chainId: 1, ...ape } as const

/**
 * The agent the ape gets.
 *
 * @internal
 */
export const agentId = newestAgentId + 1n

/**
 * Ethereum's agent contracts.
 *
 * @internal
 */
export const contracts = Deployments.ethereum.contracts

/**
 * What is for sale.
 *
 * @internal
 */
export const url = "https://api.example.com/premium-data"

/**
 * The most a test pays: 0.10 USDC.
 *
 * @internal
 */
export const limit = { token: usdc, amount: 100_000n } as const

/**
 * What the shop asks for: 0.10 USDC, for `seller`.
 *
 * @internal
 */
export const price: PromiseX402.Requirements = {
  scheme: "exact",
  network: "eip155:1",
  amount: "100000",
  asset: usdc,
  payTo: seller,
  maxTimeoutSeconds: 60,
  extra: { name: "USD Coin", version: "2", note: "for the server alone" }
}

/**
 * A message of x402 as a header.
 *
 * @internal
 */
export const toHeader = (message: unknown) => Buffer.from(JSON.stringify(message)).toString("base64")

const fromHeader = (header: string | null) => JSON.parse(Buffer.from(header ?? "", "base64").toString())

/**
 * The answer of a server that wants money.
 *
 * @internal
 */
export const asks = (accepts: ReadonlyArray<unknown>) =>
  new HttpResponse("Pay first", {
    status: 402,
    headers: {
      "PAYMENT-REQUIRED": toHeader({
        x402Version: 2,
        resource: { url },
        accepts,
        extensions: { shop: { info: 1 } }
      })
    }
  })

/**
 * The answer of a server that took the money.
 *
 * @internal
 */
export const answers = (settlement: object) =>
  new HttpResponse("data", { headers: { "PAYMENT-RESPONSE": toHeader(settlement) } })

/**
 * The network: every server but the local chains.
 *
 * @internal
 */
export const server = setupServer(http.all("http://127.0.0.1:*/*", () => passthrough()))

/**
 * Listens on the network while the tests of a file run.
 *
 * @internal
 */
export const useServer = () => {
  beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
  afterEach(() => server.resetHandlers())
  afterAll(() => server.close())
}

/**
 * A shop that asks for `accepts`, and answers a paid request with `answer`. It keeps every request it gets.
 *
 * @internal
 */
export const openShop = (
  accepts: ReadonlyArray<unknown>,
  answer: (payment: PromiseX402.PaymentPayload) => Response | Promise<Response>
) => {
  const requests: Array<{ readonly method: string; readonly body: string; readonly language: string | null }> = []
  const payments: Array<PromiseX402.PaymentPayload> = []
  server.use(http.all(url, async ({ request }) => {
    const { headers, method } = request
    requests.push({ method, body: await request.text(), language: headers.get("Accept-Language") })
    const header = headers.get("PAYMENT-SIGNATURE")
    if (header === null) return asks(accepts)
    payments.push(fromHeader(header))

    return answer(fromHeader(header))
  }))

  return { requests, payments }
}

/**
 * A client with 1 USDC, and `settle`, which does what a facilitator does: it sends the signed transfer to the token.
 *
 * @internal
 */
export const withFacilitator = Effect.gen(function*() {
  const setup = yield* withWallet()
  const { account, ethereum } = setup
  yield* giveUsdc(account.address, 1_000_000n)
  const facilitator = createWalletClient({
    account: ethereum.accounts[5]!,
    chain: ethereum.chain,
    transport: rpc(ethereum.rpcUrl)
  })
  const settle = async ({ payload: { authorization, signature } }: PromiseX402.PaymentPayload): Promise<Hash> => {
    const { from, nonce, to, validAfter, validBefore, value } = authorization

    // Returns once the transfer is in a block, as a facilitator does: the balances are read next.
    const { transactionHash } = await facilitator.writeContractSync({
      address: usdc,
      abi: usdcAbi,
      functionName: "transferWithAuthorization",
      args: [from, to, BigInt(value), BigInt(validAfter), BigInt(validBefore), nonce, signature]
    })

    return transactionHash
  }

  return { ...setup, settle }
})

/**
 * The requests to sign something, of all a wallet received.
 *
 * @internal
 */
export const signatures = (requests: ReadonlyArray<string>) =>
  requests.filter((method) => method.startsWith("eth_sign"))

/**
 * The reason a call fails with.
 *
 * @internal
 */
export const failure = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.reason)

/**
 * An ape's agent that sells at `url`, and is paid at `to`: the NFT's wallet unless it says otherwise.
 *
 * @internal
 */
export const withSeller = Effect.fnUntraced(function*(
  to?: Address,
  service: AgentFile.Service = { name: "x402", endpoint: url }
) {
  const setup = yield* withFacilitator
  yield* holdNft(setup.account.address)
  const file = AgentFile.make({ name: "Momo", description: "", image: "", services: [service] })

  return yield* Effect.gen(function*() {
    yield* Write.send([
      Identity.register({ nft, fileUrl: AgentFile.toDataUrl(file) }),
      Payments.set({ nft, ...(to === undefined ? {} : { to }) })
    ])
    const payTo = to ?? (yield* NftWallet.getAddress({ nft }))
    const erc8004 = { registry: `eip155:1:${contracts.identityRegistry}`, agentId: `${agentId}`, delegation: null }

    return { ...setup, payTo, asked: { ...price, payTo, extra: { ...price.extra, erc8004 } } }
  }).pipe(Effect.provide(setup.layer))
})
