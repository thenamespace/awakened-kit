# Paying and getting paid

A server that speaks [x402](https://www.x402.org) answers 402 and names a price. The payer signs a transfer of a token
such as USDC (ERC-3009) and needs no ETH.

- **It pays once.** `PaymentError` (`PaymentUnclear`) means that the answer got lost: ask `X402.wasUsed(awakened, { chainId,
  ...error.reason })` before you pay again.
- `payer: nft` pays from the NFT's own wallet, once that exists, with its holder's signature. This is experimental: a
  facilitator can refuse a payer that is a contract, and nothing is paid then.
- A server that asks for more than `limit` fails with `OverLimit`, and nothing is signed.
- The SDK signs and checks payments, and moves no money for a seller. A facilitator does, or your own server when it sends the
  signed `transferWithAuthorization` to the token.
- Payers look for your server in the agent's file, so add `X402.toService({ url })` to its `services`.
- To be paid at another address, let the agent's payment address sign for it with `X402.delegatePayee`, and list the payee in
  the file: `X402.toService({ url, payees: [{ chainId: 1, payTo: treasury }] })`.
- [USDC's addresses](../13_reference/03_addresses/LLMS.md) are listed in the reference.

## Paying for an MCP tool

A tool that costs money answers with its price. Sign the payment with `X402.pay`, and call the tool again, once:

```ts
const call = { name: "answer", arguments: { question: "e4 or d4?" } }
const result = await client.callTool(call)
const required = result.structuredContent as X402.PaymentRequired | undefined
if (result.isError && required?.accepts !== undefined) {
  const { payload } = await X402.pay(awakened, { required, limit: { token: usdc, amount: 100_000n } })
  await client.callTool({ ...call, _meta: { "x402/payment": payload } })
}
```

## Paying for a web request

`X402.fetch` pays when a server answers 402, and asks again. `limit` is the most it
may spend, and the one token.

```ts
import { type Awakened, PaymentError, X402 } from "@awakened-fun/sdk"

const usdc = "0x833589fCD6eDb6E08f4c7C32D4f71b54bdA02913"

export const program = async (awakened: Awakened.Awakened, url: string) => {
  try {
    const { receipt, response } = await X402.fetch(awakened, {
      url,
      // 0.10 USDC. A server that asks for more fails, and nothing is signed.
      limit: { token: usdc, amount: 100_000n },
      // Pay only an agent that proves the address is its own (ERC-8478). The default,
      // `"any"`, takes every server, because few name an agent yet. It does not mean
      // that the agent is honest.
      payee: "verified"
    })

    // `null` when the server asked for no money.
    return { status: response.status, paid: receipt === null ? "no" : "yes" }
  } catch (error) {
    if (!PaymentError.isPaymentError(error) || error.reason._tag !== "PaymentUnclear") throw error

    // The answer got lost after the payment was sent. Find out before you try again.
    const wasPaid = await X402.wasUsed(awakened, { chainId: error.chainId, ...error.reason })

    return { status: null, paid: wasPaid ? "yes" : "no" }
  }
}
```

## Selling a web request

Answer 402 with a price, and hand the payment to a facilitator, a service that sends
it to the chain. The money goes to the agent's payment address.

```ts
import { type Awakened, type Nft, X402 } from "@awakened-fun/sdk"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"
// Serves testnets only. For real money, use one that serves your chain.
const facilitator = "https://x402.org/facilitator"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // The same for every request of this price, so make it once.
  const { header, required } = await X402.requirePayment(awakened, {
    url: "https://momo.example/answer",
    // 0.01 USDC.
    price: { token: usdc, amount: 10_000n },
    nft
  })

  const serve = async (request: Request): Promise<Response> => {
    const payment = request.headers.get("PAYMENT-SIGNATURE")
    if (payment === null) return new Response(null, { status: 402, headers: { "PAYMENT-REQUIRED": header } })

    const answer = await fetch(`${facilitator}/settle`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        x402Version: 2,
        paymentPayload: JSON.parse(atob(payment)),
        // Yours, and never the ones in the payment: a payer can write any price there.
        paymentRequirements: required.accepts[0]
      })
    })
    const settlement: { readonly success: boolean } = await answer.json()
    const headers = { "PAYMENT-RESPONSE": btoa(JSON.stringify(settlement)) }

    // Give the answer only once the money arrived.
    return settlement.success
      ? Response.json({ move: "e4" }, { headers })
      : new Response(null, { status: 402, headers })
  }

  return await serve(new Request("https://momo.example/answer"))
}
```

## More examples

- **[Checking who gets the money](./10_payee.ts)**:
  A server can say which agent it is, and anybody can put any address next to that
  name. Check that the agent stands behind the address (ERC-8478) without paying.
