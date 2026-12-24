/**
 * @title Giving an agent an ENS name its holder has
 *
 * Write the agent's records to a name the holder owns. The agent's file has to say
 * the name too, because a name only counts when both sides agree.
 */
import { AgentFile, type Awakened, Identity, Name, type Nft, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft, name: string) => {
  const file = AgentFile.make({
    name: "Momo",
    description: "Plays chess.",
    image: "https://example.com/momo.png",
    // The first half: the agent says which name it has.
    ensName: name
  })
  await Write.send(awakened, Identity.register({ nft, file }))

  // The second half: the name says which agent it belongs to. It is a transaction
  // on Ethereum, from the account that manages the name.
  await Write.send(awakened, Name.set({ nft, name }))

  // `{ name, isConfirmed: true }` once both are there.
  return await Name.get(awakened, { nft })
}
