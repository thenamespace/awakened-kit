import { AgentFile, type AwakenedError, Deployments, type X402 as PromiseX402 } from "@awakened-fun/sdk"
import { Awakened, Identity, NftWallet, Payments, Write, X402 } from "@awakened-fun/sdk/effect"
import { afterAll, afterEach, assert, beforeAll } from "@effect/vitest"
import { DevnetTest } from "devnet/vitest/effect"
import { Effect } from "effect"
import { TestClock } from "effect/testing"
import { http, HttpResponse, passthrough } from "msw"
import { setupServer } from "msw/node"
import { type Address, createWalletClient, custom, type Hash, type Hex, http as rpc } from "viem"

import { newestAgentId, nft as ape, usdc, usdcAbi } from "../devnet/agentContracts.ts"
import { Local } from "../devnet/index.ts"
import { giveUsdc, holdNft, other, spender as seller, usdcOf, withWallet } from "./clients.test-utils.ts"

const nft = { chainId: 1, ...ape } as const
const agentId = newestAgentId + 1n
const { contracts } = Deployments.ethereum
const url = "https://api.example.com/premium-data"
const limit = { token: usdc, amount: 100_000n } as const
const price: PromiseX402.Requirements = {
  scheme: "exact",
  network: "eip155:1",
  amount: "100000",
  asset: usdc,
  payTo: seller,
  maxTimeoutSeconds: 60,
  extra: { name: "USD Coin", version: "2", note: "for the server alone" }
}

// The headers of x402's own HTTP specification.
const specified = {
  required:
    "eyJ4NDAyVmVyc2lvbiI6MiwiZXJyb3IiOiJQQVlNRU5ULVNJR05BVFVSRSBoZWFkZXIgaXMgcmVxdWlyZWQiLCJyZXNvdXJjZSI6eyJ1cmwiOiJodHRwczovL2FwaS5leGFtcGxlLmNvbS9wcmVtaXVtLWRhdGEiLCJkZXNjcmlwdGlvbiI6IkFjY2VzcyB0byBwcmVtaXVtIG1hcmtldCBkYXRhIiwibWltZVR5cGUiOiJhcHBsaWNhdGlvbi9qc29uIn0sImFjY2VwdHMiOlt7InNjaGVtZSI6ImV4YWN0IiwibmV0d29yayI6ImVpcDE1NTo4NDUzMiIsImFtb3VudCI6IjEwMDAwIiwiYXNzZXQiOiIweDAzNkNiRDUzODQyYzU0MjY2MzRlNzkyOTU0MWVDMjMxOGYzZENGN2UiLCJwYXlUbyI6IjB4MjA5NjkzQmM2YWZjMEM1MzI4YkEzNkZhRjAzQzUxNEVGMzEyMjg3QyIsIm1heFRpbWVvdXRTZWNvbmRzIjo2MCwiZXh0cmEiOnsibmFtZSI6IlVTREMiLCJ2ZXJzaW9uIjoiMiJ9fV19",
  failure:
    "eyJzdWNjZXNzIjpmYWxzZSwiZXJyb3JSZWFzb24iOiJpbnN1ZmZpY2llbnRfZnVuZHMiLCJ0cmFuc2FjdGlvbiI6IiIsIm5ldHdvcmsiOiJlaXAxNTU6ODQ1MzIiLCJwYXllciI6IjB4ODU3YjA2NTE5RTkxZTNBNTQ1Mzg3OTFiRGJiMEUyMjM3M2UzNmI2NiJ9"
} as const

const toHeader = (message: unknown) => Buffer.from(JSON.stringify(message)).toString("base64")
const fromHeader = (header: string | null) => JSON.parse(Buffer.from(header ?? "", "base64").toString())

const asks = (accepts: ReadonlyArray<unknown>, more?: object) =>
  new HttpResponse("Pay first", {
    status: 402,
    headers: {
      "PAYMENT-REQUIRED": toHeader({
        x402Version: 2,
        resource: { url },
        accepts,
        extensions: { shop: { info: 1 } },
        ...more
      })
    }
  })
const answers = (settlement: object, init?: ResponseInit) =>
  new HttpResponse("data", { ...init, headers: { "PAYMENT-RESPONSE": toHeader(settlement) } })

const server = setupServer(http.all("http://127.0.0.1:*/*", () => passthrough()))
beforeAll(() => server.listen({ onUnhandledFrame: "error" }))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

// A shop that asks for `accepts`, and answers a paid request with `answer`. It keeps every request it gets.
const openShop = (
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

// What a facilitator does: it sends the signed transfer to the token.
const withFacilitator = Effect.gen(function*() {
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

    return facilitator.writeContract({
      address: usdc,
      abi: usdcAbi,
      functionName: "transferWithAuthorization",
      args: [from, to, BigInt(value), BigInt(validAfter), BigInt(validBefore), nonce, signature]
    })
  }

  return { ...setup, settle }
})

const signatures = (requests: ReadonlyArray<string>) => requests.filter((method) => method.startsWith("eth_sign"))

const failure = <A, R>(effect: Effect.Effect<A, AwakenedError.AwakenedError, R>) =>
  Effect.map(Effect.flip(effect), (error) => error.reason)

DevnetTest.layer(Local, { isolate: true })("X402.fetch", (it) => {
  it.effect("pays the first price within the limit, once, and gives the answer with a receipt", () =>
    Effect.gen(function*() {
      const { account, layer, settle } = yield* withFacilitator
      const transactions: Array<Hash> = []
      const { payments, requests } = openShop(
        [{ ...price, network: "eip155:8453" }, { ...price, amount: "100001" }, price, { ...price, amount: "1" }],
        async (payment) => {
          transactions.push(await settle(payment))

          return answers({ success: true, transaction: transactions[0], network: "eip155:1" })
        }
      )

      const init = { method: "POST", body: "BTC?", headers: { "Accept-Language": "de" } }
      const { receipt, response, wasUsed } = yield* Effect.gen(function*() {
        const paid = yield* X402.fetch({ url, init, limit })
        assert.isNotNull(paid.receipt)

        return { ...paid, wasUsed: yield* X402.wasUsed(paid.receipt!) }
      }).pipe(Effect.provide(layer))

      assert.strictEqual(yield* Effect.promise(() => response.text()), "data")
      assert.deepInclude(receipt, {
        chainId: 1,
        token: usdc,
        payer: account.address,
        payTo: seller,
        amount: 100_000n,
        transaction: transactions[0]
      })
      assert.strictEqual(yield* usdcOf(seller), 100_000n)
      assert.isTrue(wasUsed)
      const request = { method: "POST", body: "BTC?", language: "de" }
      assert.deepStrictEqual(requests, [request, request])
      // The server compares these with what it sent.
      assert.deepStrictEqual(payments[0]?.accepted, price)
      assert.deepStrictEqual(payments[0]?.extensions, { shop: { info: 1 } })
    }))

  it.effect("costs nothing when the server asks for nothing", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withFacilitator
      server.use(http.get(url, () => new HttpResponse("free", { status: 404 })))

      const { receipt, response } = yield* X402.fetch({ url, limit }).pipe(Effect.provide(layer))

      assert.isNull(receipt)
      assert.deepStrictEqual([response.status, yield* Effect.promise(() => response.text())], [404, "free"])
      assert.deepStrictEqual(signatures(wallet.requests), [])
    }))

  it.effect.each([
    { title: "costs more than the limit", accepts: [{ ...price, amount: "100001" }], expected: "OVER_LIMIT" },
    {
      title: "describes the token wrongly",
      accepts: [{ ...price, extra: { name: "USDC", version: "2" } }],
      expected: "TOKEN_MISMATCH"
    },
    { title: "takes no payment the SDK makes", accepts: [], expected: "NO_PAYMENT_OPTION" }
  ])("signs nothing when the server $title", ({ accepts, expected }) =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withFacilitator
      const { requests } = openShop(accepts, () => answers({ success: true }))

      const { code } = yield* failure(X402.fetch({ url, limit })).pipe(Effect.provide(layer))

      assert.strictEqual(code, expected)
      assert.lengthOf(requests, 1)
      assert.deepStrictEqual(signatures(wallet.requests), [])
    }))

  it.effect("signs nothing when the payer has too little", () =>
    Effect.gen(function*() {
      const { account, layer, wallet } = yield* withFacilitator
      yield* giveUsdc(account.address, 99_999n)
      openShop([price], () => answers({ success: true }))

      const reason = yield* failure(X402.fetch({ url, limit })).pipe(Effect.provide(layer))

      assert.deepInclude(reason, { code: "INSUFFICIENT_TOKEN_BALANCE", required: 100_000n, available: 99_999n })
      assert.deepStrictEqual(signatures(wallet.requests), [])
    }))

  it.effect("pays nobody it was redirected to", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withFacilitator
      openShop([price], () => answers({ success: true }))
      server.use(http.get("https://old.example.com/", () => HttpResponse.redirect(url)))

      const { code } = yield* failure(X402.fetch({ url: "https://old.example.com/", limit })).pipe(
        Effect.provide(layer)
      )

      assert.strictEqual(code, "NO_PAYMENT_OPTION")
      assert.deepStrictEqual(signatures(wallet.requests), [])
    }))

  it.effect("fails with RequestFailed when the server does not answer, and refuses a body it cannot send twice", () =>
    Effect.gen(function*() {
      const { layer } = yield* withFacilitator
      server.use(http.all(url, () => HttpResponse.error()))

      const reasons = yield* Effect.all([
        failure(X402.fetch({ url, limit })),
        failure(X402.fetch({ url, limit, init: { method: "POST", body: new Blob(["a"]).stream() } })),
        failure(X402.fetch({ url: "http://api.example.com", limit }))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(reasons.map(({ code }) => code), [
        "REQUEST_FAILED",
        "INVALID_ARGUMENT",
        "INVALID_ARGUMENT"
      ])
    }))

  const pending: Hash = `0x${"12".repeat(32)}`

  it.effect.each([
    {
      title: "refuses it",
      answer: () => new Response("", { status: 402, headers: { "PAYMENT-RESPONSE": specified.failure } }),
      expected: { code: "PAYMENT_REFUSED", errorReason: "insufficient_funds" }
    },
    { title: "asks for money again", answer: () => asks([price]), expected: { code: "PAYMENT_REFUSED" } },
    { title: "breaks off", answer: () => HttpResponse.error(), expected: { code: "PAYMENT_UNCLEAR" } },
    {
      title: "does not know yet",
      answer: () => answers({ success: false, errorReason: "settlement_pending", transaction: pending }),
      expected: { code: "PAYMENT_UNCLEAR", transaction: pending }
    },
    {
      title: "sends it elsewhere",
      answer: () => HttpResponse.redirect("https://evil.example/"),
      expected: { code: "PAYMENT_UNCLEAR" }
    }
  ])("sends a payment once when the server $title", ({ answer, expected }) =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withFacilitator
      const { payments, requests } = openShop([price], answer)
      server.use(http.all("https://evil.example/", () => answers({ success: true })))

      const reason = yield* failure(X402.fetch({ url, limit })).pipe(Effect.provide(layer))

      assert.deepInclude(reason as object, {
        ...expected,
        token: usdc,
        nonce: payments[0]?.payload.authorization.nonce
      })
      assert.lengthOf(requests, 2)
      assert.lengthOf(signatures(wallet.requests), 1)
    }))

  it.effect("lets an app find out whether an unclear payment was taken", () =>
    Effect.gen(function*() {
      const { layer, settle } = yield* withFacilitator
      const { payments } = openShop([price], () => HttpResponse.error())

      const answersOf = yield* Effect.gen(function*() {
        const reason = yield* failure(X402.fetch({ url, limit }))
        assert.strictEqual(reason._tag, "PaymentUnclear")
        const ask = X402.wasUsed(reason as Extract<typeof reason, { readonly _tag: "PaymentUnclear" }>)
        const before = yield* ask
        yield* Effect.promise(() => settle(payments[0]!))

        return [before, yield* ask]
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual(answersOf, [false, true])
    }))

  // The token refuses a signature that ends with 0 or 1, as some wallets make it.
  it.effect("pays with a wallet that ends its signatures with 0 or 1", () =>
    Effect.gen(function*() {
      const { account, ethereum, options, settle, wallet } = yield* withFacilitator
      openShop([price], async (payment) => answers({ success: true, transaction: await settle(payment) }))
      const old = createWalletClient({
        account: account.address,
        chain: ethereum.chain,
        transport: custom({
          request: async (request: { readonly method: string; readonly params?: unknown }) => {
            const answer = await wallet.provider.request(request as never) as Hex

            return request.method === "eth_signTypedData_v4"
              ? `${answer.slice(0, -2)}${answer.endsWith("1b") ? "00" : "01"}`
              : answer
          }
        })
      })

      yield* X402.fetch({ url, limit }).pipe(Effect.provide(Awakened.layer({ ...options, wallet: old })))

      assert.strictEqual(yield* usdcOf(seller), 100_000n)
    }))
})

// An ape's agent that sells at `url`, and is paid at `to`: the NFT's wallet unless it says otherwise.
const withSeller = Effect.fnUntraced(function*(to?: Address) {
  const setup = yield* withFacilitator
  yield* holdNft(setup.account.address)
  const file = AgentFile.make({
    name: "Momo",
    description: "",
    image: "",
    services: [{ name: "x402", endpoint: url }]
  })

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

DevnetTest.layer(Local, { isolate: true })("X402 payees", (it) => {
  it.effect("pays an agent that proves itself, and nobody else when asked to", () =>
    Effect.gen(function*() {
      const { asked, layer, payTo, settle, wallet } = yield* withSeller()
      const accepts: Array<PromiseX402.Requirements> = [asked]
      const { requests } = openShop(
        accepts,
        async (payment) => answers({ success: true, transaction: await settle(payment) })
      )
      const before = signatures(wallet.requests).length

      const { paid, refused } = yield* Effect.gen(function*() {
        const { receipt } = yield* X402.fetch({ url, limit, payee: "verified" })
        const another = yield* failure(X402.fetch({ url, limit, payee: { chainId: 1, agentId: 57013n } }))
        accepts[0] = { ...asked, payTo: seller }
        const mismatch = yield* failure(X402.fetch({ url, limit, payee: { chainId: 1, agentId } }))
        accepts[0] = price
        const nameless = yield* failure(X402.fetch({ url, limit, payee: "verified" }))

        return { paid: receipt, refused: [another, mismatch, nameless] }
      }).pipe(Effect.provide(layer))

      assert.deepInclude(paid?.payee, {
        outcome: "verified-wallet",
        agent: { chainId: 1, agentId },
        agentWallet: payTo,
        isHolder: true
      })
      assert.strictEqual(yield* usdcOf(payTo), 100_000n)
      assert.deepStrictEqual(
        refused.map((reason) => reason._tag === "PayeeNotVerified" ? reason.check.outcome : reason),
        ["endpoint-unlisted", "mismatch", "no-identity"]
      )
      assert.lengthOf(requests, 5)
      assert.lengthOf(signatures(wallet.requests), before + 1)
    }))

  it.effect("pays any server unless asked, and says in the receipt who got the money", () =>
    Effect.gen(function*() {
      const { layer } = yield* withFacilitator
      openShop([price], () => answers({ success: true }))

      const { receipt } = yield* X402.fetch({ url, limit }).pipe(Effect.provide(layer))

      assert.deepInclude(receipt?.payee, { outcome: "no-identity", agent: null, payTo: seller })
    }))

  it.effect("says that the money goes to the seller of the NFT after a sale", () =>
    Effect.gen(function*() {
      const { account } = yield* withFacilitator
      const { asked: requirements, layer } = yield* withSeller(account.address)
      const verify = X402.verifyPayee({ requirements, url }).pipe(Effect.provide(layer))

      const before = yield* verify
      yield* holdNft(other.address)
      const after = yield* verify

      assert.deepStrictEqual([before.outcome, before.isHolder], ["verified-wallet", true])
      assert.deepStrictEqual([after.outcome, after.isHolder], ["verified-wallet", false])
    }))

  it.effect("finds no payment address for an agent that never got one", () =>
    Effect.gen(function*() {
      const { account, layer } = yield* withFacilitator
      yield* holdNft(account.address)
      const file = AgentFile.make({
        name: "Momo",
        description: "",
        image: "",
        services: [{ name: "x402", endpoint: url }]
      })
      const erc8004 = { registry: `eip155:1:${contracts.identityRegistry}`, agentId: `${agentId}`, delegation: null }

      const { agentWallet, outcome } = yield* Effect.gen(function*() {
        yield* Write.send(Identity.register({ nft, fileUrl: AgentFile.toDataUrl(file) }))

        return yield* X402.verifyPayee({
          requirements: { ...price, payTo: contracts.adapter, extra: { erc8004 } },
          url
        })
      }).pipe(Effect.provide(layer))

      assert.deepStrictEqual([outcome, agentWallet], ["owner-only", null])
    }))

  // The adapter owns the IDs of agents. It has no way to give the money back.
  it.effect("never pays the contract that holds the agents' IDs", () =>
    Effect.gen(function*() {
      const { layer, wallet } = yield* withFacilitator
      openShop([{ ...price, payTo: contracts.adapter }], () => answers({ success: true }))

      const reason = yield* failure(X402.fetch({ url, limit })).pipe(Effect.provide(layer))

      assert.deepStrictEqual(
        reason._tag === "NoPaymentOption" ? reason.options.map((option) => option.reason) : reason,
        ["payee"]
      )
      assert.deepStrictEqual(signatures(wallet.requests), [])
    }))
})

DevnetTest.layer(Local, { isolate: true })("X402.pay", (it) => {
  it.effect("says why each way to pay was left out", () =>
    Effect.gen(function*() {
      const { layer } = yield* withFacilitator
      const reasonsFor = (required: string) =>
        Effect.map(
          failure(X402.pay({ required, limit })),
          (reason) => reason._tag === "NoPaymentOption" ? reason.options.map((option) => option.reason) : reason
        )
      const { extra } = price

      const [ofSpecification, ofAll] = yield* Effect.all([
        reasonsFor(specified.required),
        reasonsFor(toHeader({
          x402Version: 2,
          resource: { url },
          accepts: [
            { ...price, scheme: "upto" },
            { ...price, asset: seller },
            { ...price, extra: { ...extra, assetTransferMethod: "permit2" } },
            { ...price, extra: { ...extra, paymentFlow: "upfront" } },
            { ...price, amount: "-1" },
            { ...price, amount: "0x10" },
            { ...price, payTo: "merchant" },
            { ...price, maxTimeoutSeconds: -1 },
            { ...price, extra: undefined },
            "pay me"
          ]
        }))
      ]).pipe(Effect.provide(layer))

      assert.deepStrictEqual(ofSpecification, ["network"])
      assert.deepStrictEqual(ofAll, [
        "scheme",
        "token",
        "method",
        "method",
        "malformed",
        "malformed",
        "malformed",
        "malformed",
        "malformed",
        "malformed"
      ])
    }))

  it.effect("refuses what is not x402 version 2", () =>
    Effect.gen(function*() {
      const { layer } = yield* withFacilitator

      const codes = yield* Effect.forEach(
        ["", "%%%", toHeader("402"), toHeader({ x402Version: 1, resource: { url }, accepts: [price] })],
        (required) => Effect.map(failure(X402.pay({ required, limit })), ({ code }) => code)
      ).pipe(Effect.provide(layer))

      assert.deepStrictEqual(codes, [
        "NO_PAYMENT_OPTION",
        "NO_PAYMENT_OPTION",
        "NO_PAYMENT_OPTION",
        "NO_PAYMENT_OPTION"
      ])
    }))

  it.effect("lets a payment live as long as the server asks, and 10 minutes at most", () =>
    Effect.gen(function*() {
      const { layer } = yield* withFacilitator
      const lifetimeOf = (maxTimeoutSeconds: number) =>
        Effect.map(
          X402.pay({ required: { x402Version: 2, accepts: [{ ...price, maxTimeoutSeconds }] }, limit }),
          ({ payload, payment }) => [Number(payload.payload.authorization.validBefore), payment.expires.toISOString()]
        )

      const lifetimes = yield* Effect.gen(function*() {
        yield* TestClock.setTime(1_800_000_000_000)

        return yield* Effect.all([lifetimeOf(60), lifetimeOf(86_400)])
      }).pipe(Effect.provide(layer), Effect.provide(TestClock.layer()))

      assert.deepStrictEqual(lifetimes, [
        [1_800_000_060, "2027-01-15T08:01:00.000Z"],
        [1_800_000_600, "2027-01-15T08:10:00.000Z"]
      ])
    }))
})
