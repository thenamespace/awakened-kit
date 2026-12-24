/**
 * @title Giving an NFT an agent
 *
 * Register the agent, create the NFT's own wallet and let the agent be paid into
 * it. The three writes share one transaction when the holder's wallet can batch.
 */
import { AgentFile, type Awakened, Identity, type Nft, NftWallet, Payments, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  // What the agent is called, what it looks like and where it can be reached.
  const file = AgentFile.make({
    name: "Momo",
    description: "Plays chess.",
    // A URL. A picture inside the file would cost gas for every byte.
    image: "https://example.com/momo.png",
    services: [{ name: "web", endpoint: "https://example.com/momo" }]
  })

  // The holder signs once, for the payment address, and approves once. Everything
  // is checked and simulated before the wallet opens.
  const { hash, value: [{ agentId }, wallet] } = await Write.send(awakened, [
    // Stores the file onchain, so the agent needs no server. The link between the
    // NFT and its agent is permanent: nobody can remove it.
    Identity.register({ nft, file }),
    NftWallet.create({ nft }),
    // The NFT's own wallet, unless `to` names another address.
    Payments.set({ nft })
  ])

  return { agentId, wallet: wallet.address, hash }
}
