/**
 * @title Letting an agent use its wallet with a key of its own
 *
 * For an agent that runs alone. The key can take everything in the NFT's wallet, so
 * keep little in it.
 */
import { type Awakened, type Nft, Write } from "@awakened-fun/sdk"
import * as NftWalletAccess from "@awakened-fun/sdk/NftWalletAccess"
import type { Address } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, agentKey: Address) => {
  // `accept` says that you know what the key can do. There are no limits to set.
  await Write.send(awakened, NftWalletAccess.allow({ nft, address: agentKey, accept: "full-control" }))
  const { items: addresses } = await NftWalletAccess.list(awakened, { nft })

  // Access ends when the NFT is sold, and comes back when the same holder gets the
  // NFT again. So take it back when the agent does not need it any more.
  await Write.send(awakened, NftWalletAccess.remove({ nft, address: agentKey }))

  return { addresses, isAllowed: await NftWalletAccess.isAllowed(awakened, { nft, address: agentKey }) }
}
