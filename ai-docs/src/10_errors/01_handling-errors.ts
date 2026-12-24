/**
 * @title Telling failures apart
 *
 * Treat what a user can fix differently from what is broken.
 */
import { AgentFile, type Awakened, AwakenedError, Identity, type Nft, Write } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft): Promise<string> => {
  const file = AgentFile.make({ name: "Momo", description: "Plays chess.", image: "https://example.com/momo.png" })

  try {
    const { value: { agentId } } = await Write.send(awakened, Identity.register({ nft, file }))

    return `Agent ${agentId} is awake.`
  } catch (error) {
    // Not one of the SDK's, so a bug in your code.
    if (!AwakenedError.isAwakenedError(error)) throw error

    switch (error.reason._tag) {
      // The user closed the wallet. That is no error to them.
      case "UserRejected":
        return "Nothing was sent."
      case "AlreadyRegistered":
        return "This NFT has an agent already."
      case "NotHolder":
        return "Only the holder of the NFT can do this."
      // New reasons can come in any version.
      default:
        return error.isRetryable ? "That did not work. Try again." : `${error.shortMessage} ${error.hint}`
    }
  }
}
