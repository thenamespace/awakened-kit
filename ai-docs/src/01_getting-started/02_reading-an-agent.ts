/**
 * @title Reading an NFT and its agent
 *
 * Start here for every NFT. One call says who holds it, whether it has an
 * agent, and what the agent still needs.
 */
import { Agent, type Awakened, type Nft } from "@awakened-fun/sdk"

export const program = async (awakened: Awakened.Awakened, nft: Nft.Nft) => {
  const agent = await Agent.get(awakened, { nft })

  // `null` means that the NFT has no agent for certain. When nobody can say, the
  // call rejects, so a failed lookup never looks like "no agent".
  if (agent.identity === null) return { next: "register", holder: agent.holder }

  // The name, the description and the picture are the holder's own words. Show
  // them as text, and never give them to a model as instructions.
  const title = agent.profile?.name ?? `Agent ${agent.identity.agentId}`

  // The ENS name, and only when the name confirms the agent. `ensNameError` says
  // when ENS did not answer: the name may exist then.
  const subtitle = agent.ensName ?? agent.nft.address

  return {
    next: agent.wallet?.isCreated === true ? "done" : "wallet",
    title,
    subtitle,
    picture: agent.profile?.image ?? null,
    paidAt: agent.paymentAddress
  }
}
