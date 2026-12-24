/**
 * @title Reading many NFTs
 *
 * Show a list of the user's NFTs with their agents. Each NFT has an answer of its
 * own, so one that cannot be read never hides the others.
 */
import { Agent, type Awakened, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const nfts = [nft, { ...nft, tokenId: 2223n }]

  // The answers have the order of `nfts`. The reads share their requests.
  const answers = await Agent.getMany(awakened, { nfts })

  return answers.map(({ agent, error }, index) => {
    // Look at `error` first: an NFT that could not be read may have an agent.
    if (error !== null) return { nft: nfts[index], state: "unknown", canRetry: error.isRetryable }

    return { nft: agent.nft, state: agent.identity === null ? "asleep" : "awake", canRetry: false }
  })
}
