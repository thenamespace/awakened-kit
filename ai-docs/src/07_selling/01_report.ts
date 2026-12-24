/**
 * @title Showing a buyer what they get
 *
 * Read what comes with the NFT and what stays with the seller, and show it before the
 * buyer pays.
 */
import type { Awakened, Nft } from "@awakened-fun/sdk"
import * as Sale from "@awakened-fun/sdk/Sale"

const usdc = "0xA0b86991c6218b36c1d19D4a2e9Eb0cE3606eB48"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // It reads the wallet's whole history. On a public RPC that can take half a minute,
  // so show the page first.
  const { comesWith, staysWithSeller, warnings } = await Sale.getReport(awakened, {
    nft,
    // Only what you name is looked for in the NFT's wallet.
    tokens: [usdc]
  })

  return {
    native: comesWith.native,
    usdc: comesWith.tokens[0]?.amount ?? 0n,
    stillPaid: staysWithSeller.paymentAddresses,
    // Written for people. `code` is what your own code tells them apart by.
    notes: warnings.map(({ code, message }) => ({ code, message }))
  }
}
