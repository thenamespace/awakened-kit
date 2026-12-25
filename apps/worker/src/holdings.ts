import * as Arr from "effect/Array"
import type * as Effect from "effect/Effect"
import * as Order from "effect/Order"
import { formatUnits, isHex } from "viem"

import type { readTokens } from "./providers/Alchemy.ts"

type TokenHeld = Effect.Success<ReturnType<typeof readTokens>>["tokens"][number]

// Alchemy names every token but the chain's own coin, which is ether on each of our chains.
const ether = { name: "Ether", symbol: "ETH", decimals: 18, logo: null }

const holdingOf = ({ tokenAddress, tokenBalance, tokenMetadata, tokenPrices }: TokenHeld) => {
  const amount = isHex(tokenBalance) && tokenBalance !== "0x" ? BigInt(tokenBalance) : BigInt(0)
  const { decimals = null, logo = null, name = null, symbol = null } = tokenAddress === null
    ? ether
    : tokenMetadata ?? {}
  const price = Number(tokenPrices?.find(({ currency }) => currency === "usd")?.value ?? Number.NaN)
  const usd = decimals === null ? Number.NaN : Number(formatUnits(amount, decimals)) * price

  return {
    amount,
    token: {
      address: tokenAddress,
      name,
      symbol,
      logo,
      decimals,
      amount: `${amount}`,
      usd: Number.isFinite(usd) ? usd : null
    }
  }
}

const byWorth = Order.mapInput(Order.flip(Order.Number), ({ usd }: { readonly usd: number | null }) => usd ?? -1)

/** What a wallet holds, the most valuable first. Alchemy lists every token that ever passed through, so most are of zero. */
export const holdingsOf = (tokens: ReadonlyArray<TokenHeld>) =>
  Arr.sort(
    Arr.map(Arr.filter(Arr.map(tokens, holdingOf), ({ amount }) => amount > BigInt(0)), ({ token }) => token),
    byWorth
  )
