/**
 * @title Paying for a web request
 *
 * `X402.fetch` pays when a server answers 402, and asks again. `limit` is the most it
 * may spend, and the one token.
 */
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
