/**
 * @title Finishing an agent that is half set up
 *
 * A holder can stop after the first approval, or have an agent from another app. Read
 * what the NFT has, and send only what is missing.
 */
import { Agent, type AgentFile, type Awakened, Identity, type Nft, Payments, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, file: AgentFile.AgentFile) => {
  const { identity, paymentAddress } = await Agent.get(awakened, { nft })

  const missing = [
    // Registering an NFT that has an agent fails with `AlreadyRegistered`.
    ...(identity === null ? [Identity.register({ nft, file })] : []),
    ...(paymentAddress === null ? [Payments.set({ nft })] : [])
  ]
  if (missing.length > 0) await Write.send(awakened, missing)

  return await Agent.get(awakened, { nft })
}
