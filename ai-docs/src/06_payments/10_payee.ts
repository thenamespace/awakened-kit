/**
 * @title Checking who gets the money
 *
 * A server can say which agent it is, and anybody can put any address next to that
 * name. Check that the agent stands behind the address (ERC-8478) without paying.
 */
import { type Awakened, X402 } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, url: string) => {
  const response = await fetch(url)
  const header = response.headers.get("PAYMENT-REQUIRED")
  if (header === null) return null
  // A server can offer several ways to pay. Check the one you would take.
  const { accepts: [requirements] }: X402.PaymentRequired = JSON.parse(atob(header))
  if (requirements === undefined) return null

  const { isHolder, outcome } = await X402.verifyPayee(awakened, { requirements, url })
  const isVerified = outcome === "verified-wallet" || outcome === "verified-delegation"

  // After a sale the money can still go to the seller: `isHolder` is `false` then.
  return { isVerified, isHolder, outcome }
}
