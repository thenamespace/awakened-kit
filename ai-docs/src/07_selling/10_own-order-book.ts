/**
 * @title Keeping listings on your own server
 *
 * An order book keeps orders and signatures, and never holds an NFT or money. Write its
 * four functions, and `Sale` works with it as with OpenSea.
 */
import { type Awakened, type Nft, Write } from "@awakened-fun/sdk"
import * as Sale from "@awakened-fun/sdk/Sale"
import { type Hex, parseEther, zeroHash } from "viem"

const listings = new Map<Hex, Sale.SignedListing>()

const orders: Sale.Orders = {
  // Your fee, and the conduit that moves the NFT. `zeroHash` is Seaport itself.
  getTerms: async () => ({ fees: [], conduitKey: zeroHash }),
  publish: async (signed) => {
    listings.set(signed.listing.hash, signed)
  },
  // The cheapest order for the NFT. The SDK asks the chain whether it still holds.
  find: async ({ address, chainId, tokenId }) => {
    const [cheapest] = [...listings.values()]
      .map(({ listing }) => listing)
      .filter(({ nft }) =>
        nft.chainId === chainId && nft.address.toLowerCase() === address.toLowerCase() && nft.tokenId === tokenId
      )
      .sort((a, b) => (a.price < b.price ? -1 : 1))

    return cheapest?.order ?? null
  },
  getSignature: async ({ listing }) => {
    const signed = listings.get(listing.hash)
    if (signed === undefined) throw new Error("The listing is gone")

    return { signature: signed.signature }
  }
}

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  await Write.send(awakened, Sale.list({ nft, orders, price: parseEther("6"), days: 7 }))

  return await Sale.getListing(awakened, { nft, orders })
}
