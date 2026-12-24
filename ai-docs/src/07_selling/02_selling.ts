/**
 * @title Selling on OpenSea
 *
 * List the NFT with its agent. The seller signs the listing for free. Only the first one
 * in a collection needs a transaction, for the market's approval.
 */
import { type Awakened, type Nft, Write } from "@awakened-fun/sdk"
import * as OpenSea from "@awakened-fun/sdk/OpenSea"
import * as Sale from "@awakened-fun/sdk/Sale"
import { parseEther } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // In a web page, pass `url` with your proxy and leave the key on the server.
  const orders = OpenSea.make({ apiKey: process.env["OPENSEA_API_KEY"] })

  const { value: listing } = await Write.send(
    awakened,
    // `lock: true` would lock the NFT's wallet for as long as the listing.
    Sale.list({ nft, orders, price: parseEther("6"), days: 7 })
  )

  // Costs gas, and is the only way to end a listing before its time.
  const cancel = Sale.cancel({ listing })

  return { listing, cancel }
}
