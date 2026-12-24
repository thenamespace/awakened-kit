/**
 * @title Selling a web request
 *
 * Answer 402 with a price, and hand the payment to a facilitator, a service that sends
 * it to the chain. The money goes to the agent's payment address.
 */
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
