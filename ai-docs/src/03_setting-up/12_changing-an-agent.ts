/**
 * @title Changing an agent, or letting a server do it
 *
 * Point the agent at another file and store values onchain. A delegate can do both
 * for the holder, and can never move the NFT or use its wallet.
 */
import { AgentFile, type Awakened, Delegate, Identity, Metadata, type Nft, Write } from "@awakened-fun/sdk"
import type { Address } from "viem"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, server: Address) => {
  const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })
  await Write.send(awakened, Identity.register({ nft, file }))

  await Write.send(awakened, [
    Identity.setFileUrl({ nft, fileUrl: AgentFile.toDataUrl({ ...file, description: "Plays chess and go." }) }),
    // Values other contracts and applications can read. A text is stored as bytes.
    Metadata.set({ nft, entries: { language: "en" } }),
    Delegate.allow({ nft, address: server })
  ])

  const language = await Metadata.get(awakened, { nft, key: "language" })

  return {
    language: language === null ? null : new TextDecoder().decode(language),
    // A new holder starts without the old one's delegates.
    isAllowed: await Delegate.isAllowed(awakened, { nft, address: server })
  }
}
