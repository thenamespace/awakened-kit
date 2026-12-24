/**
 * @title Buying an agent
 *
 * Buy the NFT only when what was in its wallet is still there, and take over the
 * agent's payments.
 */
import { type Awakened, type Nft, Payments, Write } from "@awakened-fun/sdk"
import * as Sale from "@awakened-fun/sdk/Sale"
import * as SaleError from "@awakened-fun/sdk/SaleError"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, orders: Sale.Orders) => {
  // The price, the currency and the seller come from the order the seller signed, not
  // from the market's words.
  const listing = await Sale.getListing(awakened, { nft, orders })
  if (listing === null) return "not for sale"

  const { comesWith } = await Sale.getReport(awakened, { nft, tokens: [usdc] })

  try {
    // It also stops the payments to the seller and closes the open allowances.
    await Write.send(awakened, Sale.buy({ listing, orders, expect: comesWith }))
  } catch (error) {
    // The seller took something out. The purchase was undone, and nothing was paid.
    if (SaleError.isSaleError(error) && error.reason._tag === "ContentGone") return "changed"
    throw error
  }

  // The agent is paid nowhere now. This pays it into the NFT's wallet.
  await Write.send(awakened, Payments.set({ nft }))

  return "bought"
}
